import { createMask, flood, type Mask } from '../detect/mask'
import { pointInPolygon, polygonCentroid } from '../model/geometry'
import { frame, openingRect, type Opening } from '../model/openings'
import type { Line, Room, Vec2 } from '../model/types'

/** Axis-aligned rectangle in plan mm. */
export type Rect = { x0: number; y0: number; x1: number; y1: number }

const CELL = 20 // mm per grid cell
const MAX_WALL = 900 // enclosed regions thicker than this are open space (unmarked rooms), not wall

/**
 * Solid wall regions implied by traced lines: space enclosed by lines that is neither
 * outside the flat nor inside a marked room, and thin enough to be a wall.
 * Returned as merged rectangles ready to extrude.
 */
export function wallMass(lines: Line[], rooms: Room[], openings: Opening[] = []): Rect[] {
  if (!lines.length) return []
  const pts = lines.flatMap((l) => [l.a, l.b])
  const minX = Math.min(...pts.map((p) => p.x)) - 2 * CELL
  const minY = Math.min(...pts.map((p) => p.y)) - 2 * CELL
  const w = Math.ceil((Math.max(...pts.map((p) => p.x)) + 2 * CELL - minX) / CELL)
  const h = Math.ceil((Math.max(...pts.map((p) => p.y)) + 2 * CELL - minY) / CELL)
  if (w * h > 4_000_000) return [] // absurdly large plan; skip
  const toCell = (p: Vec2) => ({ x: (p.x - minX) / CELL, y: (p.y - minY) / CELL })

  // Rasterise lines as barriers.
  const barrier = createMask(w, h)
  for (const l of lines) {
    const a = toCell(l.a), b = toCell(l.b)
    const steps = Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 2) + 1
    for (let i = 0; i <= steps; i++) {
      const x = Math.floor(a.x + ((b.x - a.x) * i) / steps)
      const y = Math.floor(a.y + ((b.y - a.y) * i) / steps)
      if (x >= 0 && y >= 0 && x < w && y < h) barrier.data[y * w + x] = 1
    }
  }
  const free = createMask(w, h)
  for (let i = 0; i < free.data.length; i++) free.data[i] = barrier.data[i] ? 0 : 1

  const claimed = flood(free, 0, 0) // outside
  for (const r of rooms) {
    const seed = interiorPoint(r.polygon)
    if (!seed) continue
    const c = toCell(seed)
    const region = flood(free, Math.floor(c.x), Math.floor(c.y))
    for (let i = 0; i < region.data.length; i++) claimed.data[i] |= region.data[i]
  }
  const mass = classifyWallRegions(claimed, barrier, MAX_WALL / CELL)
  // Cut doors and windows out of the full-height mass; they get lintels/sills instead.
  for (const o of openings) {
    const r = openingRect(o)
    const f = frame(o)
    const xs = r.map((p) => toCell(p).x), ys = r.map((p) => toCell(p).y)
    for (let y = Math.max(0, Math.floor(Math.min(...ys)) - 1); y <= Math.min(h - 1, Math.ceil(Math.max(...ys)) + 1); y++)
      for (let x = Math.max(0, Math.floor(Math.min(...xs)) - 1); x <= Math.min(w - 1, Math.ceil(Math.max(...xs)) + 1); x++) {
        const c = { x: minX + (x + 0.5) * CELL, y: minY + (y + 0.5) * CELL }
        const s = (c.x - o.a.x) * f.u.x + (c.y - o.a.y) * f.u.y
        const t = (c.x - o.a.x) * f.n.x + (c.y - o.a.y) * f.n.y
        if (s >= 0 && s <= f.width && t >= -CELL && t <= o.depth + CELL) mass.data[y * w + x] = 0
      }
  }

  return mergeRects(mass).map((r) => ({
    x0: minX + r.x0 * CELL,
    y0: minY + r.y0 * CELL,
    x1: minX + r.x1 * CELL,
    y1: minY + r.y1 * CELL,
  }))
}

