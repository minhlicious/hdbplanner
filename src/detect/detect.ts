import { orthogonalize, signedArea, simplifyLoop, traceContours, type Pt } from './contour'
import * as M from './mask'

export interface DetectOptions {
  /** Minimum wall thickness in image px; thinner ink (text, furniture, door arcs) is ignored. */
  minWallPx: number
  /** Ignore loops enclosing less than this many px². */
  minAreaPx?: number
}

export function wallMask(gray: Uint8Array, w: number, h: number, minWallPx: number): M.Mask {
  const ink = M.threshold(gray, w, h)
  const r = Math.max(0, Math.floor((minWallPx - 1) / 2))
  return M.open(ink, r)
}

const cleanLoop = (loop: Pt[]) => orthogonalize(simplifyLoop(loop, 1.5))

/** Wall faces as closed polygons (image px). Each wall's outline is one loop. */
export function detectWallLoops(walls: M.Mask, opts: DetectOptions): Pt[][] {
  const minArea = opts.minAreaPx ?? opts.minWallPx * opts.minWallPx * 4
  return traceContours(walls)
    .filter((l) => Math.abs(signedArea(l)) >= minArea)
    .map(cleanLoop)
    .filter((l) => l.length >= 3)
}

export type RoomResult = { polygon: Pt[]; leaked: boolean } | { error: string }

/**
 * Region-grow a room from a seed point. Door openings narrower than `doorPx` are
 * sealed by growing walls by doorPx/2 before the fill, then the fill is grown back.
 */
export function roomAt(walls: M.Mask, seed: Pt, doorPx: number): RoomResult {
  const r = Math.max(1, Math.round(doorPx / 2))
  const sx = Math.round(seed.x), sy = Math.round(seed.y)
  if (walls.data[sy * walls.w + sx]) return { error: 'You clicked on a wall. Click inside a room.' }
  const free = M.invert(M.dilate(walls, r))
  let region = M.flood(free, sx, sy)
  if (!M.count(region)) {
    // Seed too close to a wall for the sealed map; fall back to an unsealed fill.
    region = M.flood(M.invert(walls), sx, sy)
  } else {
    region = M.and(M.dilate(region, r), M.invert(walls))
    region = M.flood(region, sx, sy)
  }
  const leaked = M.touchesBorder(region)
  const loops = traceContours(region)
  if (!loops.length) return { error: 'No room found here.' }
  const outer = loops.reduce((a, b) => (Math.abs(signedArea(b)) > Math.abs(signedArea(a)) ? b : a))
  return { polygon: cleanLoop(outer), leaked }
}

/** Area (px²) enclosed by the flat's outer walls: everything not reachable from the image border. */
export function footprintAreaPx(walls: M.Mask): number {
  const { w, h } = walls
  // Pad by 1px so the outside is one connected region.
  const padded = M.createMask(w + 2, h + 2)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) padded.data[(y + 1) * (w + 2) + x + 1] = walls.data[y * w + x] ? 0 : 1
  for (let x = 0; x < w + 2; x++) padded.data[x] = padded.data[(h + 1) * (w + 2) + x] = 1
  for (let y = 0; y < h + 2; y++) padded.data[y * (w + 2)] = padded.data[y * (w + 2) + w + 1] = 1
  const outside = M.count(M.flood(padded, 0, 0))
  return (w + 2) * (h + 2) - outside
}
