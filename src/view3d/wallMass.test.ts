import { describe, expect, it } from 'vitest'
import type { Line, Room, Vec2 } from '../model/types'
import { wallMass } from './wallMass'

const loop = (pts: Vec2[], id: string): Line[] => pts.map((a, i) => ({ id: id + i, a, b: pts[(i + 1) % pts.length] }))
const rect = (x0: number, y0: number, x1: number, y1: number) => [
  { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 },
]

describe('wallMass', () => {
  it('fills the space between outer and inner wall faces', () => {
    const lines = [...loop(rect(0, 0, 4000, 3000), 'o'), ...loop(rect(200, 200, 3800, 2800), 'i')]
    const rooms: Room[] = [{ id: 'r', type: 'Living', name: 'L', polygon: rect(200, 200, 3800, 2800) }]
    const area = wallMass(lines, rooms).reduce((s, r) => s + (r.x1 - r.x0) * (r.y1 - r.y0), 0)
    const expected = 4000 * 3000 - 3600 * 2600
    expect(area).toBeGreaterThan(expected * 0.85)
    expect(area).toBeLessThan(expected * 1.25)
  })
  it('keeps a thick T-junction block whole', () => {
    // Outer box 6000x4000 with 200 walls; a 600-wide wall across the middle and a 700x700 block on it.
    const face = (pts: Vec2[], id: string) => loop(pts, id)
    const lines = [
      ...face(rect(0, 0, 6000, 4000), 'o'),
      // left room interior
      ...face([{ x: 200, y: 200 }, { x: 5800, y: 200 }, { x: 5800, y: 1700 }, { x: 3350, y: 1700 }, { x: 3350, y: 1500 }, { x: 2650, y: 1500 }, { x: 2650, y: 1700 }, { x: 200, y: 1700 }], 'a'),
      ...face(rect(200, 2300, 5800, 3800), 'b'),
    ]
    const rooms: Room[] = [
      { id: 'r1', type: 'Living', name: 'L', polygon: rect(200, 200, 5800, 1500) },
      { id: 'r2', type: 'Bedroom', name: 'B', polygon: rect(200, 2300, 5800, 3800) },
    ]
    const rects = wallMass(lines, rooms)
    const covered = (p: Vec2) => rects.some((r) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1)
    expect(covered({ x: 3000, y: 1600 })).toBe(true) // the block
    expect(covered({ x: 1000, y: 2000 })).toBe(true) // the 600-thick wall
    expect(covered({ x: 3000, y: 1000 })).toBe(false) // room floor
  })
  it('does not fill an unmarked room', () => {
    const lines = [...loop(rect(0, 0, 4000, 3000), 'o'), ...loop(rect(200, 200, 3800, 2800), 'i')]
    const area = wallMass(lines, []).reduce((s, r) => s + (r.x1 - r.x0) * (r.y1 - r.y0), 0)
    expect(area).toBeLessThan(4000 * 3000 - 3600 * 2600 + 1)
  })
})
