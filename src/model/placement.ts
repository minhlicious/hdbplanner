import type { Line, PlacedItem, Vec2 } from './types'

/**
 * Plan rotation θ: the item's width runs along (cos θ, sin θ) and its front faces (−sin θ, cos θ).
 */
export const frontDir = (rot: number): Vec2 => ({ x: -Math.sin(rot), y: Math.cos(rot) })
export const widthDir = (rot: number): Vec2 => ({ x: Math.cos(rot), y: Math.sin(rot) })

/** Footprint corners in plan space. */
export function footprint(i: Pick<PlacedItem, 'position' | 'rotation' | 'size'>): Vec2[] {
  const u = widthDir(i.rotation), f = frontDir(i.rotation)
  const hw = i.size.w / 2, hd = i.size.d / 2
  const at = (a: number, b: number) => ({ x: i.position.x + u.x * a + f.x * b, y: i.position.y + u.y * a + f.y * b })
  return [at(-hw, -hd), at(hw, -hd), at(hw, hd), at(-hw, hd)]
}

const WALL_SNAP = 300
const EDGE_SNAP = 120

/**
 * Snaps an item being dragged to `target`: back against the nearest wall line (rotating to face away from it),
 * then sideways flush to wall ends and neighbouring items on the same wall.
 */
export function snapPlacement(
  item: Pick<PlacedItem, 'size' | 'rotation'>,
  target: Vec2,
  lines: Line[],
  others: Pick<PlacedItem, 'position' | 'rotation' | 'size'>[],
  /** Optional: only snap to wall sides where the item would end up inside (e.g. a room). */
  isInside?: (p: Vec2) => boolean,
): { position: Vec2; rotation: number; wall: Line | null } {
  let best: { line: Line; dist: number; t: number; u: Vec2; f: Vec2 } | null = null
  for (const line of lines) {
    const dx = line.b.x - line.a.x, dy = line.b.y - line.a.y
    const len = Math.hypot(dx, dy)
    if (len < 100) continue
    const u = { x: dx / len, y: dy / len }
    const n = { x: -u.y, y: u.x }
    const rel = { x: target.x - line.a.x, y: target.y - line.a.y }
    const t = rel.x * u.x + rel.y * u.y
    const side = rel.x * n.x + rel.y * n.y
    if (t < -item.size.w / 2 || t > len + item.size.w / 2) continue
    const dist = Math.abs(side) - item.size.d / 2
    if (dist > WALL_SNAP || Math.abs(side) < 1) continue
    const s = Math.sign(side)
    const probe = { x: line.a.x + u.x * Math.min(Math.max(t, 0), len) + n.x * s * item.size.d, y: line.a.y + u.y * Math.min(Math.max(t, 0), len) + n.y * s * item.size.d }
    if (isInside && !isInside(probe)) continue
    if (!best || dist < best.dist) {
      best = { line, dist, t, u, f: { x: n.x * s, y: n.y * s } }
    }
  }
  if (!best) return { position: target, rotation: item.rotation, wall: null }

  const { line, u, f } = best
  const rotation = Math.atan2(-f.x, f.y)
  const len = Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y)
  let t = best.t
  const hw = item.size.w / 2
  // Edge candidates along the wall: wall ends, and edges of neighbours on this wall.
  const edges: number[] = [0, len]
  for (const o of others) {
    const rel = { x: o.position.x - line.a.x, y: o.position.y - line.a.y }
    const ot = rel.x * u.x + rel.y * u.y
    const off = Math.abs(rel.x * f.x + rel.y * f.y)
    if (off > Math.max(o.size.d, item.size.d) + 50) continue
    const ohw = Math.abs(Math.cos(o.rotation - rotation)) > 0.7 ? o.size.w / 2 : o.size.d / 2
    edges.push(ot - ohw, ot + ohw)
  }
  let bestShift = EDGE_SNAP
  let shift = 0
  for (const e of edges) {
    for (const mine of [t - hw, t + hw]) {
      const d = e - mine
      if (Math.abs(d) < Math.abs(bestShift)) { bestShift = d; shift = d }
    }
  }
  t += shift
  const base = { x: line.a.x + u.x * t, y: line.a.y + u.y * t }
  return {
    position: { x: base.x + f.x * (item.size.d / 2), y: base.y + f.y * (item.size.d / 2) },
    rotation,
    wall: line,
  }
}
