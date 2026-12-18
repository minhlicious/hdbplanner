import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type RAPIER_NS from '@dimforge/rapier3d-compat'
import type { CrowdKind, CrowdLayout } from '../model/crowd'
import type { PlacedItem, Room } from '../model/types'
import { pointInPolygon } from '../model/geometry'
import type { Rect } from './wallMass'

type Rapier = typeof RAPIER_NS
type World = InstanceType<Rapier['World']>
type Body = ReturnType<World['createRigidBody']>

const MM = 1 / 1000
/** Ragdolls still tumbling; older ones freeze where they lie to keep it smooth. */
const LIVE_MAX = 150
const TOTAL_MAX = 5000
const DROP_HEIGHT = 3.2 // metres above the floor
const HOLD_MS = 300
const RAIN_MS = 70

/* ---------------- ragdoll definitions (mm, model frame: x forward, y up, z sideways) ---------------- */

interface Box { size: [number, number, number]; at: [number, number, number]; tilt?: number; group: number; collide?: boolean }
interface Piece { origin: [number, number, number]; boxes: Box[] }
interface Doll { pieces: Piece[]; joints: { a: number; b: number; at: [number, number, number] }[]; palettes: string[][]; density: number }

const HUMAN: Doll = {
  // shirt, pants, skin, hair
  palettes: [
    ['#d94a4a', '#3c78d8', '#f2c14e', '#4caf50', '#ffffff', '#8e44ad', '#ff8c42', '#222222', '#20b2aa'],
    ['#2d3a55', '#1f1f1f', '#8b7d6b', '#4a5568', '#3b5b8c'],
    ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'],
    ['#1b1b1b', '#4b3621', '#a0522d', '#d4b483', '#888888'],
  ],
  density: 1000,
  pieces: [
    { origin: [0, 1150, 0], boxes: [{ size: [220, 560, 380], at: [0, 1150, 0], group: 0, collide: true }] },
    { origin: [0, 1450, 0], boxes: [{ size: [200, 240, 190], at: [0, 1580, 0], group: 2, collide: true }, { size: [215, 70, 205], at: [-10, 1730, 0], group: 3 }] },
    ...[1, -1].map((s): Piece => ({ origin: [0, 1400, s * 250], boxes: [{ size: [100, 560, 100], at: [0, 1140, s * 250], group: 0, collide: true }, { size: [90, 90, 90], at: [0, 820, s * 250], group: 2 }] })),
    ...[1, -1].map((s): Piece => ({ origin: [0, 865, s * 90], boxes: [{ size: [150, 860, 140], at: [0, 430, s * 92], group: 1, collide: true }] })),
  ],
  joints: [
    { a: 0, b: 1, at: [0, 1445, 0] },
    { a: 0, b: 2, at: [0, 1400, 250] },
    { a: 0, b: 3, at: [0, 1400, -250] },
    { a: 0, b: 4, at: [0, 865, 92] },
    { a: 0, b: 5, at: [0, 865, -92] },
  ],
}

const HORSE: Doll = {
  // coat, mane/tail/hooves
  palettes: [['#8b5a2b', '#6b4226', '#a0522d', '#3b2a1e', '#c9a27a', '#f2efe9', '#5c3a1e'], ['#1f1a17', '#2b211b', '#e8e0d0']],
  density: 500,
  pieces: [
    { origin: [0, 1170, 0], boxes: [{ size: [1500, 620, 560], at: [0, 1170, 0], group: 0, collide: true }, { size: [120, 700, 120], at: [-820, 1000, 0], tilt: 0.35, group: 1 }] },
    {
      origin: [720, 1350, 0],
      boxes: [
        { size: [320, 760, 260], at: [830, 1530, 0], tilt: -0.6, group: 0, collide: true },
        { size: [560, 260, 230], at: [1100, 1830, 0], tilt: -0.35, group: 0, collide: true },
        { size: [110, 700, 80], at: [700, 1640, 0], tilt: -0.6, group: 1 },
      ],
    },
    ...[1, -1].flatMap((sx) => [1, -1].map((sz): Piece => ({
      origin: [sx * 560, 860, sz * 170],
      boxes: [{ size: [140, 800, 140], at: [sx * 560, 470, sz * 170], group: 0, collide: true }, { size: [160, 90, 160], at: [sx * 560, 45, sz * 170], group: 1 }],
    }))),
  ],
  joints: [
    { a: 0, b: 1, at: [720, 1350, 0] },
    { a: 0, b: 2, at: [560, 860, 170] },
    { a: 0, b: 3, at: [560, 860, -170] },
    { a: 0, b: 4, at: [-560, 860, 170] },
    { a: 0, b: 5, at: [-560, 860, -170] },
  ],
}

