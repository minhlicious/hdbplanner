import * as THREE from 'three'
import { pointInPolygon } from '../model/geometry'
import type { Finishes, FloorFinish, FloorPattern, Room, RoomType } from '../model/types'
import type { Rect } from './wallMass'

const MM = 1 / 1000

/** Sun direction, shared by the sky and the directional light. */
export const SUN: [number, number, number] = [3, 10, 5]

export const WALL_PRESETS: { name: string; color: string }[] = [
  { name: 'White', color: '#f4f2ee' },
  { name: 'Warm white', color: '#ece8e1' },
  { name: 'Light grey', color: '#d9d9d6' },
  { name: 'Greige', color: '#cfc6b8' },
  { name: 'Sage', color: '#b9c4ae' },
  { name: 'Pale blue', color: '#c7d6e0' },
  { name: 'Blush', color: '#e8cfc6' },
  { name: 'Charcoal', color: '#4a4c4f' },
]

export const FLOOR_PRESETS: { name: string; floor: FloorFinish }[] = [
  { name: 'Light oak', floor: { pattern: 'planks', color: '#c8a27a' } },
  { name: 'Walnut', floor: { pattern: 'planks', color: '#7a5236' } },
  { name: 'Grey vinyl', floor: { pattern: 'planks', color: '#a39e96' } },
  { name: 'Grey tile', floor: { pattern: 'tiles', color: '#b9bbbd' } },
  { name: 'White tile', floor: { pattern: 'tiles', color: '#eeeeea' } },
  { name: 'Marble', floor: { pattern: 'marble', color: '#efede8' } },
  { name: 'Concrete', floor: { pattern: 'plain', color: '#a7a7a3' } },
]

export const PATTERNS: { pattern: FloorPattern; label: string }[] = [
  { pattern: 'planks', label: 'Wood planks' },
  { pattern: 'tiles', label: 'Tiles' },
  { pattern: 'marble', label: 'Marble' },
  { pattern: 'plain', label: 'Plain' },
]

/** Rooms that default to tiles rather than the flat's main floor. */
export const WET_ROOMS: RoomType[] = ['Bathroom/WC', 'Service Yard', 'Balcony/Corridor']
const WET_FLOOR: FloorFinish = { pattern: 'tiles', color: '#b9bbbd' }

export const roomFloor = (r: Room, f: Finishes): FloorFinish => r.floor ?? (WET_ROOMS.includes(r.type) ? WET_FLOOR : f.floor)
export const roomWall = (r: Room, f: Finishes): string => r.wallColor ?? f.wallColor

/* ---------------- procedural floor textures ---------------- */

/** Real-world size (m) of one texture repeat. */
export const TILE_M = 1.2
const PX = 512

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}

function shade(base: THREE.Color, k: number) {
  const c = base.clone()
  c.offsetHSL(0, 0, k)
  return '#' + c.getHexString()
}

const cache = new Map<string, THREE.Texture>()

/** Canvas texture for a floor finish (null for plain). Cached per pattern + colour. */
export function floorTexture(f: FloorFinish): THREE.Texture | null {
  if (f.pattern === 'plain' || typeof document === 'undefined') return null
  const key = f.pattern + f.color
  const hit = cache.get(key)
  if (hit) return hit
  const cv = document.createElement('canvas')
  cv.width = cv.height = PX
  const g = cv.getContext('2d')!
  const base = new THREE.Color(f.color)
  const rand = rng(7)
  g.fillStyle = f.color
  g.fillRect(0, 0, PX, PX)
  const px = PX / TILE_M // pixels per metre

  if (f.pattern === 'planks') {
    const rowH = 0.15 * px, plankL = 1.2 * px
    for (let row = 0; row < PX / rowH; row++) {
      const off = (row % 3) * (plankL / 3)
      for (let x = -off; x < PX; x += plankL) {
        g.fillStyle = shade(base, (rand() - 0.5) * 0.08)
        g.fillRect(x, row * rowH, plankL, rowH)
        // grain
        g.strokeStyle = shade(base, -0.06)
        g.globalAlpha = 0.25
        for (let k = 0; k < 5; k++) {
          const y = row * rowH + rand() * rowH
          g.beginPath()
          g.moveTo(x, y)
          g.bezierCurveTo(x + plankL / 3, y + (rand() - 0.5) * 6, x + (2 * plankL) / 3, y + (rand() - 0.5) * 6, x + plankL, y)
          g.stroke()
        }
        g.globalAlpha = 1
        g.fillStyle = shade(base, -0.18)
        g.fillRect(x, row * rowH, 2, rowH)
      }
      g.fillStyle = shade(base, -0.18)
      g.fillRect(0, row * rowH, PX, 2)
    }
  } else if (f.pattern === 'tiles') {
    const t = 0.6 * px
    for (let y = 0; y < PX; y += t)
      for (let x = 0; x < PX; x += t) {
        g.fillStyle = shade(base, (rand() - 0.5) * 0.04)
        g.fillRect(x, y, t, t)
      }
    g.fillStyle = shade(base, base.getHSL({ h: 0, s: 0, l: 0 }).l > 0.6 ? -0.12 : 0.12)
    for (let k = 0; k < PX; k += t) {
      g.fillRect(k, 0, 3, PX)
      g.fillRect(0, k, PX, 3)
    }
  } else {
    // marble: soft veins over large slabs
    g.lineCap = 'round'
    for (let k = 0; k < 14; k++) {
      g.strokeStyle = shade(base, -0.15 - rand() * 0.15)
      g.globalAlpha = 0.15 + rand() * 0.3
      g.lineWidth = 0.5 + rand() * 2
      let x = rand() * PX, y = rand() * PX
      g.beginPath()
      g.moveTo(x, y)
      for (let s = 0; s < 8; s++) {
        x += (rand() - 0.3) * 90
        y += (rand() - 0.5) * 90
        g.lineTo(x, y)
      }
      g.stroke()
    }
    g.globalAlpha = 1
    g.fillStyle = shade(base, -0.08)
    const t = 0.6 * px
    for (let k = 0; k < PX; k += t) {
      g.fillRect(k, 0, 1, PX)
      g.fillRect(0, k, PX, 1)
    }
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1 / TILE_M, 1 / TILE_M)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  cache.set(key, tex)
  return tex
}

