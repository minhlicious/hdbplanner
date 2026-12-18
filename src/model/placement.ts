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

/* ---------------- furniture: gap-closing wall snap, rotation snap, wall distances ---------------- */

type Footprinted = Pick<PlacedItem, 'position' | 'rotation' | 'size'>

const DEG = Math.PI / 180
/** How close (in angle) an item must be to square with a wall before it aligns to it. */
export const ALIGN_TOL = 10 * DEG
export const ROTATE_STEP = 15 * DEG
/** Walls within this distance of an item's footprint attract its rotation. */
const ROTATE_NEAR = 600

const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y

/** Half the footprint's extent along unit direction `dir`. */
export function extentAlong(i: Pick<PlacedItem, 'rotation' | 'size'>, dir: Vec2) {
  return (Math.abs(dot(widthDir(i.rotation), dir)) * i.size.w + Math.abs(dot(frontDir(i.rotation), dir)) * i.size.d) / 2
}

/** Signed angle from `rot` to the nearest angle square with `wallAngle` (a multiple of 90° off it), in [−45°, 45°). */
export function squareDiff(rot: number, wallAngle: number) {
  const q = Math.PI / 2
  let d = (wallAngle - rot) % q
  if (d < -q / 2) d += q
  if (d >= q / 2) d -= q
  return d
}

const lineAngle = (l: Line) => Math.atan2(l.b.y - l.a.y, l.b.x - l.a.x)

/**
 * Closes the gap between a dragged item and the nearest wall without turning it. Only walls the item is already
 * (nearly) square to count; the item's rotation is then trued up to exactly square. The side facing the wall
 * goes flush against it, and the item slides flush to wall ends and neighbours along that wall.
 */
export function snapToWall(
  item: Pick<PlacedItem, 'size' | 'rotation'>,
  target: Vec2,
  lines: Line[],
  others: Footprinted[],
  isInside?: (p: Vec2) => boolean,
): { position: Vec2; rotation: number; wall: Line | null } {
  let best: { line: Line; dist: number; t: number; u: Vec2; n: Vec2; len: number; rot: number } | null = null
  for (const line of lines) {
    const dx = line.b.x - line.a.x, dy = line.b.y - line.a.y
    const len = Math.hypot(dx, dy)
    if (len < 100) continue
    const diff = squareDiff(item.rotation, lineAngle(line))
    if (Math.abs(diff) > ALIGN_TOL) continue
    const rot = item.rotation + diff
    const u = { x: dx / len, y: dy / len }
    const rel = { x: target.x - line.a.x, y: target.y - line.a.y }
    const t = dot(rel, u)
    const side = rel.x * -u.y + rel.y * u.x
    if (Math.abs(side) < 1) continue
    const n = { x: -u.y * Math.sign(side), y: u.x * Math.sign(side) }
    const ext = extentAlong({ rotation: rot, size: item.size }, n)
    const along = extentAlong({ rotation: rot, size: item.size }, u)
    if (t < -along || t > len + along) continue
    const dist = Math.abs(side) - ext
    if (dist > WALL_SNAP) continue
    const tc = Math.min(Math.max(t, 0), len)
    if (isInside && !isInside({ x: line.a.x + u.x * tc + n.x * ext * 2, y: line.a.y + u.y * tc + n.y * ext * 2 })) continue
    if (!best || Math.abs(dist) < Math.abs(best.dist)) best = { line, dist, t, u, n, len, rot }
  }
  if (!best) return { position: target, rotation: item.rotation, wall: null }

  const { line, u, n, len, rot } = best
  const me = { rotation: rot, size: item.size }
  const ext = extentAlong(me, n)
  const half = extentAlong(me, u)
  const edges: number[] = [0, len]
  for (const o of others) {
    const rel = { x: o.position.x - line.a.x, y: o.position.y - line.a.y }
    if (dot(rel, n) - extentAlong(o, n) > 2 * ext + 50 || dot(rel, n) < 0) continue
    const ot = dot(rel, u), oh = extentAlong(o, u)
    edges.push(ot - oh, ot + oh)
  }
  let shift = 0, bestShift = EDGE_SNAP
  for (const e of edges) {
    for (const mine of [best.t - half, best.t + half]) {
      const d = e - mine
      if (Math.abs(d) < Math.abs(bestShift)) bestShift = shift = d
    }
  }
  const t = best.t + shift
  return {
    position: { x: line.a.x + u.x * t + n.x * ext, y: line.a.y + u.y * t + n.y * ext },
    rotation: rot,
    wall: line,
  }
}

/**
 * Rotation while turning an item with its ring: snaps square to a nearby wall when within ALIGN_TOL,
 * otherwise to ROTATE_STEP increments. `free` skips all snapping.
 */
export function snapRotation(raw: number, item: Footprinted, lines: Line[], free = false): { rotation: number; wall: Line | null } {
  if (free) return { rotation: raw, wall: null }
  const reach = Math.hypot(item.size.w, item.size.d) / 2 + ROTATE_NEAR
  let best: { d: number; line: Line } | null = null
  for (const line of lines) {
    if (Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y) < 100) continue
    if (distToSeg(item.position, line.a, line.b) > reach) continue
    const d = squareDiff(raw, lineAngle(line))
    if (Math.abs(d) <= ALIGN_TOL && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, line }
  }
  if (best) return { rotation: raw + best.d, wall: best.line }
  return { rotation: Math.round(raw / ROTATE_STEP) * ROTATE_STEP, wall: null }
}

function distToSeg(p: Vec2, a: Vec2, b: Vec2) {
  const ab = { x: b.x - a.x, y: b.y - a.y }
  const l2 = dot(ab, ab) || 1
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / l2))
  return Math.hypot(p.x - a.x - ab.x * t, p.y - a.y - ab.y * t)
}

export interface WallGap {
  from: Vec2
  to: Vec2
  dist: number
}

/** Clear distance from the middle of each footprint side straight out to the first wall line (up to `max`). */
export function wallGaps(item: Footprinted, lines: Line[], max = 6000): WallGap[] {
  const u = widthDir(item.rotation), f = frontDir(item.rotation)
  const dirs: [Vec2, number][] = [
    [f, item.size.d / 2],
    [{ x: -f.x, y: -f.y }, item.size.d / 2],
    [u, item.size.w / 2],
    [{ x: -u.x, y: -u.y }, item.size.w / 2],
  ]
  const out: WallGap[] = []
  for (const [dir, half] of dirs) {
    const from = { x: item.position.x + dir.x * half, y: item.position.y + dir.y * half }
    let hit = Infinity
    for (const l of lines) {
      const e = { x: l.b.x - l.a.x, y: l.b.y - l.a.y }
      const den = dir.x * e.y - dir.y * e.x
      if (Math.abs(den) < 1e-9) continue
      const w = { x: l.a.x - from.x, y: l.a.y - from.y }
      const s = (w.x * e.y - w.y * e.x) / den // along ray
      const r = (w.x * dir.y - w.y * dir.x) / den // along segment
      if (s >= -1 && r >= 0 && r <= 1 && s < hit) hit = s
    }
    if (hit <= max) {
      const d = Math.max(0, hit)
      out.push({ from, to: { x: from.x + dir.x * d, y: from.y + dir.y * d }, dist: Math.round(d) })
    }
  }
  return out
}