const CASH: Doll = {
  palettes: [['#4f7fbf', '#5a8ccc', '#4673ad'], ['#f4e7c5']],
  density: 900,
  pieces: [{ origin: [0, 6, 0], boxes: [{ size: [156, 11, 66], at: [0, 6, 0], group: 0, collide: true }, { size: [30, 13, 70], at: [0, 6, 0], group: 1 }] }],
  joints: [],
}

const DOLLS: Record<CrowdKind, Doll> = { horse: HORSE, human: HUMAN, cash: CASH }

/** Each visible box of a doll: which piece carries it and its matrix relative to that piece. */
function visuals(d: Doll) {
  return d.pieces.flatMap((p, pi) =>
    p.boxes.map((b) => {
      const m = new THREE.Matrix4().makeRotationZ(b.tilt ?? 0)
      m.setPosition((b.at[0] - p.origin[0]) * MM, (b.at[1] - p.origin[1]) * MM, (b.at[2] - p.origin[2]) * MM)
      return { piece: pi, local: m, geom: new THREE.BoxGeometry(b.size[0] * MM, b.size[1] * MM, b.size[2] * MM), group: b.group }
    }),
  )
}

/* ---------------- physics ---------------- */

interface Ragdoll { kind: CrowdKind; bodies: Body[]; colors: number[]; frozen: boolean }

let rapierPromise: Promise<Rapier> | null = null
function loadRapier() {
  rapierPromise ??= import('@dimforge/rapier3d-compat').then(async (m) => {
    const R = (m.default ?? m) as Rapier
    await R.init()
    return R
  })
  return rapierPromise
}

const q = new THREE.Quaternion()
const e = new THREE.Euler()
const v = new THREE.Vector3()

function spawn(R: Rapier, world: World, kind: CrowdKind, at: THREE.Vector3): Ragdoll {
  const d = DOLLS[kind]
  const yaw = Math.random() * Math.PI * 2
  if (kind === 'cash') e.set(Math.random() * 6, yaw, Math.random() * 6)
  else e.set((Math.random() - 0.5) * 0.8, yaw, (Math.random() - 0.5) * 0.8)
  const rot = new THREE.Quaternion().setFromEuler(e)
  const base = at.clone().setY(DROP_HEIGHT + Math.random() * 0.6)
  const spin = () => (Math.random() - 0.5) * (kind === 'cash' ? 10 : 2)
  const bodies = d.pieces.map((p) => {
    v.set(p.origin[0] * MM, p.origin[1] * MM, p.origin[2] * MM).applyQuaternion(rot).add(base)
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(v.x, v.y, v.z)
        .setRotation({ x: rot.x, y: rot.y, z: rot.z, w: rot.w })
        .setAngvel({ x: spin(), y: spin(), z: spin() })
        .setLinearDamping(0.05)
        .setAngularDamping(kind === 'cash' ? 0.3 : 1.2)
        .setCcdEnabled(kind === 'cash'),
    )
    for (const b of p.boxes) {
      if (!b.collide) continue
      q.setFromEuler(e.set(0, 0, b.tilt ?? 0))
      world.createCollider(
        R.ColliderDesc.cuboid((b.size[0] / 2) * MM, (b.size[1] / 2) * MM, (b.size[2] / 2) * MM)
          .setTranslation((b.at[0] - p.origin[0]) * MM, (b.at[1] - p.origin[1]) * MM, (b.at[2] - p.origin[2]) * MM)
          .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
          .setDensity(d.density)
          .setFriction(0.8)
          .setRestitution(kind === 'cash' ? 0.25 : 0.1),
        body,
      )
    }
    return body
  })
  for (const j of d.joints) {
    const a = d.pieces[j.a].origin, b = d.pieces[j.b].origin
    const joint = world.createImpulseJoint(
      R.JointData.spherical(
        { x: (j.at[0] - a[0]) * MM, y: (j.at[1] - a[1]) * MM, z: (j.at[2] - a[2]) * MM },
        { x: (j.at[0] - b[0]) * MM, y: (j.at[1] - b[1]) * MM, z: (j.at[2] - b[2]) * MM },
      ),
      bodies[j.a],
      bodies[j.b],
      true,
    )
    joint.setContactsEnabled(false)
  }
  return { kind, bodies, colors: d.palettes.map((p) => Math.floor(Math.random() * p.length)), frozen: false }
}