/* ---------------- painted wall mass ---------------- */

const STRIP = 100 // mm: wall faces are split into strips this wide so each can take its room's colour

/** Colour for a wall face at p whose outward normal is n: the colour of the room it faces. */
export function faceColor(p: { x: number; y: number }, n: { x: number; y: number }, rooms: Room[], f: Finishes): string {
  for (const d of [40, 120, 250]) {
    const q = { x: p.x + n.x * d, y: p.y + n.y * d }
    const r = rooms.find((room) => pointInPolygon(q, room.polygon))
    if (r) return roomWall(r, f)
  }
  return f.wallColor
}

/**
 * Wall mass as one mesh, unit height (scale y to the wall height), with per-vertex colours:
 * each side face is cut into strips coloured by the room it faces.
 */
export function paintedWallGeometry(rects: Rect[], rooms: Room[], f: Finishes): THREE.BufferGeometry | null {
  if (!rects.length) return null
  const pos: number[] = [], nor: number[] = [], col: number[] = []
  const c = new THREE.Color()
  const quad = (p: number[][], n: number[], color: string) => {
    c.set(color).convertSRGBToLinear()
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(...p[i])
      nor.push(...n)
      col.push(c.r, c.g, c.b)
    }
  }
  const top = f.wallColor
  for (const r of rects) {
    const [x0, x1, z0, z1] = [r.x0 * MM, r.x1 * MM, r.y0 * MM, r.y1 * MM]
    quad([[x0, 1, z0], [x0, 1, z1], [x1, 1, z1], [x1, 1, z0]], [0, 1, 0], top)
    // Four sides: start corner, direction along the face, outward normal (plan mm).
    const sides = [
      { a: { x: r.x0, y: r.y1 }, b: { x: r.x1, y: r.y1 }, n: { x: 0, y: 1 } },
      { a: { x: r.x1, y: r.y0 }, b: { x: r.x0, y: r.y0 }, n: { x: 0, y: -1 } },
      { a: { x: r.x1, y: r.y1 }, b: { x: r.x1, y: r.y0 }, n: { x: 1, y: 0 } },
      { a: { x: r.x0, y: r.y0 }, b: { x: r.x0, y: r.y1 }, n: { x: -1, y: 0 } },
    ]
    for (const s of sides) {
      const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y)
      const k = Math.max(1, Math.round(len / STRIP))
      for (let i = 0; i < k; i++) {
        const p0 = { x: s.a.x + ((s.b.x - s.a.x) * i) / k, y: s.a.y + ((s.b.y - s.a.y) * i) / k }
        const p1 = { x: s.a.x + ((s.b.x - s.a.x) * (i + 1)) / k, y: s.a.y + ((s.b.y - s.a.y) * (i + 1)) / k }
        const color = faceColor({ x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 }, s.n, rooms, f)
        quad(
          [[p0.x * MM, 0, p0.y * MM], [p1.x * MM, 0, p1.y * MM], [p1.x * MM, 1, p1.y * MM], [p0.x * MM, 1, p0.y * MM]],
          [s.n.x, 0, s.n.y],
          color,
        )
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return g
}
