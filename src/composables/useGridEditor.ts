import { onBeforeUnmount, ref, type Ref } from 'vue'
import { packDense, type PackItem, type Placement } from '../grid/packDense'

/**
 * Drag to move, drag to resize and keyboard editing for a GridLayout whose
 * items are an ordered list placed by dense flow (span w / span h), like
 * iOS's Control Center: a move changes an item's index, everything else
 * flows around it, and there are never gaps to manage.
 *
 * The composable only reports intent — `move(id, index)`, `resize(id, i)`,
 * `remove(id)` — and the owner updates its list; the browser then lays the
 * grid out as always (pure CSS), and the owner's <TransitionGroup> animates
 * the cells that moved. To pick the index under the pointer it packs the
 * list in JS (packDense, the same algorithm as CSS dense flow) once per
 * candidate index and takes the one that puts the dragged item closest to
 * where the pointer holds it — "where you hover is where it lands".
 *
 * Track sizes are read from the grid's computed style (exact, resolved
 * values), so nothing here duplicates GridLayout's breakpoints: whatever
 * columns and rows the browser is showing are the ones used.
 */
export interface GridEditorItem {
  id: string
  /** Size shown in the current grid (its columns and rows), not necessarily the stored one. */
  w: number
  h: number
  /** Sizes it can be resized to, in the same units; resize() reports an index into this. */
  sizes: readonly PackItem[]
  /** For announcements ("Status moved to position 3"). */
  label: string
}

export interface GridEditorOptions {
  /** The `.grid-layout` element (GridLayout's inner grid), or any ancestor holding it. */
  grid: Ref<HTMLElement | null>
  /** The current list, in order, sized for the given number of columns. */
  items: (columns: number) => GridEditorItem[]
  move: (id: string, toIndex: number) => void
  resize: (id: string, sizeIndex: number) => void
  remove: (id: string) => void
  /** Attribute on each cell's element holding its id. Default `data-grid-id`. */
  idAttribute?: string
}

const DRAG_THRESHOLD = 4
const TOUCH_HOLD_MS = 220
const TOUCH_SLOP = 8
const SETTLE_MS = 80
const EDGE = 64
const MAX_SCROLL_STEP = 18

interface Tracks {
  rect: DOMRect
  colStarts: number[]
  colSizes: number[]
  rowStarts: number[]
  rowSizes: number[]
  columnGap: number
  rowGap: number
}

function parseTracks(value: string): number[] {
  return value
    .split(/\s+/)
    .map((part) => parseFloat(part))
    .filter((n) => Number.isFinite(n))
}

function readTracks(gridEl: HTMLElement): Tracks {
  const style = getComputedStyle(gridEl)
  const colSizes = parseTracks(style.gridTemplateColumns)
  const rowSizes = parseTracks(style.gridTemplateRows)
  const columnGap = parseFloat(style.columnGap) || 0
  const rowGap = parseFloat(style.rowGap) || 0
  const starts = (sizes: number[], gap: number) => {
    const out: number[] = []
    let at = 0
    for (const size of sizes) {
      out.push(at)
      at += size + gap
    }
    return out
  }
  return {
    rect: gridEl.getBoundingClientRect(),
    colStarts: starts(colSizes, columnGap),
    colSizes,
    rowStarts: starts(rowSizes, rowGap),
    rowSizes,
    columnGap,
    rowGap,
  }
}

/** Pixel position (relative to the grid) of a placement's top-left corner, extrapolating past the last row. */
function cellOrigin(t: Tracks, p: Placement): { x: number; y: number } {
  const x = t.colStarts[p.col] ?? 0
  const lastRow = t.rowStarts.length - 1
  if (p.row <= lastRow) return { x, y: t.rowStarts[p.row] ?? 0 }
  const rowSize = t.rowSizes[lastRow] ?? t.colSizes[0] ?? 0
  const lastStart = t.rowStarts[lastRow] ?? 0
  return { x, y: lastStart + (p.row - lastRow) * (rowSize + t.rowGap) }
}

function findGridEl(el: HTMLElement | null): HTMLElement | null {
  if (!el) return null
  return el.classList.contains('grid-layout') ? el : el.querySelector<HTMLElement>('.grid-layout')
}

