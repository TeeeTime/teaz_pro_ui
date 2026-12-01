# Grid components

`GridLayout` + `GridItem` came out of portal's dashboard and now live in
this shared library. They have no knowledge of "apps", "dashboards", or
anything else app-specific — keep it that way.

Both are pure CSS for sizing — no `ResizeObserver`, no JS pixel measuring,
no lifecycle hooks. Everything resolves synchronously in one browser layout
pass via container queries. This wasn't the original design (see "History"
below) — it's the result of chasing a real, reproducible bug through two
wrong fixes first.

## GridLayout

Props:

| Prop         | Type               | Default | Notes                                             |
| ------------ | ------------------ | ------- | -------------------------------------------------- |
| `columns`    | `number`           | `5`     | Column count at full width.                       |
| `gap`        | `number \| string` | `16`    | Number = pixels. String passes through (`'1rem'`). |
| `responsive` | `boolean`          | `true`  | Shrinks columns on narrow containers, see below.   |
| `dense`      | `boolean`          | `true`  | `grid-auto-flow: dense` — later items fill gaps left by multi-span cells. |
| `phone`      | `boolean`          | `false` | Phone grid on containers up to 640px, see "Phone mode". |
| `phoneColumns` | `number`         | `6`     | Columns of the phone grid.                        |
| `phoneRowHeight` | `number \| string` | `56` | Height of one phone grid row (minimum, for auto-height items). |

Renders two nested elements, not one: an outer `.grid-root` (just a
`container-type: inline-size` carrier) wrapping the inner `.grid-layout`
(the actual `display: grid`). This split exists because **a container
cannot be queried against its own size for its own styling** — `@container`
conditions only ever match descendants of the element that establishes the
container, never that element itself. Putting `container-type` and the
`@container` breakpoint rules on the same element silently never matches
anything; the fix is for the breakpoints to target a child instead.

Responsive behavior caps the column count (never above `columns`) at three
breakpoints, measured against the grid's own width via container queries —
not `@media`/the viewport, since this component doesn't assume it's the
full page: ≤1024px → 3, ≤640px → 2, ≤420px → 1, expressed as `--grid-columns:
min(var(--grid-columns-configured), N) !important`. Both the `!important`
and the `min()` are load-bearing:

