import * as THREE from 'three'
import type { Mat, MaterialKind } from './kit'

/** Repeating smooth noise in 0..1; px and py are how many cells fit across the texture. */
function noise(seed: number, px: number, py: number) {
  const v = Array.from({ length: px * py }, () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32))
  const s = (t: number) => t * t * (3 - 2 * t)
  return (u: number, w: number) => {
    const x = u * px, y = w * py
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = s(x - x0), fy = s(y - y0)
    const at = (i: number, j: number) => v[(((j % py) + py) % py) * px + (((i % px) + px) % px)]
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy
  }
}

/** Grey texture from a brightness function, covering `metres` of surface. */
function greyTexture(w: number, h: number, metres: [number, number], value: (u: number, v: number) => number, srgb: boolean) {
  if (typeof document === 'undefined') return null
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const g = cv.getContext('2d')
  if (!g) return null
  const img = g.createImageData(w, h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4
      img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.max(0, Math.min(1, value(x / w, y / h))) * 255
      img.data[k + 3] = 255
    }
  g.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(1 / metres[0], 1 / metres[1])
  t.anisotropy = 8
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  return t
}

const once = <T,>(make: () => T) => {
  let v: { value: T } | undefined
  return () => (v ??= { value: make() }).value
}

/** Light grey textures, so one drawing works for every colour the material is tinted with. */
const woodMap = once(() => {
  const warp = noise(5, 3, 4), rings = noise(9, 2, 26), fine = noise(21, 6, 128), pores = noise(33, 40, 256)
  return greyTexture(512, 512, [1.4, 0.7], (u, v) => {
    const w = v + (warp(u, v) - 0.5) * 0.09
    return 1 - rings(u, w) * 0.11 - fine(u, w) * 0.08 - (pores(u, v) > 0.8 ? 0.05 : 0)
  }, true)
})
const weave = once(() => {
  const n = noise(4, 32, 32)
  return greyTexture(256, 256, [0.12, 0.12], (u, v) => {
    const a = Math.sin(u * 32 * Math.PI) * Math.sin(v * 32 * Math.PI)
    return 0.55 + a * 0.3 + (n(u, v) - 0.5) * 0.3
  }, false)
})
const fabricMap = once(() => {
  const a = noise(8, 12, 12), b = noise(14, 90, 90)
  return greyTexture(256, 256, [0.5, 0.5], (u, v) => 1 - a(u, v) * 0.015 - b(u, v) * 0.08, true)
})
const stoneMap = once(() => {
  const a = noise(2, 4, 4), b = noise(6, 9, 9), c = noise(12, 20, 20)
  return greyTexture(512, 512, [1.6, 1.6], (u, v) => {
    const t = a(u, v) * 0.55 + b(u, v) * 0.3 + c(u, v) * 0.15
    return 1 - 0.12 * Math.max(0, 1 - Math.abs(t - 0.5) * 22) - b(u, v) * 0.04
  }, true)
})

const make: Record<MaterialKind, (color: string) => THREE.MeshStandardMaterial> = {
  wood: (color) => new THREE.MeshStandardMaterial({ color, map: woodMap(), roughness: 0.55 }),
  fabric: (color) => new THREE.MeshStandardMaterial({ color, map: fabricMap(), bumpMap: weave(), bumpScale: 0.6, roughness: 1 }),
  paint: (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.5 }),
  metal: (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.85 }),
  gloss: (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.18 }),
  glass: (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.06, metalness: 0.25 }),
  stone: (color) => new THREE.MeshStandardMaterial({ color, map: stoneMap(), roughness: 0.25 }),
  satin: (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.34, metalness: 0.3 }),
  clear: (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false }),
  mirror: (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.03, metalness: 0.9, emissive: '#9fb2ba', emissiveIntensity: 0.75 }),
  shade: (color) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 1, side: THREE.DoubleSide }),
  leaf: (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, side: THREE.DoubleSide }),
  glow: (color) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.2 }),
}

/** Map that forgets (and frees) its oldest entries, e.g. after dragging through a colour picker. */
export class Recent<T> {
  private map = new Map<string, T>()
  private max: number
  private free: (v: T) => void
  constructor(max: number, free: (v: T) => void) {
    this.max = max
    this.free = free
  }
  get(key: string, create: () => T): T {
    const hit = this.map.get(key)
    const v = hit ?? create()
    this.map.delete(key)
    this.map.set(key, v)
    if (this.map.size > this.max) {
      const [old, stale] = this.map.entries().next().value!
      this.map.delete(old)
      this.free(stale)
    }
    return v
  }
}

const materials = new Recent<THREE.MeshStandardMaterial>(200, (m) => m.dispose())

/** Shared material for a kind and colour. */
export const material = (m: Mat) => materials.get(m.kind + m.color, () => make[m.kind](m.color))