export function useGridEditor(options: GridEditorOptions) {
  const idAttribute = options.idAttribute ?? 'data-grid-id'
  /** Id of the item being dragged (its cell should render as GridItem's placeholder). */
  const dragging = ref<string | null>(null)
  /** Id of the item being resized. */
  const resizing = ref<string | null>(null)
  /** Text for an aria-live region. */
  const announcement = ref('')

  let pointerId: number | null = null
  let pending: { id: string; x: number; y: number; pointerType: string; timer?: number; el: HTMLElement } | null = null
  let clone: HTMLElement | null = null
  let grab = { x: 0, y: 0 }
  let pointer = { x: 0, y: 0 }
  let frame = 0
  let candidate: { index: number; since: number } | null = null
  let resizeOrigin: { col: number; row: number } | null = null

  const gridEl = () => findGridEl(options.grid.value)
  const columns = () => {
    const el = gridEl()
    return el ? Math.max(1, parseTracks(getComputedStyle(el).gridTemplateColumns).length) : 1
  }
  const cellOf = (id: string) => gridEl()?.querySelector<HTMLElement>(`[${idAttribute}="${CSS.escape(id)}"]`) ?? null

  function announce(text: string) {
    // Re-set even when unchanged, so screen readers repeat it.
    announcement.value = ''
    requestAnimationFrame(() => (announcement.value = text))
  }

  // ---- shared pointer plumbing ---------------------------------------------

  function listen() {
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    // Only a non-passive touchmove can stop the page from scrolling under a drag.
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('keydown', onEscape)
  }

  function unlisten() {
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerCancel)
    window.removeEventListener('touchmove', onTouchMove)
    window.removeEventListener('keydown', onEscape)
  }

  function onTouchMove(event: TouchEvent) {
    if (dragging.value || resizing.value) event.preventDefault()
  }

  function onEscape(event: KeyboardEvent) {
    if (event.key === 'Escape' && (dragging.value || resizing.value || pending)) {
      event.stopPropagation()
      finish()
    }
  }

  // ---- move ----------------------------------------------------------------

  /** Bind to each cell's `pointerdown` in edit mode. */
  function onItemPointerDown(event: PointerEvent, id: string) {
    if (event.button !== 0 || pointerId !== null) return
    const el = event.currentTarget as HTMLElement
    pointerId = event.pointerId
    pointer = { x: event.clientX, y: event.clientY }
    pending = { id, x: event.clientX, y: event.clientY, pointerType: event.pointerType, el }
    if (event.pointerType === 'touch') {
      // A hold starts the drag; moving first scrolls the page as usual.
      pending.timer = window.setTimeout(() => {
        if (pending) startDrag()
      }, TOUCH_HOLD_MS)
    }
    listen()
  }

  function startDrag() {
    if (!pending) return
    const { id, el } = pending
    window.clearTimeout(pending.timer)
    pending = null
    const rect = el.getBoundingClientRect()
    grab = { x: pointer.x - rect.left, y: pointer.y - rect.top }

    clone = el.cloneNode(true) as HTMLElement
    clone.removeAttribute(idAttribute)
    clone.setAttribute('aria-hidden', 'true')
    clone.classList.add('grid-editor-drag-clone')
    Object.assign(clone.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      margin: '0',
      zIndex: '1000',
      pointerEvents: 'none',
      animation: 'none',
      rotate: '0deg',
      transition: 'scale 120ms ease, box-shadow 120ms ease',
      boxShadow: '0 12px 32px var(--color-shadow-strong)',
      transform: `translate(${rect.left}px, ${rect.top}px)`,
    })
    document.body.appendChild(clone)
    requestAnimationFrame(() => clone && (clone.style.scale = '1.04'))
    navigator.vibrate?.(10)

    dragging.value = id
    candidate = null
    const label = options.items(columns()).find((item) => item.id === id)?.label ?? 'Tile'
    announce(`${label} picked up. Move the pointer to place it.`)
    frame = requestAnimationFrame(dragFrame)
  }

  function dragFrame(now: number) {
    frame = requestAnimationFrame(dragFrame)
    const id = dragging.value
    const grid = gridEl()
    if (!id || !grid || !clone) return

    autoScroll()
    clone.style.transform = `translate(${pointer.x - grab.x}px, ${pointer.y - grab.y}px)`

    const cols = columns()
    const items = options.items(cols)
    const from = items.findIndex((item) => item.id === id)
    if (from < 0) return
    const tracks = readTracks(grid)
    const target = { x: pointer.x - grab.x - tracks.rect.left, y: pointer.y - grab.y - tracks.rect.top }

    const others = items.filter((item) => item.id !== id)
    const dragged = items[from]!
    let best = from
    let bestDistance = Infinity
    for (let index = 0; index <= others.length; index++) {
      const order = [...others.slice(0, index), dragged, ...others.slice(index)]
      const placement = packDense(order, cols)[index]!
      const origin = cellOrigin(tracks, placement)
      const distance = Math.hypot(origin.x - target.x, origin.y - target.y)
      // Strictly better only, and the current index wins ties: no flicker between equals.
      if (distance < bestDistance - 0.5 || (index === from && distance <= bestDistance + 0.5)) {
        best = index
        bestDistance = distance
      }
    }

    if (best === from) {
      candidate = null
      return
    }
    if (!candidate || candidate.index !== best) {
      candidate = { index: best, since: now }
      return
    }
    if (now - candidate.since >= SETTLE_MS) {
      candidate = null
      options.move(id, best)
      announce(`${dragged.label} moved to position ${best + 1} of ${items.length}.`)
    }
  }

  function autoScroll() {
    const { y } = pointer
    let step = 0
    if (y < EDGE) step = -MAX_SCROLL_STEP * (1 - Math.max(0, y) / EDGE)
    else if (y > window.innerHeight - EDGE) step = MAX_SCROLL_STEP * (1 - Math.max(0, window.innerHeight - y) / EDGE)
    if (step) window.scrollBy(0, step)
  }

  function dropClone() {
    const id = dragging.value
    const target = id ? cellOf(id) : null
    const c = clone
    clone = null
    if (!c) return
    if (!target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      c.remove()
      return
    }
    const rect = target.getBoundingClientRect()
    c.style.transition = 'transform 180ms ease, scale 180ms ease, box-shadow 180ms ease'
    c.style.transform = `translate(${rect.left}px, ${rect.top}px)`
    c.style.scale = '1'
    c.style.boxShadow = 'none'
    window.setTimeout(() => c.remove(), 190)
  }

  // ---- resize --------------------------------------------------------------

  /** Bind to the resize handle's `pointerdown`. */
  function onResizePointerDown(event: PointerEvent, id: string) {
    if (event.button !== 0 || pointerId !== null) return
    event.stopPropagation()
    event.preventDefault()
    const grid = gridEl()
    const cell = cellOf(id)
    if (!grid || !cell) return
    const tracks = readTracks(grid)
    const rect = cell.getBoundingClientRect()
    const x = rect.left - tracks.rect.left
    const y = rect.top - tracks.rect.top
    // The track whose start is nearest the cell's corner (transforms may shift it slightly).
    const nearest = (starts: number[], v: number) =>
      starts.reduce((best, s, i) => (Math.abs(s - v) < Math.abs((starts[best] ?? 0) - v) ? i : best), 0)
    resizeOrigin = { col: nearest(tracks.colStarts, x), row: nearest(tracks.rowStarts, y) }
    pointerId = event.pointerId
    pointer = { x: event.clientX, y: event.clientY }
    resizing.value = id
    listen()
    frame = requestAnimationFrame(resizeFrame)
  }

  function extent(sizes: number[], gap: number, from: number, span: number): number {
    const fallback = sizes[sizes.length - 1] ?? 0
    let total = 0
    for (let i = from; i < from + span; i++) total += (sizes[i] ?? fallback) + (i > from ? gap : 0)
    return total
  }

  function resizeFrame() {
    frame = requestAnimationFrame(resizeFrame)
    const id = resizing.value
    const grid = gridEl()
    if (!id || !grid || !resizeOrigin) return
    autoScroll()
    const cols = columns()
    const item = options.items(cols).find((i) => i.id === id)
    if (!item || item.sizes.length < 2) return
    const tracks = readTracks(grid)
    const left = (tracks.colStarts[resizeOrigin.col] ?? 0) + tracks.rect.left
    const top = (tracks.rowStarts[resizeOrigin.row] ?? 0) + tracks.rect.top
    const want = { w: pointer.x - left, h: pointer.y - top }
    // Rows the cell would grow into may not exist yet (or be stretched by others): use its first row's size.
    const rowSize = tracks.rowSizes[resizeOrigin.row] ?? tracks.colSizes[0] ?? 0
    let best = -1
    let bestDistance = Infinity
    item.sizes.forEach((size, index) => {
      if (size.w > cols) return
      const w = extent(tracks.colSizes, tracks.columnGap, resizeOrigin!.col, size.w)
      const h = size.h * rowSize + (size.h - 1) * tracks.rowGap
      const distance = Math.hypot(w - want.w, h - want.h)
      const current = size.w === item.w && size.h === item.h
      if (distance < bestDistance - 1 || (current && distance <= bestDistance + 1)) {
        best = index
        bestDistance = distance
      }
    })
    const size = item.sizes[best]
    if (size && (size.w !== item.w || size.h !== item.h)) {
      options.resize(id, best)
      announce(`${item.label} resized to ${size.w} by ${size.h}.`)
    }
  }

  // ---- pointer events ------------------------------------------------------

  function onPointerMove(event: PointerEvent) {
    if (event.pointerId !== pointerId) return
    pointer = { x: event.clientX, y: event.clientY }
    if (pending) {
      const moved = Math.hypot(event.clientX - pending.x, event.clientY - pending.y)
      if (pending.pointerType === 'touch') {
        // Moved before the hold completed: it's a scroll, let the browser have it.
        if (moved > TOUCH_SLOP) finish()
      } else if (moved > DRAG_THRESHOLD) {
        startDrag()
      }
    }
  }

  function onPointerUp(event: PointerEvent) {
    if (event.pointerId !== pointerId) return
    const id = dragging.value
    if (id) {
      const items = options.items(columns())
      const index = items.findIndex((item) => item.id === id)
      announce(`${items[index]?.label ?? 'Tile'} dropped at position ${index + 1} of ${items.length}.`)
    }
    finish()
  }

  function onPointerCancel(event: PointerEvent) {
    if (event.pointerId === pointerId) finish()
  }

  function finish() {
    if (pending?.timer) window.clearTimeout(pending.timer)
    pending = null
    cancelAnimationFrame(frame)
    dropClone()
    dragging.value = null
    resizing.value = null
    resizeOrigin = null
    candidate = null
    pointerId = null
    unlisten()
  }

  // ---- keyboard ------------------------------------------------------------

  /**
   * Bind to each cell's `keydown` in edit mode: ←/→ (and ↑/↓) move by one
   * position, Shift + arrows step through the allowed sizes, Delete or
   * Backspace removes.
   */
  function onItemKeydown(event: KeyboardEvent, id: string) {
    if (event.target !== event.currentTarget) return
    const items = options.items(columns())
    const index = items.findIndex((item) => item.id === id)
    const item = items[index]
    if (!item) return
    const back = event.key === 'ArrowLeft' || event.key === 'ArrowUp'
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'

    if ((back || forward) && event.shiftKey) {
      event.preventDefault()
      const sizes = item.sizes
      const current = sizes.findIndex((s) => s.w === item.w && s.h === item.h)
      const next = Math.min(sizes.length - 1, Math.max(0, (current < 0 ? 0 : current) + (forward ? 1 : -1)))
      const size = sizes[next]
      if (size && next !== current) {
        options.resize(id, next)
        announce(`${item.label} resized to ${size.w} by ${size.h}.`)
      }
    } else if (back || forward) {
      event.preventDefault()
      const to = index + (forward ? 1 : -1)
      if (to < 0 || to >= items.length) return
      options.move(id, to)
      announce(`${item.label} moved to position ${to + 1} of ${items.length}.`)
      // The cell is re-rendered elsewhere in the DOM; keep focus on it.
      requestAnimationFrame(() => cellOf(id)?.focus())
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      const neighbour = items[index + 1] ?? items[index - 1]
      options.remove(id)
      announce(`${item.label} removed.`)
      if (neighbour) requestAnimationFrame(() => cellOf(neighbour.id)?.focus())
    }
  }

  onBeforeUnmount(finish)

  return {
    dragging,
    resizing,
    announcement,
    onItemPointerDown,
    onResizePointerDown,
    onItemKeydown,
    /** Abort a drag or resize in progress (e.g. when leaving edit mode). */
    cancel: finish,
  }
}