/**
 * Unclaimed space splits into enclosed regions. A region is wall if its thickest point
 * (twice its largest inscribed radius) is at most maxThick cells. Whole regions are kept or
 * dropped, so thick blocks and T-junctions stay intact.
 */
function classifyWallRegions(claimed: Mask, barrier: Mask, maxThick: number): Mask {
  const { w, h } = claimed
  const n = w * h
  const dist = chamferDistance(claimed)
  const label = new Int32Array(n).fill(-1)
  const out = createMask(w, h)
  const stack: number[] = []
  const members: number[] = []
  for (let start = 0; start < n; start++) {
    if (claimed.data[start] || label[start] >= 0) continue
    // Region = unclaimed cells, 4-connected. Barrier cells belong to whatever they touch.
    members.length = 0
    stack.push(start)
    label[start] = start
    let maxD = 0
    let hasOpen = false
    while (stack.length) {
      const i = stack.pop()!
      members.push(i)
      if (!barrier.data[i]) hasOpen = true
      if (dist[i] > maxD) maxD = dist[i]
      const x = i % w
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= n || claimed.data[j] || label[j] >= 0) continue
        label[j] = start
        stack.push(j)
      }
    }
    // dist is in cells to the nearest claimed cell; thickness ≈ 2 × max distance.
    const keep = !hasOpen || 2 * maxD <= maxThick
    if (keep) for (const i of members) out.data[i] = 1
  }
  return out
}

/** Approximate Euclidean distance (in cells) from each cell to the nearest set cell of `m`. */
function chamferDistance(m: Mask): Float32Array {
  const { w, h } = m
  const INF = 1e9
  const d = new Float32Array(w * h)
  for (let i = 0; i < d.length; i++) d[i] = m.data[i] ? 0 : INF
  const D = 1, DD = Math.SQRT2
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!d[i]) continue
      let v = d[i]
      if (x > 0) v = Math.min(v, d[i - 1] + D)
      if (y > 0) {
        v = Math.min(v, d[i - w] + D)
        if (x > 0) v = Math.min(v, d[i - w - 1] + DD)
        if (x < w - 1) v = Math.min(v, d[i - w + 1] + DD)
      }
      d[i] = v
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x
      if (!d[i]) continue
      let v = d[i]
      if (x < w - 1) v = Math.min(v, d[i + 1] + D)
      if (y < h - 1) {
        v = Math.min(v, d[i + w] + D)
        if (x < w - 1) v = Math.min(v, d[i + w + 1] + DD)
        if (x > 0) v = Math.min(v, d[i + w - 1] + DD)
      }
      d[i] = v
    }
  return d
}

function interiorPoint(poly: Vec2[]): Vec2 | null {
  const c = polygonCentroid(poly)
  if (pointInPolygon(c, poly)) return c
  // Fallback: nudge a vertex toward the centroid.
  for (const p of poly) {
    const q = { x: p.x + (c.x - p.x) * 0.1, y: p.y + (c.y - p.y) * 0.1 }
    if (pointInPolygon(q, poly)) return q
  }
  return null
}

/** Greedy merge of foreground cells into rectangles (cell units, exclusive max). */
export function mergeRects(m: Mask): Rect[] {
  const { w, h } = m
  const used = new Uint8Array(w * h)
  const out: Rect[] = []
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!m.data[i] || used[i]) continue
      let x1 = x
      while (x1 < w && m.data[y * w + x1] && !used[y * w + x1]) x1++
      let y1 = y + 1
      outer: while (y1 < h) {
        for (let xx = x; xx < x1; xx++) if (!m.data[y1 * w + xx] || used[y1 * w + xx]) break outer
        y1++
      }
      for (let yy = y; yy < y1; yy++) for (let xx = x; xx < x1; xx++) used[yy * w + xx] = 1
      out.push({ x0: x, y0: y, x1, y1 })
    }
  }
  return out
}
