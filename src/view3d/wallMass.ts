import { createMask, flood, open, type Mask } from '../detect/mask'
import { pointInPolygon, polygonCentroid } from '../model/geometry'
import type { Line, Room, Vec2 } from '../model/types'

/** Axis-aligned rectangle in plan mm. */
export type Rect = { x0: number; y0: number; x1: number; y1: number }

const CELL = 20 // mm per grid cell
const MAX_WALL = 450 // regions thicker than this are open space, not wall

/**
 * Solid wall regions implied by traced lines: space enclosed by lines that is neither
 * outside the flat nor inside a marked room, and thin enough to be a wall.
 * Returned as merged rectangles ready to extrude.
 */
export function wallMass(lines: Line[], rooms: Room[]): Rect[] {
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
  let mass: Mask = createMask(w, h)
  for (let i = 0; i < mass.data.length; i++) mass.data[i] = claimed.data[i] ? 0 : 1
  // Remove wide unclaimed areas (unmarked rooms); keep thin wall strips.
  const wide = open(mass, Math.floor(MAX_WALL / CELL / 2))
  for (let i = 0; i < mass.data.length; i++) if (wide.data[i]) mass.data[i] = 0
  mass = open(mass, 0)

  return mergeRects(mass).map((r) => ({
    x0: minX + r.x0 * CELL,
    y0: minY + r.y0 * CELL,
    x1: minX + r.x1 * CELL,
    y1: minY + r.y1 * CELL,
  }))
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
