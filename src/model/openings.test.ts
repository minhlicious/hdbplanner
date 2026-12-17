import { describe, expect, it } from 'vitest'
import { createOpening, cutLinesForDoor, measureWall } from './openings'
import type { Line } from './types'

const L = (id: string, ax: number, ay: number, bx: number, by: number): Line => ({ id, a: { x: ax, y: ay }, b: { x: bx, y: by } })

describe('openings', () => {
  it('reads wall thickness from the wall-end caps of a door gap', () => {
    // wall faces y=0 and y=200, gap between x=1000 and x=1900 with caps
    const lines = [L('1', 0, 0, 1000, 0), L('2', 0, 200, 1000, 200), L('c1', 1000, 0, 1000, 200),
      L('3', 1900, 0, 3000, 0), L('4', 1900, 200, 3000, 200), L('c2', 1900, 0, 1900, 200)]
    expect(measureWall({ x: 1000, y: 0 }, { x: 1900, y: 0 }, lines)).toEqual({ depth: 200, side: 1 })
    expect(measureWall({ x: 1000, y: 200 }, { x: 1900, y: 200 }, lines)).toEqual({ depth: 200, side: -1 })
  })

  it('reads thickness from the opposite face for a window', () => {
    const lines = [L('1', 0, 0, 3000, 0), L('2', 0, 120, 3000, 120)]
    expect(measureWall({ x: 1000, y: 120 }, { x: 2200, y: 120 }, lines)).toEqual({ depth: 120, side: -1 })
  })

  it('snaps a window span onto the nearest face before measuring', () => {
    const lines = [L('1', 0, 0, 3000, 0), L('2', 0, 130, 3000, 130)]
    const w = createOpening('window', 'casement', { x: 1000, y: 40 }, { x: 2200, y: 40 }, lines)
    expect(w.a.y).toBeCloseTo(0)
    expect(w.depth).toBe(130)
  })

  it('cuts a continuous wall and caps both sides for a door', () => {
    const lines = [L('1', 0, 0, 3000, 0), L('2', 0, 150, 3000, 150), L('x', 500, 150, 500, 2000)]
    const door = createOpening('door', 'single', { x: 1000, y: 0 }, { x: 1900, y: 0 }, lines)
    expect(door.depth).toBe(150)
    const out = cutLinesForDoor(lines, door)
    const horiz = out.filter((l) => l.a.y === l.b.y).map((l) => [Math.round(Math.min(l.a.x, l.b.x)), Math.round(Math.max(l.a.x, l.b.x))]).sort((p, q) => p[0] - q[0] || p[1] - q[1])
    expect(horiz).toEqual([[0, 1000], [0, 1000], [1900, 3000], [1900, 3000]])
    expect(out.filter((l) => Math.abs(l.a.x - l.b.x) < 1 && (Math.round(l.a.x) === 1000 || Math.round(l.a.x) === 1900))).toHaveLength(2)
    expect(out.find((l) => l.id === 'x')).toBeDefined()
  })
})
