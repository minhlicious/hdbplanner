import { describe, expect, it } from 'vitest'
import { signedArea, traceContours } from './contour'
import { detectWallLoops, footprintAreaPx, roomAt } from './detect'
import { createMask, open, type Mask } from './mask'

/** 300x200 flat: 10px outer walls at (20..280, 20..180), 6px internal wall at x=150 with a 30px door. */
function plan(): Mask {
  const m = createMask(300, 200)
  const fill = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m.data[y * 300 + x] = 1
  }
  fill(20, 20, 280, 30); fill(20, 170, 280, 180); fill(20, 20, 30, 180); fill(270, 20, 280, 180)
  fill(147, 30, 153, 100); fill(147, 130, 153, 170) // door gap y 100..130
  // Thin noise (text / door arc) that should be ignored by opening.
  fill(60, 60, 110, 61); fill(200, 80, 201, 120)
  return m
}

describe('contour tracing', () => {
  it('traces a filled square as one loop of its perimeter', () => {
    const m = createMask(10, 10)
    for (let y = 2; y < 6; y++) for (let x = 2; x < 6; x++) m.data[y * 10 + x] = 1
    const loops = traceContours(m)
    expect(loops).toHaveLength(1)
    expect(Math.abs(signedArea(loops[0]))).toBe(16)
  })
})

describe('wall detection', () => {
  const walls = open(plan(), 1)

  it('drops thin noise and keeps walls', () => {
    expect(walls.data[60 * 300 + 80]).toBe(0)
    expect(walls.data[25 * 300 + 100]).toBe(1)
  })

  it('finds axis-aligned wall faces with clean corners', () => {
    const loops = detectWallLoops(walls, { minWallPx: 3 })
    // outer face + inner face (the two rooms join through the door)
    expect(loops).toHaveLength(2)
    const outer = loops.reduce((a, b) => (Math.abs(signedArea(b)) > Math.abs(signedArea(a)) ? b : a))
    expect(outer).toHaveLength(4)
    for (const p of outer) {
      expect([20, 280]).toContain(Math.round(p.x))
      expect([20, 180]).toContain(Math.round(p.y))
    }
  })

  it('fills a room without leaking through the door', () => {
    const r = roomAt(walls, { x: 80, y: 100 }, 40)
    if ('error' in r) throw new Error(r.error)
    expect(r.leaked).toBe(false)
    const area = Math.abs(signedArea(r.polygon))
    // Left room interior is 117 x 140 = 16380 px²; allow the door threshold.
    expect(area).toBeGreaterThan(16380 * 0.95)
    expect(area).toBeLessThan(16380 * 1.1)
    expect(Math.max(...r.polygon.map((p) => p.x))).toBeLessThanOrEqual(160)
  })

  it('rejects clicks on a wall', () => {
    expect(roomAt(walls, { x: 25, y: 100 }, 40)).toHaveProperty('error')
  })

  it('measures the flat footprint', () => {
    expect(footprintAreaPx(walls)).toBe(260 * 160)
  })
})
