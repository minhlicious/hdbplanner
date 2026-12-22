import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Small modelling kit for furniture. Shapes are described in millimetres in the item's
 * own space (x across the width, y up from its bottom, z toward the front, centred), then
 * merged into one mesh per material so a detailed piece still costs only a few draw calls.
 */
const MM = 1 / 1000

export type MaterialKind = 'wood' | 'fabric' | 'paint' | 'metal' | 'gloss' | 'glass' | 'stone' | 'glow' | 'satin' | 'clear' | 'mirror' | 'shade' | 'leaf'
export interface Mat {
  kind: MaterialKind
  color: string
}
type V3 = [number, number, number]
type Axis = 'x' | 'y' | 'z'

export interface ModelPart {
  mat: Mat
  geometry: THREE.BufferGeometry
}

export const wood = (color: string): Mat => ({ kind: 'wood', color })
export const fabric = (color: string): Mat => ({ kind: 'fabric', color })
export const paint = (color: string): Mat => ({ kind: 'paint', color })
export const metal = (color: string): Mat => ({ kind: 'metal', color })
export const gloss = (color: string): Mat => ({ kind: 'gloss', color })
export const glass = (color: string): Mat => ({ kind: 'glass', color })
export const stone = (color: string): Mat => ({ kind: 'stone', color })
export const glow = (color: string): Mat => ({ kind: 'glow', color })

/** Brushed metal finish that keeps its own colour, as on a fridge door. */
export const satin = (color: string): Mat => ({ kind: 'satin', color })
/** See-through glass. */
export const clear = (color: string): Mat => ({ kind: 'clear', color })
export const mirror = (color: string): Mat => ({ kind: 'mirror', color })
/** Lampshade, gently lit from inside. */
export const shade = (color: string): Mat => ({ kind: 'shade', color })
export const leaf = (color: string): Mat => ({ kind: 'leaf', color })

/** The colour made lighter (k > 0) or darker (k < 0). */
export const tone = (color: string, k: number) => '#' + new THREE.Color(color).offsetHSL(0, 0, k).getHexString()

/** Flat texture coordinates in metres, with u running along the grain. */
function projectUv(g: THREE.BufferGeometry, grain: Axis, shift: number) {
  const p = g.getAttribute('position')
  const uv = new Float32Array(p.count * 2)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3()
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1)
    c.fromBufferAttribute(p, i + 2)
    n.copy(b).sub(a).cross(c.clone().sub(a))
    const [nx, ny, nz] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)]
    const face: Axis = nx > ny && nx > nz ? 'x' : ny > nz ? 'y' : 'z'
    const across = (['x', 'y', 'z'] as Axis[]).filter((k) => k !== face)
    const u = across.includes(grain) ? grain : across[0]
    const v = across.find((k) => k !== u)!
    ;[a, b, c].forEach((q, k) => {
      uv[(i + k) * 2] = q[u] * MM + shift
      uv[(i + k) * 2 + 1] = q[v] * MM + shift * 1.7
    })
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

export interface SoftOptions {
  /** Edge radius. */
  r?: number
  /** How far the top and front bulge out in the middle, inside the given size. */
  puff?: number
  /** Curves the piece so its left and right ends come forward by this much. */
  bend?: number
  /** Height of soft folds on the top. */
  wrinkle?: number
  /** Tilt about x, y and z in radians. */
  rot?: V3
}

export class Kit {
  private groups = new Map<string, { mat: Mat; geos: THREE.BufferGeometry[] }>()
  private count = 0

  /** Adds any geometry given in mm. */
  add(mat: Mat, geo: THREE.BufferGeometry, grain?: Axis) {
    const g = geo.index ? geo.toNonIndexed() : geo
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    if (!grain) {
      g.computeBoundingBox()
      const s = g.boundingBox!.getSize(new THREE.Vector3())
      grain = s.x >= s.y && s.x >= s.z ? 'x' : s.y >= s.z ? 'y' : 'z'
    }
    projectUv(g, grain, (this.count++ * 0.37) % 1)
    const key = mat.kind + mat.color
    const group = this.groups.get(key)
    if (group) group.geos.push(g)
    else this.groups.set(key, { mat, geos: [g] })
  }

