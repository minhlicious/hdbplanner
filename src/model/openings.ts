import type { LayerFlags, Line, Vec2 } from './types'
import { newId } from './types'

export type DoorType = 'single' | 'double' | 'sliding' | 'shelter'
export type WindowType = 'casement' | 'sliding' | 'bay'

export interface Opening extends LayerFlags {
  id: string
  /** Optional name shown in the layers panel. */
  name?: string
  kind: 'door' | 'window'
  type: DoorType | WindowType
  /** Span along one wall face. */
  a: Vec2
  b: Vec2
  /** Wall thickness across the opening (mm). */
  depth: number
  /** Which side of a→b the wall body lies: +1 = left normal (−u.y, u.x), −1 = right. */
  side: 1 | -1
  /** Bottom and top of the opening above the floor (mm). */
  sill: number
  head: number
  /** Door: swing to the other side. */
  flipSwing: boolean
  /** Door: hinge at b instead of a. */
  flipHinge: boolean
}

export const DOOR_TYPES: { type: DoorType; label: string }[] = [
  { type: 'single', label: 'Single swing' },
  { type: 'double', label: 'Double swing' },
  { type: 'sliding', label: 'Sliding' },
  { type: 'shelter', label: 'Shelter (steel)' },
]
export const WINDOW_TYPES: { type: WindowType; label: string }[] = [
  { type: 'casement', label: 'Casement' },
  { type: 'sliding', label: 'Sliding' },
  { type: 'bay', label: 'Bay / ledge' },
]

export const DEFAULT_WALL = 150

/** Local frame of an opening: u along the span, n into the wall body. */
export function frame(o: Pick<Opening, 'a' | 'b' | 'side'>) {
  const dx = o.b.x - o.a.x, dy = o.b.y - o.a.y
  const width = Math.hypot(dx, dy) || 1
  const u = { x: dx / width, y: dy / width }
  const n = { x: -u.y * o.side, y: u.x * o.side }
  return { u, n, width }
}

/** Footprint rectangle (a, b, b + n·depth, a + n·depth). */
export function openingRect(o: Opening): Vec2[] {
  const { n } = frame(o)
  const off = (p: Vec2) => ({ x: p.x + n.x * o.depth, y: p.y + n.y * o.depth })
  return [o.a, o.b, off(o.b), off(o.a)]
}

const near = (p: Vec2, q: Vec2, tol: number) => Math.hypot(p.x - q.x, p.y - q.y) <= tol

/**
 * Works out wall thickness and which side the wall is on, for a span a→b on one wall face:
 * 1. a wall-end cap line starting at a or b, perpendicular to the span (wall-to-wall door gap);
 * 2. otherwise the nearest parallel face across from the span's midpoint (window in a wall);
 * 3. otherwise a default thickness on the left side.
 */
export function measureWall(a: Vec2, b: Vec2, lines: Line[]): { depth: number; side: 1 | -1 } {
  const dx = b.x - a.x, dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const u = { x: dx / len, y: dy / len }
  const n0 = { x: -u.y, y: u.x }
  // 1. caps
  for (const l of lines) {
    for (const [p, q] of [[l.a, l.b], [l.b, l.a]] as const) {
      if (!near(p, a, 30) && !near(p, b, 30)) continue
      const vx = q.x - p.x, vy = q.y - p.y
      const vl = Math.hypot(vx, vy)
      if (vl < 20 || vl > 1000) continue
      if (Math.abs((vx * u.x + vy * u.y) / vl) > 0.2) continue // not perpendicular
      const s = vx * n0.x + vy * n0.y
      return { depth: Math.round(Math.abs(s)), side: s >= 0 ? 1 : -1 }
    }
  }
  // 2. parallel face across from the midpoint
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  let best: { depth: number; side: 1 | -1 } | null = null
  for (const l of lines) {
    const lx = l.b.x - l.a.x, ly = l.b.y - l.a.y
    const ll = Math.hypot(lx, ly)
    if (ll < 1 || Math.abs((lx * u.x + ly * u.y) / ll) < 0.95) continue
    // distance from m to the line along n0, and m's projection must fall on the segment
    const t = ((m.x - l.a.x) * lx + (m.y - l.a.y) * ly) / (ll * ll)
    if (t < 0 || t > 1) continue
    const d = (l.a.x - m.x) * n0.x + (l.a.y - m.y) * n0.y
    if (Math.abs(d) < 30 || Math.abs(d) > 700) continue
    if (!best || Math.abs(d) < best.depth) best = { depth: Math.round(Math.abs(d)), side: d >= 0 ? 1 : -1 }
  }
  return best ?? { depth: DEFAULT_WALL, side: 1 }
}

