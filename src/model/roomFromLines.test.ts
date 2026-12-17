import { describe, expect, it } from 'vitest'
import { polygonArea } from './geometry'
import { createOpening } from './openings'
import { roomFromLines } from './roomFromLines'
import type { Line, Vec2 } from './types'

const loop = (pts: Vec2[], id: string): Line[] => pts.map((a, i) => ({ id: id + i, a, b: pts[(i + 1) % pts.length] }))
const rect = (x0: number, y0: number, x1: number, y1: number) => [
  { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 },
]

describe('roomFromLines', () => {
  it('outlines a closed room within one grid cell', () => {
    const r = roomFromLines(loop(rect(0, 0, 3000, 2000), 'r'), [], { x: 1500, y: 1000 })
    if ('error' in r) throw new Error(r.error)
    const area = polygonArea(r.polygon)
    expect(area).toBeGreaterThan(2960 * 1960)
    expect(area).toBeLessThanOrEqual(3000 * 2000)
  })
  it('treats a door gap as closed', () => {
    // two rooms side by side sharing a 100mm wall with a 900 door gap
    const lines = [
      ...loop(rect(0, 0, 6100, 2000), 'o'),
      { id: 'w1', a: { x: 3000, y: 0 }, b: { x: 3000, y: 500 } },
      { id: 'w2', a: { x: 3100, y: 0 }, b: { x: 3100, y: 500 } },
      { id: 'c1', a: { x: 3000, y: 500 }, b: { x: 3100, y: 500 } },
      { id: 'w3', a: { x: 3000, y: 1400 }, b: { x: 3000, y: 2000 } },
      { id: 'w4', a: { x: 3100, y: 1400 }, b: { x: 3100, y: 2000 } },
      { id: 'c2', a: { x: 3000, y: 1400 }, b: { x: 3100, y: 1400 } },
    ]
    const door = createOpening('door', 'single', { x: 3000, y: 500 }, { x: 3000, y: 1400 }, lines)
    expect(door.depth).toBe(100)
    const r = roomFromLines(lines, [door], { x: 1000, y: 1000 })
    if ('error' in r) throw new Error(r.error)
    expect(Math.max(...r.polygon.map((p) => p.x))).toBeLessThanOrEqual(3020)
    const leaky = roomFromLines(lines, [], { x: 1000, y: 1000 })
    if ('error' in leaky) throw new Error(leaky.error)
    expect(Math.max(...leaky.polygon.map((p) => p.x))).toBeGreaterThan(5000)
  })
  it('reports open areas', () => {
    const lines: Line[] = [{ id: 'a', a: { x: 0, y: 0 }, b: { x: 1000, y: 0 } }]
    expect(roomFromLines(lines, [], { x: 500, y: 500 })).toHaveProperty('error')
  })
})
