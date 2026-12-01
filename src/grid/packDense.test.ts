import { describe, expect, it } from 'vitest'
import { packDense, packedRows } from './packDense'

const at = (p: { col: number; row: number }) => [p.col, p.row]

describe('packDense', () => {
  it('reproduces the portal default desktop layout (5 columns)', () => {
    // Time, Weekly km 2x2, Study, Status 1x2, Latest run, Transit, Calendar 2x1, Performance 3x1, Wiki, DJ-Cloud, Account
    const items = [
      { w: 1, h: 1 },
      { w: 2, h: 2 },
      { w: 1, h: 1 },
      { w: 1, h: 2 },
      { w: 1, h: 1 },
      { w: 1, h: 1 },
      { w: 2, h: 1 },
      { w: 3, h: 1 },
      { w: 1, h: 1 },
      { w: 1, h: 1 },
      { w: 1, h: 1 },
    ]
    expect(packDense(items, 5).map(at)).toEqual([
      [0, 0], // Time
      [1, 0], // Weekly km
      [3, 0], // Study
      [4, 0], // Status
      [0, 1], // Latest run
      [3, 1], // Transit
      [0, 2], // Calendar
      [2, 2], // Performance
      [0, 3], // Wiki
      [1, 3], // DJ-Cloud
      [2, 3], // Account
    ])
  })

  it('backfills earlier gaps (dense), unlike sparse flow', () => {
    // A 3-wide item doesn't fit after the first 1x1 in a 3-column row, so it goes to row 1; the next 1x1 fills row 0.
    const placed = packDense(
      [
        { w: 1, h: 1 },
        { w: 3, h: 1 },
        { w: 1, h: 1 },
      ],
      3,
    )
    expect(placed.map(at)).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
    ])
  })

  it('clamps items wider than the grid', () => {
    expect(packDense([{ w: 5, h: 1 }], 3)[0]).toEqual({ col: 0, row: 0, w: 3, h: 1 })
  })

  it('pairs half-width items on the phone grid', () => {
    // half, full, half: the second half fills the gap next to the first.
    const placed = packDense(
      [
        { w: 3, h: 3 },
        { w: 6, h: 4 },
        { w: 3, h: 3 },
      ],
      6,
    )
    expect(placed.map(at)).toEqual([
      [0, 0],
      [0, 3],
      [3, 0],
    ])
    expect(packedRows(placed)).toBe(7)
  })

  it('handles an empty list', () => {
    expect(packDense([], 5)).toEqual([])
    expect(packedRows([])).toBe(0)
  })
})
