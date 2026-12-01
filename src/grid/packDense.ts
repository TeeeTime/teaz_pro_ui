/**
 * Where CSS grid's `grid-auto-flow: row dense` puts auto-placed items that
 * only declare `span w / span h` — reproduced in JS, for the cases that need
 * to know positions *before* the browser lays anything out (the grid editor
 * predicting where a dragged tile would land at each possible index).
 *
 * The algorithm is the spec's dense variant of auto-placement: for every
 * item, in order, the cursor restarts at the grid's first cell and moves
 * row-major to the first position where the item's whole area is free.
 * Rendering itself stays pure CSS (see GridLayout.vue); this never sizes or
 * places anything on screen.
 *
 * Positions are 0-based. Items wider than the grid are clamped to its width,
 * where CSS would instead add implicit columns.
 */
export interface PackItem {
  w: number
  h: number
}

export interface Placement {
  col: number
  row: number
  w: number
  h: number
}

export function packDense(items: readonly PackItem[], columns: number): Placement[] {
  const cols = Math.max(1, Math.floor(columns))
  // occupied[row][col]; rows are added as items need them.
  const occupied: boolean[][] = []
  const isFree = (row: number, col: number, w: number, h: number) => {
    for (let r = row; r < row + h; r++) {
      const line = occupied[r]
      if (!line) continue
      for (let c = col; c < col + w; c++) if (line[c]) return false
    }
    return true
  }

  return items.map((item) => {
    const w = Math.min(Math.max(1, Math.floor(item.w)), cols)
    const h = Math.max(1, Math.floor(item.h))
    for (let row = 0; ; row++) {
      for (let col = 0; col + w <= cols; col++) {
        if (!isFree(row, col, w, h)) continue
        for (let r = row; r < row + h; r++) {
          const line = (occupied[r] ??= [])
          for (let c = col; c < col + w; c++) line[c] = true
        }
        return { col, row, w, h }
      }
    }
  })
}

/** Rows the packed items take up in total. */
export function packedRows(placements: readonly Placement[]): number {
  return placements.reduce((max, p) => Math.max(max, p.row + p.h), 0)
}
