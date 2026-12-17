import type { Mask } from './mask'

export type Pt = { x: number; y: number }

/**
 * Traces the boundaries between foreground and background pixels as closed loops
 * along pixel edges (vertices on the integer grid). Foreground is kept on the left.
 */
export function traceContours(m: Mask): Pt[][] {
  const { w, h, data } = m
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? data[y * w + x] : 0)
  const W = w + 1
  const key = (x: number, y: number) => y * W + x
  // Directed edges keyed by start vertex. Max 2 per vertex (saddle).
  const edges = new Map<number, number[]>()
  const addEdge = (x0: number, y0: number, x1: number, y1: number) => {
    const k = key(x0, y0)
    const list = edges.get(k)
    const e = key(x1, y1)
    if (list) list.push(e)
    else edges.set(k, [e])
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!data[y * w + x]) continue
      // Edges oriented clockwise around each foreground pixel in screen coords (y down).
      if (!at(x, y - 1)) addEdge(x, y, x + 1, y) // top: left→right
      if (!at(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1) // right: down
      if (!at(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1) // bottom: right→left
      if (!at(x - 1, y)) addEdge(x, y + 1, x, y) // left: up
    }
  }
  const loops: Pt[][] = []
  for (const [startKey] of edges) {
    while (edges.get(startKey)?.length) {
      const loop: Pt[] = []
      let cur = startKey
      let prevDir: Pt | null = null
      for (let guard = 0; guard < 1e7; guard++) {
        const outs = edges.get(cur)
        if (!outs || !outs.length) break
        const cx = cur % W, cy = Math.floor(cur / W)
        // At saddles prefer turning right (keeps diagonal pixels separate).
        let pick = 0
        if (outs.length > 1 && prevDir) {
          const right = { x: -prevDir.y, y: prevDir.x }
          const idx = outs.findIndex((o) => (o % W) - cx === right.x && Math.floor(o / W) - cy === right.y)
          if (idx >= 0) pick = idx
        }
        const next = outs.splice(pick, 1)[0]
        if (!outs.length) edges.delete(cur)
        loop.push({ x: cx, y: cy })
        prevDir = { x: (next % W) - cx, y: Math.floor(next / W) - cy }
        cur = next
        if (cur === startKey) break
      }
      if (loop.length >= 4) loops.push(loop)
    }
  }
  return loops
}

/** Signed shoelace area (positive = clockwise in y-down screen coords). */
export function signedArea(poly: Pt[]) {
  let s = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length]
    s += a.x * b.y - b.x * a.y
  }
  return s / 2
}

function perpDist(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x, dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  if (len === 0) return Math.hypot(p.x - a.x, p.y - a.y)
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len
}

function rdp(pts: Pt[], eps: number): Pt[] {
  if (pts.length < 3) return pts
  let maxD = 0, idx = 0
  for (let i = 1; i < pts.length - 1; i++) {
    const d = perpDist(pts[i], pts[0], pts[pts.length - 1])
    if (d > maxD) { maxD = d; idx = i }
  }
  if (maxD <= eps) return [pts[0], pts[pts.length - 1]]
  return [...rdp(pts.slice(0, idx + 1), eps).slice(0, -1), ...rdp(pts.slice(idx), eps)]
}

/** Douglas–Peucker on a closed loop. */
export function simplifyLoop(loop: Pt[], eps: number): Pt[] {
  if (loop.length < 4) return loop
  // Split at the point farthest from loop[0] so both halves are open polylines.
  let far = 0, farD = -1
  for (let i = 0; i < loop.length; i++) {
    const d = Math.hypot(loop[i].x - loop[0].x, loop[i].y - loop[0].y)
    if (d > farD) { farD = d; far = i }
  }
  const a = rdp(loop.slice(0, far + 1), eps)
  const b = rdp([...loop.slice(far), loop[0]], eps)
  return [...a.slice(0, -1), ...b.slice(0, -1)]
}

/**
 * Makes near-horizontal/vertical edges exactly axis-aligned and recomputes corners
 * as intersections of neighbouring edges.
 */
export function orthogonalize(poly: Pt[], toleranceDeg = 8): Pt[] {
  const n = poly.length
  if (n < 3) return poly
  const tol = Math.tan((toleranceDeg * Math.PI) / 180)
  type L = { p: Pt; d: Pt } // point + direction
  const lines: L[] = []
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n]
    const dx = b.x - a.x, dy = b.y - a.y
    if (Math.abs(dy) <= Math.abs(dx) * tol) lines.push({ p: { x: a.x, y: (a.y + b.y) / 2 }, d: { x: 1, y: 0 } })
    else if (Math.abs(dx) <= Math.abs(dy) * tol) lines.push({ p: { x: (a.x + b.x) / 2, y: a.y }, d: { x: 0, y: 1 } })
    else lines.push({ p: a, d: { x: dx, y: dy } })
  }
  const out: Pt[] = []
  for (let i = 0; i < n; i++) {
    const l1 = lines[(i - 1 + n) % n], l2 = lines[i]
    const cross = l1.d.x * l2.d.y - l1.d.y * l2.d.x
    if (Math.abs(cross) < 1e-9) {
      out.push(poly[i])
      continue
    }
    const t = ((l2.p.x - l1.p.x) * l2.d.y - (l2.p.y - l1.p.y) * l2.d.x) / cross
    out.push({ x: l1.p.x + l1.d.x * t, y: l1.p.y + l1.d.y * t })
  }
  // Drop collinear / duplicate vertices.
  return out.filter((p, i) => {
    const a = out[(i - 1 + out.length) % out.length], b = out[(i + 1) % out.length]
    return perpDist(p, a, b) > 0.5 && Math.hypot(p.x - a.x, p.y - a.y) > 0.5
  })
}
