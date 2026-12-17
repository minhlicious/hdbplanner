import { orthogonalize, signedArea, simplifyLoop, traceContours } from '../detect/contour'
import { createMask, flood, touchesBorder, type Mask } from '../detect/mask'
import { openingRect, type Opening } from './openings'
import type { Line, Vec2 } from './types'

const CELL = 20 // mm

/** Rasterises segments onto a grid covering them, returning the mask and the mm↔cell mapping. */
export function rasterize(segments: [Vec2, Vec2][], margin = 2 * CELL) {
  const pts = segments.flat()
  const minX = Math.min(...pts.map((p) => p.x)) - margin
  const minY = Math.min(...pts.map((p) => p.y)) - margin
  const w = Math.ceil((Math.max(...pts.map((p) => p.x)) + margin - minX) / CELL)
  const h = Math.ceil((Math.max(...pts.map((p) => p.y)) + margin - minY) / CELL)
  const mask: Mask = createMask(w, h)
  const toCell = (p: Vec2) => ({ x: (p.x - minX) / CELL, y: (p.y - minY) / CELL })
  const toMm = (p: Vec2) => ({ x: minX + p.x * CELL, y: minY + p.y * CELL })
  for (const [pa, pb] of segments) {
    const a = toCell(pa), b = toCell(pb)
    const steps = Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 2) + 1
    for (let i = 0; i <= steps; i++) {
      const x = Math.floor(a.x + ((b.x - a.x) * i) / steps)
      const y = Math.floor(a.y + ((b.y - a.y) * i) / steps)
      if (x >= 0 && y >= 0 && x < w && y < h) mask.data[y * w + x] = 1
    }
  }
  return { mask, toCell, toMm, w, h }
}

/**
 * Outline of the area enclosed by traced lines around `seed`. Door openings count as closed,
 * so rooms stop at their doorways.
 */
export function roomFromLines(lines: Line[], openings: Opening[], seed: Vec2): { polygon: Vec2[] } | { error: string } {
  if (!lines.length) return { error: 'Trace some wall lines first.' }
  const segs: [Vec2, Vec2][] = lines.map((l) => [l.a, l.b])
  for (const o of openings) {
    if (o.kind !== 'door') continue
    const r = openingRect(o)
    segs.push([r[0], r[1]], [r[3], r[2]])
  }
  const { mask, toCell, toMm, w } = rasterize(segs)
  const free = createMask(mask.w, mask.h)
  for (let i = 0; i < free.data.length; i++) free.data[i] = mask.data[i] ? 0 : 1
  const c = toCell(seed)
  const x = Math.floor(c.x), y = Math.floor(c.y)
  if (x < 0 || y < 0 || x >= mask.w || y >= mask.h) return { error: 'Click inside an area enclosed by lines.' }
  if (mask.data[y * w + x]) return { error: 'You clicked on a line. Click inside the room.' }
  const region = flood(free, x, y)
  if (touchesBorder(region)) return { error: 'This area is not closed by lines. Check for gaps in the walls.' }
  const loops = traceContours(region)
  if (!loops.length) return { error: 'No enclosed area found here.' }
  const outer = loops.reduce((a, b) => (Math.abs(signedArea(b)) > Math.abs(signedArea(a)) ? b : a))
  const poly = orthogonalize(simplifyLoop(outer, 1)).map(toMm)
  return { polygon: poly }
}