- `!important` — `--grid-columns-configured` is set via an inline style
  (Vue's `:style`, carrying the `columns` prop), and inline styles beat
  stylesheet rules regardless of specificity, container queries included,
  unless the stylesheet rule is `!important`.
- `min(configured, cap)` — so a smaller explicit `columns` prop is still
  respected at every width; a breakpoint only ever caps further down, never
  pushes the count back up past what was configured.

## GridItem

Props:

| Prop         | Type      | Default | Notes                                        |
| ------------ | --------- | ------- | --------------------------------------------- |
| `colSpan`    | `number`  | `1`     | Columns to span.                              |
| `rowSpan`    | `number`  | `1`     | Rows to span.                                 |
| `clickable`  | `boolean` | `false` | Adds button semantics, hover/focus affordance. |
| `disabled`   | `boolean` | `false` | Dims and disables interaction.                |
| `ariaLabel`  | `string`  | —       | For `clickable` items without visible text.    |
| `phoneColSpan` | `number` | full width | Columns to span in the phone grid.          |
| `phoneRowSpan` | `number \| 'auto'` | `'auto'` | Rows in the phone grid; `'auto'` grows to fit the content. |
| `phoneOrder` | `number`  | `0`     | CSS `order` in the phone grid only.            |

Emits `click: [MouseEvent | KeyboardEvent]`. Sets only `grid-column: span N`
/ `grid-row: span N` — deliberately **no** `aspect-ratio` (see below for
why that's not just unnecessary but actively wrong here). It sets them
through custom properties (`--grid-item-col`, `--grid-item-row`, and the
`--grid-item-phone-*` ones), not inline `grid-column`/`grid-row`: inline
styles would beat the phone grid's rule.

## Phone mode

Square cells don't work on a phone: at one or two columns every tile is a
tall square, and a tile spanning more columns than are left adds implicit
columns and breaks the layout. With `phone` on, a `GridLayout` up to 640px
wide (its own width, via the same container query as the breakpoints)
switches to a separate grid instead of the 2- and 1-column steps:

- `phoneColumns` (default 6) equal columns, so a cell can be full width
  (6), half (3) or a third (2).
- Rows `phoneRowHeight` high (default 56px), no longer tied to the column
  width.
- Each `GridItem` is placed by `phoneColSpan` (default full width),
  `phoneRowSpan` and `phoneOrder`. Above 640px these are ignored, and the
  desktop placement (`colSpan`, `rowSpan`, source order) is untouched.

`phoneRowSpan` is either a number of rows (a fixed height, for content that
fills what it's given: charts, lists that show as many rows as fit) or
`'auto'` (the default): the item's row grows to fit its content
(`grid-auto-rows: minmax(phoneRowHeight, auto)`). Fixed items get
`contain: size`, so their content takes the item's height and never pushes
a row taller; only auto items size their row. Content that measures its own
height to decide how much to show must be given a fixed `phoneRowSpan`, or
it can shrink itself. `StatusListTile` and `ProgressListTile` work with
`'auto'`: they then show every row, without paging.

```vue
<GridLayout :columns="5" phone>
  <GridItem :col-span="2" :row-span="2" :phone-row-span="4">…chart…</GridItem>
  <GridItem :phone-col-span="3" :phone-row-span="3" :phone-order="1">…</GridItem>
  <GridItem>…a list, full width, as tall as its rows on phones…</GridItem>
</GridLayout>
```

## Tablet spans

`tabletColSpan` / `tabletRowSpan` size an item on containers up to 1024px
wide, where the responsive grid is down to 3 columns (phone mode, if on,
still wins under 640px). Unset, the desktop spans apply — fine up to 3
wide; a wider span would make CSS add implicit columns.

## Edit mode (`useGridEditor`, `TileEditChrome`)

For grids whose items are an ordered list placed by dense flow (like iOS's
Control Center): a move changes an item's index and everything else flows
around it, so there are no gaps to manage and one order serves every
breakpoint.

- `GridItem`'s `editing` makes the content inert (no clicks, pagers or
  focus inside), the cell focusable, and adds a gentle wiggle (the `rotate`
  property, so it never fights a FLIP `transform`; off with reduced
  motion). `placeholder` turns the cell into the dashed spot where a dragged
  item will land. The `#edit` slot is for `TileEditChrome` (remove, size
  button, resize handle).
- `useGridEditor` handles pointer drags (mouse after 4px; touch after a
  short hold, so the page still scrolls), the resize handle, auto-scroll
  near the viewport edge, keyboard editing and aria-live announcements. It
  reports intent only (`move`, `resize`, `remove`); the owner updates its
  list and animates the reflow with a `<TransitionGroup>` around the items.
- To find where a dragged item would land it packs the list once per
  candidate index with `packDense` — the same algorithm as CSS
  `grid-auto-flow: row dense`, in JS — and picks the index that puts the
  item closest to the pointer, after the pointer settles for 80ms. Track
  sizes are read from the grid's computed style, so breakpoints are never
  duplicated in JS. Rendering stays pure CSS as described below; nothing
  here sizes a cell.

### Why the cells are square

`GridLayout` computes one `--cell-size`: `(100cqw - gap * (columns - 1)) /
columns`, using container query units (`cqw`, 1% of `.grid-root`'s measured
inline size) — not a JS-measured pixel value. That one expression is used
for **both** `grid-auto-rows` and every column in `grid-template-columns`.
A `colSpan × rowSpan` item's box then works out to exactly `(colSpan *
cellSize + (colSpan-1) * gap)` by `(rowSpan * cellSize + (rowSpan-1) *
gap)` — square whenever `colSpan === rowSpan`, with columns and rows
structurally unable to disagree, since they're the same calc() evaluated
once by the engine, not two separately-computed values that merely ought
to match.

### History: two real bugs on the way here

This took three iterations to get right, each confirmed by a real,
reproducible failure — worth recording so the same traps don't get walked
into again if this is ever touched or extracted:

1. **`aspect-ratio: colSpan/rowSpan` alone, no sizing mechanism beyond
   that.** Ignores the gap between spanned cells, so multi-span items came
   out very slightly non-square — and since row height is shared across
   every item in a row, the error spread into a visibly uneven grid rather
   than staying contained to one odd tile.
2. **JS-measured `cellSize` (via `ResizeObserver` + `el.clientWidth`)
   applied to row height only, columns left on `1fr`/`minmax(0, 1fr)`.**
   This looked right in automated headless screenshots at 1x device pixel
   ratio, but was visibly wrong on an actual Retina display: the JS-computed
   float and the browser's native `fr`-unit track distribution are two
   independent calculations, and nothing guarantees they round to the same
   device pixel once DPR > 1. Confirmed by diffing the same page at 1x vs.
   2x vs. 3x `deviceScaleFactor` — identical at 1x, diverging above it.
   Fixed by switching to the single shared `cqw`-based `--cell-size`
   described above, removing the JS measurement entirely.
3. **Leftover `aspect-ratio: colSpan/rowSpan` on `GridItem`, kept "just as
   a fallback" after (2).** Once `GridLayout` no longer had any async
   measurement gap to bridge, this had no job left to do — but it wasn't
   inert. Verified with a script reading every tile's actual
   `getBoundingClientRect()` against its `grid-column`/`grid-row` span:
   every item where `colSpan !== rowSpan` (a 2×1 tile, a 1×2 tile) rendered
   with the wrong width, while every item where `colSpan === rowSpan`
   (including 1×1s) was pixel-exact — because a 1:1 ratio happens to match
   what default `stretch` alignment produces anyway, masking the conflict
   for square spans only. `aspect-ratio` on a grid item is **not** inert
   just because the grid area is definite-sized in both axes via `stretch`
   — removing it outright (not replacing it) was the actual fix.

Also hit along the way, not sizing-related but worth keeping in mind for
mock/demo data: `grid-auto-flow: dense` only *rearranges* items into
existing empty cells — if the sum of every item's `colSpan * rowSpan`
doesn't divide evenly into the grid, some cells are left with nothing
placed in them at all, rendering as an empty hole indistinguishable at a
glance from "the gaps look inconsistent."

### Verifying changes to this pair

Eyeballing a screenshot was not sufficient to catch bug 2 — it only showed
up at DPR > 1, which a default headless screenshot doesn't exercise. If
touching the sizing logic again, verify by reading real
`getBoundingClientRect()` values back out via a headless browser (Playwright
covers Chromium and WebKit — the latter is Safari's actual engine) across:
multiple `deviceScaleFactor`s (1, 2, 3+), multiple widths including
non-round ones and ones that land in each responsive breakpoint, and derive
the *expected* size per item from its own `colSpan`/`rowSpan` and the
grid's own resolved track widths — not by comparing tiles to each other,
which silently passes over bugs that affect a whole class of tile
uniformly (bug 3 above affected every non-square span identically, so nothing
looked "inconsistent" relative to its own kind, only relative to the grid's
actual geometry).

### Styling

All colors come from the CSS custom properties defined in
`src/styles/themes.css` (see `teaz_pro/docs/COLOR_SCHEMES.md`). Nothing in
either component hardcodes a color — that's what makes them theme-agnostic.
Consuming apps load the tokens via `@teeetime/teaz-pro-ui/themes.css`.