  /** Box with slightly rounded edges, placed by its centre. */
  box(mat: Mat, w: number, h: number, d: number, x: number, y: number, z: number, r = 4, rot?: V3) {
    const [a, b, c] = [w, h, d].map((v) => Math.max(1, v))
    const g = new RoundedBoxGeometry(a, b, c, r > 12 ? 4 : 2, Math.min(r, Math.min(a, b, c) * 0.49))
    if (rot) g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2])
    this.add(mat, g.translate(x, y, z))
  }

  /** Cushion: rounded, optionally plump, curved or creased. */
  soft(mat: Mat, w: number, h: number, d: number, x: number, y: number, z: number, o: SoftOptions = {}) {
    const size = [w, h, d].map((v) => Math.max(2, v))
    const min = Math.min(...size)
    const r = Math.min(o.r ?? 40, min * 0.49)
    const puff = Math.min(o.puff ?? 0, min * 0.4)
    const corner = 3, mid = o.wrinkle ? 14 : 4, n = corner * 2 + mid
    // Grid lines bunched up in the corners, so the rounding is smooth without a dense mesh.
    const stops = size.map((s) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const e = Math.min(i, n - i)
        if (e < corner) return (i < e + 1 ? -1 : 1) * (s / 2 - (r * e) / corner)
        return r - s / 2 + ((i - corner) / mid) * (s - 2 * r)
      }),
    )
    const raw = new THREE.BoxGeometry(1, 1, 1, n, n, n)
    raw.deleteAttribute('uv')
    raw.deleteAttribute('normal')
    const g = mergeVertices(raw, 1e-4)
    const p = g.getAttribute('position')
    const v = new THREE.Vector3(), core = new THREE.Vector3()
    const half = new THREE.Vector3(size[0] / 2, size[1] / 2, size[2] / 2)
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const at = (k: number, t: number) => stops[k][Math.round((t + 0.5) * n)]
      v.set(at(0, v.x), at(1, v.y), at(2, v.z))
      core.set(
        THREE.MathUtils.clamp(v.x, r - half.x, half.x - r),
        THREE.MathUtils.clamp(v.y, r - half.y, half.y - r),
        THREE.MathUtils.clamp(v.z, r - half.z, half.z - r),
      )
      v.sub(core).setLength(r).add(core)
      const fx = 1 - (v.x / half.x) ** 2, fy = 1 - (v.y / half.y) ** 2, fz = 1 - (v.z / half.z) ** 2
      if (puff) {
        // Pull the edges in rather than pushing the middle out, so the size stays exact.
        v.y -= Math.sign(v.y) * puff * (1 - Math.sqrt(Math.max(0, fx * fz))) * Math.min(1, Math.abs(v.y) / (half.y * 0.5))
        v.z -= Math.sign(v.z) * puff * 0.5 * (1 - Math.sqrt(Math.max(0, fx * fy))) * Math.min(1, Math.abs(v.z) / (half.z * 0.5))
      }
      if (o.wrinkle && v.y > 0) {
        const s = Math.sin(v.x * 0.011 + v.z * 0.006) * Math.sin(v.z * 0.013 - v.x * 0.004) + 0.6 * Math.sin(v.x * 0.021 - v.z * 0.017)
        v.y += o.wrinkle * (s / 1.6 - 1) * (v.y / half.y)
      }
      if (o.bend) v.z += o.bend * (v.x / half.x) ** 2
      p.setXYZ(i, v.x, v.y, v.z)
    }
    g.computeVertexNormals()
    if (o.rot) g.rotateX(o.rot[0]).rotateY(o.rot[1]).rotateZ(o.rot[2])
    this.add(mat, g.translate(x, y, z))
  }

  /** Round bar between two points; the radius may taper from r1 to r2. */
  rod(mat: Mat, from: V3, to: V3, r1: number, r2 = r1) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to)
    const len = Math.max(1, a.distanceTo(b))
    const g = new THREE.CylinderGeometry(r2, r1, len, 16)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    g.applyQuaternion(q).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    // Leaning legs are cut flat at the floor.
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) p.setY(i, Math.max(0, p.getY(i)))
    this.add(mat, g, 'y')
  }

  /** Box that narrows toward the top, with its back face upright at `back`. Sizes are [width, depth]. */
  taper(mat: Mat, bottom: [number, number], top: [number, number], h: number, y: number, back: number) {
    const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed()
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const [w, d] = p.getY(i) > 0 ? top : bottom
      p.setXYZ(i, p.getX(i) * w, y + (p.getY(i) + 0.5) * h, back + (p.getZ(i) + 0.5) * d)
    }
    g.computeVertexNormals()
    this.add(mat, g)
  }

  /** Turned shape from [radius, height] points, stretched to an oval by sx and sz. */
  lathe(mat: Mat, profile: [number, number][], x = 0, y = 0, z = 0, sx = 1, sz = 1) {
    const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(Math.max(0, r), h)), 40)
    g.scale(sx, 1, sz)
    g.deleteAttribute('uv')
    this.add(mat, toCreasedNormals(g, 0.6).translate(x, y, z), 'x')
  }

  /** Disc or drum with softened rims, placed by its centre. */
  disc(mat: Mat, r: number, h: number, x: number, y: number, z: number, axis: 'y' | 'z' = 'y') {
    const e = Math.min(3, h / 3, r / 3)
    const g = new THREE.LatheGeometry(
      [[0, -h / 2], [r - e, -h / 2], [r, -h / 2 + e], [r, h / 2 - e], [r - e, h / 2], [0, h / 2]].map(([a, b]) => new THREE.Vector2(a, b)),
      40,
    )
    g.deleteAttribute('uv')
    const c = toCreasedNormals(g, 0.9)
    if (axis === 'z') c.rotateX(Math.PI / 2)
    this.add(mat, c.translate(x, y, z), 'x')
  }

  /** Ring facing +z, or lying flat. */
  ring(mat: Mat, r: number, tube: number, x: number, y: number, z: number, axis: 'y' | 'z' = 'z', arc = Math.PI * 2, turn = 0) {
    const g = new THREE.TorusGeometry(r, tube, 10, 36, arc).rotateZ(turn)
    if (axis === 'y') g.rotateX(Math.PI / 2)
    this.add(mat, g.translate(x, y, z), 'x')
  }

  /** Board cut to a plan outline (x, z), with its top at `top` and eased edges. */
  board(mat: Mat, outline: [number, number][], t: number, top: number, grain: Axis = 'x', ease = 3) {
    const e = Math.min(ease, t / 3)
    const s = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)))
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1, t - 2 * e), bevelEnabled: true, bevelSize: e, bevelThickness: e, bevelOffset: -e, bevelSegments: 2 })
    this.add(mat, toCreasedNormals(g.rotateX(-Math.PI / 2).translate(0, top - t + e, 0), 0.5), grain)
  }

  /** Leaf growing from `from`, pointing outward at angle `turn`, rising at `lift` and drooping along its length. */
  leaf(mat: Mat, from: V3, len: number, width: number, turn: number, lift: number, droop: number) {
    const g = new THREE.PlaneGeometry(1, 1, 4, 8)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) + 0.5, side = p.getX(i) * 2
      const half = (width / 2) * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.8) + 1
      const a = lift - droop * t
      const out = len * t * Math.cos(a), up = len * t * Math.sin(a) + Math.abs(side) * half * 0.3
      const x = out * Math.cos(turn) - side * half * Math.sin(turn), z = out * Math.sin(turn) + side * half * Math.cos(turn)
      p.setXYZ(i, from[0] + x, from[1] + up, from[2] + z)
    }
    g.computeVertexNormals()
    this.add(mat, g)
  }

  /** Merged geometry per material, scaled to metres. */
  build(): ModelPart[] {
    return [...this.groups.values()].map(({ mat, geos }) => {
      const geometry = mergeGeometries(geos)!.scale(MM, MM, MM)
      geos.forEach((g) => g.dispose())
      geometry.computeBoundingSphere()
      return { mat, geometry }
    })
  }
}

/** Rectangle outline with rounded corners, for `board`. */
export function roundRect(w: number, d: number, r: number): [number, number][] {
  const q = Math.max(0.5, Math.min(r, w / 2 - 1, d / 2 - 1))
  return [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sz], k) =>
    Array.from({ length: 7 }, (_, i): [number, number] => {
      const a = (k + i / 6) * (Math.PI / 2)
      return [sx * (w / 2 - q) + Math.cos(a) * q, sz * (d / 2 - q) + Math.sin(a) * q]
    }),
  )
}
