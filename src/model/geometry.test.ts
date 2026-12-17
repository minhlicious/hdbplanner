import { describe, expect, it } from 'vitest'
import * as g from './geometry'

describe('geometry', () => {
  it('snaps angles to 45° steps', () => {
    const p = g.snapAngle({ x: 0, y: 0 }, { x: 100, y: 8 })
    expect(p.y).toBeCloseTo(0)
    expect(p.x).toBeCloseTo(Math.hypot(100, 8))
  })
  it('computes polygon area and centroid', () => {
    const sq = [{ x: 0, y: 0 }, { x: 2000, y: 0 }, { x: 2000, y: 3000 }, { x: 0, y: 3000 }]
    expect(g.polygonArea(sq)).toBe(6_000_000)
    expect(g.polygonCentroid(sq)).toEqual({ x: 1000, y: 1500 })
    expect(g.pointInPolygon({ x: 10, y: 10 }, sq)).toBe(true)
    expect(g.pointInPolygon({ x: -10, y: 10 }, sq)).toBe(false)
  })
  it('measures distance to a segment', () => {
    expect(g.distToSegment({ x: 50, y: 30 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(30)
    expect(g.distToSegment({ x: 130, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(30)
  })
})
