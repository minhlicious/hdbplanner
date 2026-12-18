import { describe, expect, it } from 'vitest'
import { CHANGELOG, unseenEntries } from './changelog'

describe('changelog', () => {
  it('has unique ids, valid dates, newest first', () => {
    expect(new Set(CHANGELOG.map((e) => e.id)).size).toBe(CHANGELOG.length)
    for (const e of CHANGELOG) {
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(e.items.length).toBeGreaterThan(0)
    }
    const dates = CHANGELOG.map((e) => e.date)
    expect([...dates].sort().reverse()).toEqual(dates)
  })

  it('lists only entries newer than the one seen', () => {
    const log = [
      { id: 'c', date: '2026-01-03', title: 'C', items: ['c'] },
      { id: 'b', date: '2026-01-02', title: 'B', items: ['b'] },
      { id: 'a', date: '2026-01-01', title: 'A', items: ['a'] },
    ]
    expect(unseenEntries('c', log)).toEqual([])
    expect(unseenEntries('a', log).map((e) => e.id)).toEqual(['c', 'b'])
    expect(unseenEntries('gone', log)).toHaveLength(3)
  })
})
