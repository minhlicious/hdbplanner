import { Sky } from '@react-three/drei'
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Project, Vec2 } from '../model/types'
import type { Rect } from './wallMass'
import { SUN } from './finishes'

const MM = 1 / 1000
const STOREY_M = 2.8
const SLAB = 0.15

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}

/** Facade texture: rows of windows on a painted wall, one storey per row. */
function facadeTexture(wall: string) {
  const cv = document.createElement('canvas')
  cv.width = 128
  cv.height = 64
  const g = cv.getContext('2d')!
  g.fillStyle = wall
  g.fillRect(0, 0, 128, 64)
  g.fillStyle = '#5d6b78'
  g.fillRect(14, 18, 40, 28)
  g.fillRect(74, 18, 40, 28)
  g.fillStyle = '#00000018'
  g.fillRect(0, 56, 128, 8)
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function grassTexture() {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 256
  const g = cv.getContext('2d')!
  g.fillStyle = '#7f9c5c'
  g.fillRect(0, 0, 256, 256)
  const r = rng(3)
  for (let i = 0; i < 3000; i++) {
    g.fillStyle = r() > 0.5 ? '#8aa866' : '#728f50'
    g.fillRect(r() * 256, r() * 256, 2, 2)
  }
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(400, 400)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const PAINTS = ['#efe6d6', '#e6ded3', '#dfe7ea', '#f0e2d2', '#e3e8dc', '#eadfe3']

/** A box block whose facade texture repeats once per storey and per ~7 m bay. */
function Block({ x, z, w, d, h, y0, paint }: { x: number; z: number; w: number; d: number; h: number; y0: number; paint: string }) {
  const mats = useMemo(() => {
    const side = (len: number) => {
      const t = facadeTexture(paint)
      t.repeat.set(Math.max(1, Math.round(len / 7)), Math.max(1, Math.round(h / STOREY_M)))
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })
    }
    const roof = new THREE.MeshStandardMaterial({ color: '#b5aea4', roughness: 1 })
    return [side(d), side(d), roof, roof, side(w), side(w)]
  }, [w, d, h, paint])
  return (
    <mesh position={[x, y0 + h / 2, z]} material={mats}>
      <boxGeometry args={[w, h, d]} />
    </mesh>
  )
}

/** Sky, grass far below at the flat's storey, neighbouring blocks, and the block the flat sits in. */
export function Backdrop({ project, rects }: { project: Project; rects: Rect[] }) {
  const storey = Math.max(1, project.finishes.storey)
  const ground = -(storey - 1) * STOREY_M - SLAB
  const ext = useMemo(() => extent(project, rects), [project, rects])
  const cx = ((ext.x0 + ext.x1) / 2) * MM, cz = ((ext.y0 + ext.y1) / 2) * MM
  const grass = useMemo(() => grassTexture(), [])
  const blocks = useMemo(() => {
    const r = rng(11)
    return Array.from({ length: 22 }, (_, i) => {
      const ang = (i / 22) * Math.PI * 2 + r() * 0.2
      const rad = 70 + r() * 190
      const levels = 12 + Math.floor(r() * 24)
      return {
        x: cx + Math.cos(ang) * rad,
        z: cz + Math.sin(ang) * rad,
        w: 20 + r() * 40,
        d: 11 + r() * 5,
        h: levels * STOREY_M,
        rot: Math.round(r() * 3) * (Math.PI / 2) + (r() - 0.5) * 0.3,
        paint: PAINTS[i % PAINTS.length],
      }
    })
  }, [cx, cz])
  const own = { w: (ext.x1 - ext.x0) * MM + 2, d: (ext.y1 - ext.y0) * MM + 2 }
  return (
    <>
      <Sky distance={1500} sunPosition={SUN} turbidity={6} rayleigh={1.2} mieCoefficient={0.004} mieDirectionalG={0.85} />
      <fog attach="fog" args={['#dfe8ef', 250, 1400]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, ground, cz]} receiveShadow>
        <planeGeometry args={[4000, 4000]} />
        <meshStandardMaterial map={grass} roughness={1} />
      </mesh>
      {blocks.map((b, i) => (
        <group key={i} rotation={[0, b.rot, 0]} position={[b.x, 0, b.z]}>
          <Block x={0} z={0} w={b.w} d={b.d} h={b.h} y0={ground} paint={b.paint} />
        </group>
      ))}
      {storey > 1 && (
        <Block x={cx} z={cz} w={own.w} d={own.d} h={-ground - SLAB} y0={ground} paint="#e9e1d2" />
      )}
      <Slab project={project} rects={rects} />
    </>
  )
}

/** Plan extent in mm. */
function extent(p: Project, rects: Rect[]) {
  const pts: Vec2[] = [
    ...p.lines.flatMap((l) => [l.a, l.b]),
    ...p.rooms.flatMap((r) => r.polygon),
    ...rects.flatMap((r) => [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y1 }]),
  ]
  if (!pts.length) return { x0: -4000, x1: 4000, y0: -4000, y1: 4000 }
  const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y)
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}

/** Concrete floor slab under the rooms and walls, so the flat doesn't float as a paper cut-out. */
function Slab({ project, rects }: { project: Project; rects: Rect[] }) {
  const geom = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    for (const r of project.rooms) {
      if (r.polygon.length < 3) continue
      const shape = new THREE.Shape(r.polygon.map((p) => new THREE.Vector2(p.x * MM, -p.y * MM)))
      const g = new THREE.ExtrudeGeometry(shape, { depth: SLAB, bevelEnabled: false })
      g.rotateX(-Math.PI / 2) // extrude along +y, from 0 to SLAB
      g.translate(0, -SLAB - 0.001, 0)
      parts.push(g.toNonIndexed())
    }
    for (const r of rects) {
      const g = new THREE.BoxGeometry((r.x1 - r.x0) * MM, SLAB, (r.y1 - r.y0) * MM)
      g.translate(((r.x0 + r.x1) / 2) * MM, -SLAB / 2 - 0.001, ((r.y0 + r.y1) / 2) * MM)
      parts.push(g.toNonIndexed())
    }
    for (const g of parts) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    return parts.length ? mergeGeometries(parts) : null
  }, [project.rooms, rects])
  if (!geom) return null
  return (
    <mesh geometry={geom} receiveShadow>
      <meshStandardMaterial color="#9c9a96" roughness={1} />
    </mesh>
  )
}
