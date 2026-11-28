import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'

/**
 * Paging instead of clipping, for list tiles (StatusListTile, ProgressListTile).
 *
 * Rows have a fixed height (labels ellipsized, never wrapped), so the number
 * that fits is just the list area's height divided by it. The list area is
 * whatever the tile has left after header and, when shown, the pager.
 * Measured with a ResizeObserver because that height follows the grid cell,
 * which follows the container width.
 *
 * The row height comes from a CSS custom property on the list element, read on
 * every resize: a tile may switch row layouts via container queries.
 *
 * Showing the pager shrinks the list area, which can only lower perPage
 * further, never bring it back under the row count — so it can't flip
 * back and forth. That guarantee assumes the list area's height is imposed
 * from outside (the grid cell), which is false in one case: GridLayout's
 * phone mode gives an item with `phoneRowSpan: 'auto'` a row that grows to
 * fit whatever is rendered, instead of a fixed height. Measuring that height
 * to decide what to render would be circular — showing fewer rows shrinks
 * the measured height, which would then cap perPage lower still, with
 * nothing to ever grow it back (reaching a short last page is what tips it
 * into that stuck state). Such an item's actual, current `grid-row` is the
 * literal keyword `auto` (see GridLayout's phone-mode CSS); every other case
 * — desktop, and phone mode with a fixed `phoneRowSpan` — resolves to
 * `span N`. Checking that on the nearest `.grid-item` ancestor is how this
 * tells the two apart and, for an auto row, shows every row uncapped.
 *
 * @param rowHeightVar custom property holding the row height, e.g. '--status-row-height'
 */
export function useFitPaging<T>(items: () => T[], rowHeightVar: string, fallbackRowHeight: number) {
  const listEl: Ref<HTMLElement | null> = ref(null)
  // null until measured, or while the grid row is auto-height: render everything.
  const perPage = ref<number | null>(null)
  const page = ref(0)

  const pageCount = computed(() =>
    perPage.value === null ? 1 : Math.max(1, Math.ceil(items().length / perPage.value)),
  )
  const visible = computed(() => {
    if (perPage.value === null) return items()
    const start = page.value * perPage.value
    return items().slice(start, start + perPage.value)
  })

  // Rows can change under a live data source; never leave the page past the end.
  watch(pageCount, (count) => {
    if (page.value > count - 1) page.value = count - 1
  })

  let observer: ResizeObserver | undefined

  onMounted(() => {
    observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const target = entry.target as HTMLElement
      const gridItem = target.closest('.grid-item')
      if (gridItem && getComputedStyle(gridItem).gridRowStart === 'auto') {
        perPage.value = null
        return
      }
      const rowHeight = parseFloat(getComputedStyle(target).getPropertyValue(rowHeightVar)) || fallbackRowHeight
      perPage.value = Math.max(1, Math.floor(entry.contentRect.height / rowHeight))
    })
    if (listEl.value) observer.observe(listEl.value)
  })

  onBeforeUnmount(() => observer?.disconnect())

  return { listEl, page, pageCount, visible }
}