/** Fixed colliders: the ground, walls, floor furniture and the packed crowd. */
function buildStatic(R: Rapier, world: World, rooms: Room[], rects: Rect[], wallHeight: number, items: PlacedItem[], layout: CrowdLayout) {
  const body = world.createRigidBody(R.RigidBodyDesc.fixed())
  const box = (cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, yaw = 0) => {
    q.setFromEuler(e.set(0, yaw, 0))
    world.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setFriction(0.9), body)
  }
  // Floor only under the flat, so what lands outside it falls off the building.
  const pts = [...rooms.flatMap((r) => r.polygon), ...rects.flatMap((r) => [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y1 }])]
  if (pts.length) {
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y)
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    box(((x0 + x1) / 2) * MM, -0.5, ((y0 + y1) / 2) * MM, ((x1 - x0) / 2) * MM, 0.5, ((y1 - y0) / 2) * MM)
  }
  if (wallHeight > 0)
    for (const r of rects) box(((r.x0 + r.x1) / 2) * MM, (wallHeight / 2) * MM, ((r.y0 + r.y1) / 2) * MM, ((r.x1 - r.x0) / 2) * MM, (wallHeight / 2) * MM, ((r.y1 - r.y0) / 2) * MM)
  for (const it of items)
    box(it.position.x * MM, (it.elevation + it.size.h / 2) * MM, it.position.y * MM, (it.size.w / 2) * MM, (it.size.h / 2) * MM, (it.size.d / 2) * MM, -it.rotation)
  const sizes: Record<CrowdKind, [number, number, number]> = { horse: [2300, 1700, 560], human: [300, 1750, 500], cash: [156, 12, 66] }
  let n = 0
  for (const kind of ['horse', 'human', 'cash'] as CrowdKind[]) {
    const [w, h, d] = sizes[kind]
    for (const s of layout.spots[kind]) {
      if (n++ > 20000) return body
      box(s.x * MM, (s.z + h / 2) * MM, s.y * MM, (w / 2) * MM, (h / 2) * MM, (d / 2) * MM, -s.yaw)
    }
  }
  return body
}

/* ---------------- scene component ---------------- */

const col = new THREE.Color()
const bm = new THREE.Matrix4()
const tmpM = new THREE.Matrix4()
const pos = new THREE.Vector3()
const scl = new THREE.Vector3(1, 1, 1)

/**
 * Tap the flat to drop the chosen kind from above as a floppy ragdoll; hold to rain them.
 * Lives inside the Canvas. Clears itself when unmounted.
 */
