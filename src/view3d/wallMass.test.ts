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
  it('does not fill an unmarked room', () => {
    const lines = [...loop(rect(0, 0, 4000, 3000), 'o'), ...loop(rect(200, 200, 3800, 2800), 'i')]
    const area = wallMass(lines, []).reduce((s, r) => s + (r.x1 - r.x0) * (r.y1 - r.y0), 0)
    expect(area).toBeLessThan(4000 * 3000 - 3600 * 2600 + 1)
  })
})