/**
 * If the span lies close to (within `tol` of) a parallel wall line, moves both points onto it,
 * so clicks slightly inside the wall still measure from the real face.
 */
export function snapSpanToFace(a: Vec2, b: Vec2, lines: Line[], tol = 80): [Vec2, Vec2] {
  const dx = b.x - a.x, dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const u = { x: dx / len, y: dy / len }
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  let best: { d: number; l: Line } | null = null
  for (const l of lines) {
    const lx = l.b.x - l.a.x, ly = l.b.y - l.a.y
    const ll = Math.hypot(lx, ly)
    if (ll < 1 || Math.abs((lx * u.x + ly * u.y) / ll) < 0.98) continue
    const t = ((m.x - l.a.x) * lx + (m.y - l.a.y) * ly) / (ll * ll)
    if (t < 0 || t > 1) continue
    const d = Math.abs(((m.x - l.a.x) * ly - (m.y - l.a.y) * lx) / ll)
    if (d <= tol && (!best || d < best.d)) best = { d, l }
  }
  if (!best || best.d < 0.5) return [a, b]
  const { l } = best
  const lx = l.b.x - l.a.x, ly = l.b.y - l.a.y
  const ll2 = lx * lx + ly * ly
  const proj = (p: Vec2) => {
    const t = ((p.x - l.a.x) * lx + (p.y - l.a.y) * ly) / ll2
    return { x: l.a.x + lx * t, y: l.a.y + ly * t }
  }
  return [proj(a), proj(b)]
}

export function createOpening(kind: 'door' | 'window', type: DoorType | WindowType, a0: Vec2, b0: Vec2, lines: Line[]): Opening {
  const [a, b] = kind === 'window' ? snapSpanToFace(a0, b0, lines) : [a0, b0]
  const { depth, side } = measureWall(a, b, lines)
  const sill = kind === 'door' ? 0 : type === 'bay' ? 500 : 900
  const head = kind === 'door' ? (type === 'shelter' ? 2000 : 2100) : 2100
  return { id: newId(), kind, type, a, b, depth, side, sill, head, flipSwing: false, flipHinge: false }
}

/**
 * For doors: removes wall lines running across the opening (inside its footprint) and adds
 * end caps so the wall on each side stays closed. Windows leave lines alone.
 */
export function cutLinesForDoor(lines: Line[], o: Opening): Line[] {
  const { u, n, width } = frame(o)
  const out: Line[] = []
  const local = (p: Vec2) => ({ s: (p.x - o.a.x) * u.x + (p.y - o.a.y) * u.y, t: (p.x - o.a.x) * n.x + (p.y - o.a.y) * n.y })
  const world = (s: number, t: number) => ({ x: o.a.x + u.x * s + n.x * t, y: o.a.y + u.y * s + n.y * t })
  const eps = 15
  for (const l of lines) {
    const p = local(l.a), q = local(l.b)
    const parallel = Math.abs(p.t - q.t) < 5
    const inBand = p.t > -eps && p.t < o.depth + eps
    const s0 = Math.min(p.s, q.s), s1 = Math.max(p.s, q.s)
    if (!parallel || !inBand || s1 <= eps || s0 >= width - eps) {
      out.push(l)
      continue
    }
    const t = (p.t + q.t) / 2
    if (s0 < -1) out.push({ id: newId(), a: world(s0, t), b: world(0, t) })
    if (s1 > width + 1) out.push({ id: newId(), a: world(width, t), b: world(s1, t) })
  }
  // End caps across the wall at each side of the opening.
  for (const s of [0, width]) {
    const c0 = world(s, 0), c1 = world(s, o.depth)
    const exists = out.some((l) => (near(l.a, c0, 20) && near(l.b, c1, 20)) || (near(l.a, c1, 20) && near(l.b, c0, 20)))
    if (!exists) out.push({ id: newId(), a: c0, b: c1 })
  }
  return out
}