export function Ragdolls({ dropKind, rooms, rects, wallHeight, items, layout, onCount }: {
  dropKind: CrowdKind | null
  rooms: Room[]
  rects: Rect[]
  wallHeight: number
  items: PlacedItem[]
  layout: CrowdLayout
  onCount: (n: number) => void
}) {
  const { gl, camera, controls } = useThree() as unknown as { gl: THREE.WebGLRenderer; camera: THREE.Camera; controls: { enabled: boolean } | null }
  const [R, setR] = useState<Rapier | null>(null)
  const world = useRef<World | null>(null)
  const dolls = useRef<Ragdoll[]>([])
  const acc = useRef(0)
  const dirty = useRef(true)
  const [cap, setCap] = useState(64)
  const vis = useMemo(() => ({ horse: visuals(HORSE), human: visuals(HUMAN), cash: visuals(CASH) }), [])
  const meshes = useRef<Record<CrowdKind, (THREE.InstancedMesh | null)[]>>({ horse: [], human: [], cash: [] })

  useEffect(() => {
    let alive = true
    loadRapier().then((r) => {
      if (!alive) return
      const w = new r.World({ x: 0, y: -9.81, z: 0 })
      world.current = w
      setR(r)
    })
    return () => {
      alive = false
      world.current?.free()
      world.current = null
      dolls.current = []
    }
  }, [])

  // Rebuild the fixed scenery when the flat or the packed crowd changes.
  useEffect(() => {
    const w = world.current
    if (!R || !w) return
    const body = buildStatic(R, w, rooms, rects, wallHeight, items, layout)
    for (const d of dolls.current) for (const b of d.bodies) b.wakeUp()
    return () => {
      if (world.current === w) w.removeRigidBody(body)
    }
  }, [R, rooms, rects, wallHeight, items, layout])

  // Tap to drop one, hold still to rain them (drag to sweep the rain).
  const kindRef = useRef(dropKind)
  const capRef = useRef(cap)
  const countRef = useRef(onCount)
  const roomsRef = useRef(rooms)
  useEffect(() => {
    roomsRef.current = rooms
    kindRef.current = dropKind
    capRef.current = cap
    countRef.current = onCount
  })
  useEffect(() => {
    const el = gl.domElement
    const ray = new THREE.Raycaster()
    const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
    const hit = new THREE.Vector3()
    let press: { x: number; y: number; id: number; cx: number; cy: number; raining: boolean; moved: boolean } | null = null
    let holdTimer = 0, rainTimer = 0

    const drop = (cx: number, cy: number, jitter: number) => {
      const kind = kindRef.current, w = world.current
      if (!kind || !w || !R) return
      const r = el.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera)
      if (!ray.ray.intersectPlane(floor, hit)) return
      // Only drop over a room.
      if (roomsRef.current.length && !roomsRef.current.some((r) => pointInPolygon({ x: hit.x / MM, y: hit.z / MM }, r.polygon))) return
      hit.x += (Math.random() - 0.5) * jitter
      hit.z += (Math.random() - 0.5) * jitter
      const list = dolls.current
      if (list.length >= TOTAL_MAX) return
      list.push(spawn(R, w, kind, hit))
      // Freeze the oldest still-live ragdolls once there are too many.
      let live = 0
      for (let i = list.length - 1; i >= 0; i--) {
        const d = list[i]
        if (d.frozen) break
        if (++live > LIVE_MAX) {
          for (const b of d.bodies) b.setBodyType(R.RigidBodyType.Fixed, false)
          d.frozen = true
        }
      }
      const n = list.filter((d) => d.kind === kind).length
      if (n > capRef.current) setCap((c) => Math.max(c * 2, n))
      dirty.current = true
      countRef.current(list.length)
    }

    const stop = () => {
      clearTimeout(holdTimer)
      clearInterval(rainTimer)
      if (press?.raining && controls) controls.enabled = true
      press = null
    }
    const down = (ev: PointerEvent) => {
      if (!kindRef.current || ev.button !== 0 || press) return
      press = { x: ev.clientX, y: ev.clientY, id: ev.pointerId, cx: ev.clientX, cy: ev.clientY, raining: false, moved: false }
      holdTimer = window.setTimeout(() => {
        if (!press || press.moved) return
        press.raining = true
        if (controls) controls.enabled = false
        rainTimer = window.setInterval(() => press && drop(press.cx, press.cy, 1.2), RAIN_MS)
      }, HOLD_MS)
    }
    const move = (ev: PointerEvent) => {
      if (!press || ev.pointerId !== press.id) return
      press.cx = ev.clientX
      press.cy = ev.clientY
      if (!press.raining && Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > 8) press.moved = true
    }
    const up = (ev: PointerEvent) => {
      if (!press || ev.pointerId !== press.id) return
      if (!press.raining && !press.moved) drop(ev.clientX, ev.clientY, 0)
      stop()
    }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', stop)
    return () => {
      stop()
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', stop)
    }
  }, [gl, camera, controls, R])

  useFrame((_, dt) => {
    const w = world.current
    if (!w) return
    acc.current = Math.min(acc.current + dt, 0.1)
    let steps = 0
    while (acc.current >= w.timestep && steps++ < 3) {
      w.step()
      acc.current -= w.timestep
    }
    const full = dirty.current
    dirty.current = false
    const idx: Record<CrowdKind, number> = { horse: 0, human: 0, cash: 0 }
    for (const d of dolls.current) {
      const i = idx[d.kind]++
      if (d.frozen && !full) continue
      const ms = meshes.current[d.kind]
      const vs = vis[d.kind]
      const mats = d.bodies.map((b) => {
        const t = b.translation(), r = b.rotation()
        return new THREE.Matrix4().compose(pos.set(t.x, t.y, t.z), q.set(r.x, r.y, r.z, r.w), scl)
      })
      vs.forEach((vv, k) => {
        const m = ms[k]
        if (!m) return
        bm.copy(mats[vv.piece])
        m.setMatrixAt(i, tmpM.multiplyMatrices(bm, vv.local))
        if (full) m.setColorAt(i, col.set(DOLLS[d.kind].palettes[vv.group][d.colors[vv.group]]))
      })
    }
    for (const kind of ['horse', 'human', 'cash'] as CrowdKind[])
      for (const m of meshes.current[kind]) {
        if (!m) continue
        m.count = idx[kind]
        m.instanceMatrix.needsUpdate = true
        if (full && m.instanceColor) m.instanceColor.needsUpdate = true
      }
  })

  return (
    <>
      {(['horse', 'human', 'cash'] as CrowdKind[]).map((kind) =>
        vis[kind].map((vv, k) => (
          <instancedMesh
            key={`${kind}-${k}-${cap}`}
            ref={(m) => {
              meshes.current[kind][k] = m
              if (m) {
                m.count = 0
                dirty.current = true
              }
            }}
            args={[vv.geom, undefined, cap]}
            castShadow={kind !== 'cash'}
            receiveShadow
            frustumCulled={false}
          >
            <meshStandardMaterial roughness={kind === 'cash' ? 0.6 : 0.85} />
          </instancedMesh>
        )),
      )}
    </>
  )
}
