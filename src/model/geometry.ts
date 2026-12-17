import type { Vec2 } from './types'

export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y })
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y })
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y)
export const same = (a: Vec2, b: Vec2, eps = 0.5) => dist(a, b) <= eps

/** Constrain `p` so the segment from `from` is at a multiple of `stepDeg`. */
export function snapAngle(from: Vec2, p: Vec2, stepDeg = 45): Vec2 {
  const d = sub(p, from)
  const len = Math.hypot(d.x, d.y)
  if (len === 0) return p
  const step = (stepDeg * Math.PI) / 180
  const ang = Math.round(Math.atan2(d.y, d.x) / step) * step
  return { x: from.x + Math.cos(ang) * len, y: from.y + Math.sin(ang) * len }
}

/** Shoelace area (absolute), in the same units squared. */
export function polygonArea(poly: Vec2[]) {
  let s = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    s += a.x * b.y - b.x * a.y
  }
  return Math.abs(s) / 2
}

export function polygonCentroid(poly: Vec2[]): Vec2 {
  let x = 0, y = 0, a = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    const c = p.x * q.y - q.x * p.y
    a += c
    x += (p.x + q.x) * c
    y += (p.y + q.y) * c
  }
  if (Math.abs(a) < 1e-9) {
    const n = poly.length || 1
    return { x: poly.reduce((s, p) => s + p.x, 0) / n, y: poly.reduce((s, p) => s + p.y, 0) / n }
  }
  return { x: x / (3 * a), y: y / (3 * a) }
}

export function pointInPolygon(p: Vec2, poly: Vec2[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

export function distToSegment(p: Vec2, a: Vec2, b: Vec2) {
  const ab = sub(b, a)
  const len2 = ab.x * ab.x + ab.y * ab.y
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / len2))
  return dist(p, { x: a.x + ab.x * t, y: a.y + ab.y * t })
}

/** The four corners of a wall drawn as a thick segment. */
export function wallOutline(a: Vec2, b: Vec2, thickness: number): Vec2[] {
  const d = sub(b, a)
  const len = Math.hypot(d.x, d.y) || 1
  const n = { x: (-d.y / len) * (thickness / 2), y: (d.x / len) * (thickness / 2) }
  return [add(a, n), add(b, n), sub(b, n), sub(a, n)]
}

export function nearest(p: Vec2, candidates: Vec2[], maxDist: number): Vec2 | null {
  let best: Vec2 | null = null
  let bestD = maxDist
  for (const c of candidates) {
    const d = dist(p, c)
    if (d <= bestD) { best = c; bestD = d }
  }
  return best
}
