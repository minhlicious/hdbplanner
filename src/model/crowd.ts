import { pointInPolygon } from './geometry'
import type { PlacedItem, Room } from './types'

/** Things Present mode can pack into the flat, just for fun. Sizes in mm. */
export type CrowdKind = 'horse' | 'human' | 'cash'

export interface CrowdDef {
  kind: CrowdKind
  name: string
  /** Floor cell one of them takes (w along x, d along y) and how tall it stacks. */
  cell: { w: number; d: number }
  h: number
}

export const CROWD: CrowdDef[] = [
  { kind: 'horse', name: 'Horses', cell: { w: 2500, d: 800 }, h: 1700 },
  { kind: 'human', name: 'People', cell: { w: 500, d: 500 }, h: 1750 },
  // A bundle of 100 S$50 notes.
  { kind: 'cash', name: 'Cash', cell: { w: 170, d: 85 }, h: 12 },
]
export const CASH_PER_BUNDLE = 5000
export const ICON: Record<CrowdKind, string> = { horse: '🐎', human: '🧍', cash: '💵' }

export type CrowdCounts = Record<CrowdKind, number>

export interface Spot {
  x: number
  y: number
  /** Height of the bottom above the floor (stacked once the floor is full). */
  z: number
  yaw: number
}

export interface CrowdLayout {
  spots: Record<CrowdKind, Spot[]>
  /** How many more of each still fit on free floor, after what is already placed. */
  room: CrowdCounts
}

const RES = 50 // occupancy grid resolution, mm

/** Small seeded RNG so a layout stays put while you change other counts. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

/**
 * Packs each kind onto free floor in random cells: inside rooms, clear of floor
 * furniture and of kinds placed before it. Once the floor is full the rest pile on top.
 */
export function layoutCrowd(rooms: Room[], items: PlacedItem[], counts: CrowdCounts, seed: number): CrowdLayout {
  const spots: Record<CrowdKind, Spot[]> = { horse: [], human: [], cash: [] }
  const room: CrowdCounts = { horse: 0, human: 0, cash: 0 }
  const pts = rooms.flatMap((r) => r.polygon)
  if (!pts.length) return { spots, room }
  const x0 = Math.min(...pts.map((p) => p.x)), y0 = Math.min(...pts.map((p) => p.y))
  const nx = Math.ceil((Math.max(...pts.map((p) => p.x)) - x0) / RES) + 1
  const ny = Math.ceil((Math.max(...pts.map((p) => p.y)) - y0) / RES) + 1
  // 1 = blocked (outside rooms, furniture, or already taken).
  const occ = new Uint8Array(nx * ny)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const p = { x: x0 + (i + 0.5) * RES, y: y0 + (j + 0.5) * RES }
      if (!rooms.some((r) => pointInPolygon(p, r.polygon))) occ[j * nx + i] = 1
    }
  const mark = (ax: number, ay: number, bx: number, by: number) => {
    const i0 = Math.max(0, Math.floor((ax - x0) / RES)), i1 = Math.min(nx - 1, Math.floor((bx - x0) / RES))
    const j0 = Math.max(0, Math.floor((ay - y0) / RES)), j1 = Math.min(ny - 1, Math.floor((by - y0) / RES))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) occ[j * nx + i] = 1
  }
  const free = (ax: number, ay: number, bx: number, by: number) => {
    const i0 = Math.floor((ax - x0) / RES), i1 = Math.ceil((bx - x0) / RES) - 1
    const j0 = Math.floor((ay - y0) / RES), j1 = Math.ceil((by - y0) / RES) - 1
    if (i0 < 0 || j0 < 0 || i1 >= nx || j1 >= ny) return false
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (occ[j * nx + i]) return false
    return true
  }
  // Floor furniture blocks its bounding box; wall-hung things don't.
  for (const it of items) {
    if (it.elevation > 300) continue
    const c = Math.abs(Math.cos(it.rotation)), s = Math.abs(Math.sin(it.rotation))
    const hw = (it.size.w * c + it.size.d * s) / 2, hd = (it.size.w * s + it.size.d * c) / 2
    mark(it.position.x - hw, it.position.y - hd, it.position.x + hw, it.position.y + hd)
  }

  CROWD.forEach((def, k) => {
    const rand = rng(seed * 31 + k + 1)
    const { w, d } = def.cell
    const cells: { x: number; y: number }[] = []
    for (let y = y0; y + d <= y0 + ny * RES; y += d)
      for (let x = x0; x + w <= x0 + nx * RES; x += w) if (free(x, y, x + w, y + d)) cells.push({ x, y })
    // Shuffle so a partial fill is scattered around the flat.
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[cells[i], cells[j]] = [cells[j], cells[i]]
    }
    const n = counts[def.kind]
    const used = Math.min(n, cells.length)
    for (let i = 0; i < used; i++) mark(cells[i].x, cells[i].y, cells[i].x + w - 1, cells[i].y + d - 1)
    room[def.kind] = cells.length - used
    if (!cells.length) return
    const jitter = def.kind === 'cash' ? 0.15 : 0.6
    for (let i = 0; i < n; i++) {
      const c = cells[i % cells.length]
      const layer = Math.floor(i / cells.length)
      const yaw =
        def.kind === 'human' ? rand() * Math.PI * 2 : (rand() < 0.5 ? 0 : Math.PI) + (rand() - 0.5) * (def.kind === 'cash' ? 0.3 : 0.15)
      spots[def.kind].push({
        x: c.x + w / 2 + (rand() - 0.5) * (def.kind === 'human' ? 60 : 20) * jitter,
        y: c.y + d / 2 + (rand() - 0.5) * (def.kind === 'human' ? 60 : 20) * jitter,
        z: layer * def.h,
        yaw,
      })
    }
  })
  return { spots, room }
}
