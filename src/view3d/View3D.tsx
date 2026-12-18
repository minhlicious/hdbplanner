import { Edges, Html, Line as DreiLine, OrbitControls } from '@react-three/drei'
import { Canvas, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitImpl } from 'three-stdlib'
import {
  CATEGORIES,
  createCabinet,
  doorCount,
  interiorOf,
  isCabinet,
  LEG_HEIGHT,
  PANEL,
  WORKTOP_DEPTH,
  WORKTOP_THICKNESS,
  type Cabinet,
  type CabinetCategory,
  type FrontStyle,
} from '../model/catalog'
import { snapPlacement, snapRotation, snapToWall, wallGaps } from '../model/placement'
import { applyCarried, carriedBy, isWallMounted, overlapping, restHeight, stackedOn, surfaceUnder, topOf, type Carried } from '../model/stacking'
import { pointInPolygon } from '../model/geometry'
import type { Line, PlacedItem, Project, Room, Vec2 } from '../model/types'
import { newId } from '../model/types'
import { useStore } from '../state/store'
import { useBackground } from '../editor/useBackground'
import { wallMass } from './wallMass'
import { OpeningMesh } from './OpeningMesh'
import type { Opening } from '../model/openings'
import { createFurniture, customModelItem, FURNITURE, isFurniture, type Furniture } from '../model/furniture'
import { deleteImage, putImage } from '../storage/projects'
import { FurnitureBody, glbSize } from './FurnitureMesh'
import { Kbd } from '../ui/Kbd'
import { Backdrop } from './Backdrop'
import { floorTexture, SUN, paintedWallGeometry, roomFloor } from './finishes'
import { FinishesPanel } from './FinishesPanel'
import { WalkControls, WalkOverlay } from './WalkMode'
import { newWalkInput } from './walk'
import type { Finishes } from '../model/types'
import type { Rect } from './wallMass'

const MM = 1 / 1000 // three.js units are metres
type WallMode = 'full' | 'low' | 'off'
const LOW_WALL = 1000

function planBounds(p: Project) {
  const pts: Vec2[] = [...p.lines.flatMap((l) => [l.a, l.b]), ...p.rooms.flatMap((r) => r.polygon)]
  if (!pts.length) return { center: { x: 0, y: 0 }, size: 8000 }
  const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  return { center: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, size: Math.max(x1 - x0, y1 - y0, 3000) }
}

/* ---------------- scene parts ---------------- */

function RoomFloor({ room, finishes, ceiling }: { room: Room; finishes: Finishes; ceiling?: number }) {
  const geom = useMemo(() => {
    const shape = new THREE.Shape(room.polygon.map((p) => new THREE.Vector2(p.x * MM, -p.y * MM)))
    return new THREE.ShapeGeometry(shape)
  }, [room.polygon])
  const floor = roomFloor(room, finishes)
  const map = useMemo(() => floorTexture(floor), [floor.pattern, floor.color]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <mesh geometry={geom} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]} receiveShadow>
        <meshStandardMaterial key={map ? map.uuid : 'plain'} color={map ? '#ffffff' : floor.color} map={map} roughness={floor.pattern === 'marble' ? 0.35 : 0.8} />
      </mesh>
      {ceiling !== undefined && (
        <mesh geometry={geom} rotation={[Math.PI / 2, 0, 0]} scale={[1, -1, 1]} position={[0, ceiling * MM, 0]} castShadow>
          <meshStandardMaterial color="#f7f6f3" roughness={1} side={THREE.DoubleSide} />
        </mesh>
      )}
    </>
  )
}

function Wall({ line, height, color }: { line: Line; height: number; color: string }) {
  const dx = line.b.x - line.a.x, dy = line.b.y - line.a.y
  const len = Math.hypot(dx, dy)
  return (
    <mesh
      position={[((line.a.x + line.b.x) / 2) * MM, (height / 2) * MM, ((line.a.y + line.b.y) / 2) * MM]}
      rotation={[0, -Math.atan2(dy, dx), 0]}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[len * MM, height * MM, 10 * MM]} />
      <meshStandardMaterial color={color} roughness={0.95} />
    </mesh>
  )
}

/** Walls: solid mass between traced faces, plus thin panels for lone lines not backed by mass. */
function Walls({ lines, rooms, openings, height, rects, finishes }: { lines: Line[]; rooms: Room[]; openings: Opening[]; height: number; rects: Rect[]; finishes: Finishes }) {
  const lone = useMemo(() => {
    const inMass = (p: Vec2) => rects.some((r) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1)
    return lines.filter((l) => {
      const len = Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y) || 1
      const n = { x: -(l.b.y - l.a.y) / len, y: (l.b.x - l.a.x) / len }
      // Lone if no sample along it borders wall mass (samples avoid door/window cut-outs).
      return [0.1, 0.3, 0.5, 0.7, 0.9].every((k) => {
        const m = { x: l.a.x + (l.b.x - l.a.x) * k, y: l.a.y + (l.b.y - l.a.y) * k }
        return !inMass({ x: m.x + n.x * 40, y: m.y + n.y * 40 }) && !inMass({ x: m.x - n.x * 40, y: m.y - n.y * 40 })
      })
    })
  }, [lines, rects])
  return (
    <>
      <WallMass rects={rects} rooms={rooms} finishes={finishes} height={height} />
      {openings.map((o) => <OpeningMesh key={o.id} o={o} wallHeight={height} wallColor={finishes.wallColor} />)}
      {lone.map((l) => <Wall key={l.id} line={l} height={height} color={finishes.wallColor} />)}
    </>
  )
}

function WallMass({ rects, rooms, finishes, height }: { rects: Rect[]; rooms: Room[]; finishes: Finishes; height: number }) {
  const geom = useMemo(() => paintedWallGeometry(rects, rooms, finishes), [rects, rooms, finishes])
  if (!geom) return null
  return (
    <mesh geometry={geom} scale={[1, height * MM, 1]} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.95} />
    </mesh>
  )
}

function PlanImage({ project }: { project: Project }) {
  const bg = project.background
  const img = useBackground(bg?.imageId)
  const tex = useMemo(() => {
    if (!img) return null
    const t = new THREE.TextureLoader().load(img.url)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [img])
  if (!bg || !img || !tex) return null
  const ppm = bg.pxPerMm ?? 0.1
  const w = img.w / ppm, h = img.h / ppm
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(bg.offset.x + w / 2) * MM, 0.001, (bg.offset.y + h / 2) * MM]}>
      <planeGeometry args={[w * MM, h * MM]} />
      <meshBasicMaterial map={tex} transparent opacity={0.5} />
    </mesh>
  )
}

/** Front panels (doors / drawers) for a cabinet, in its local space (front faces +z). */
function Fronts({ c }: { c: Cabinet }) {
  const { w, h, d } = c.size
  const gap = 3
  const z = (d / 2 + PANEL / 2) * MM
  const mat = <meshStandardMaterial color={c.props.frontColor} roughness={0.5} />
  const handle = <meshStandardMaterial color="#8a8d91" metalness={0.6} roughness={0.3} />
  if (c.props.front === 'open') return null
  if (c.props.front === 'drawers') {
    const n = h >= 700 ? 3 : 2
    const dh = (h - gap * (n + 1)) / n
    return (
      <>
        {Array.from({ length: n }, (_, i) => {
          const y = gap + dh / 2 + i * (dh + gap)
          return (
            <group key={i} position={[0, y * MM, z]}>
              <mesh castShadow>
                <boxGeometry args={[(w - 2 * gap) * MM, dh * MM, PANEL * MM]} />
                {mat}
              </mesh>
              <mesh position={[0, (dh / 2 - 40) * MM, (PANEL / 2 + 10) * MM]}>
                <boxGeometry args={[Math.min(w * 0.5, 300) * MM, 12 * MM, 20 * MM]} />
                {handle}
              </mesh>
            </group>
          )
        })}
      </>
    )
  }
  const n = doorCount(w, c.props.category)
  const dw = (w - gap * (n + 1)) / n
  const handleY = c.props.category === 'wall' ? 60 : h - 120
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const x = -w / 2 + gap + dw / 2 + i * (dw + gap)
        const hx = n === 1 ? dw / 2 - 40 : i === 0 ? dw / 2 - 40 : -dw / 2 + 40
        return (
          <group key={i} position={[x * MM, 0, z]}>
            <mesh position={[0, (h / 2) * MM, 0]} castShadow>
              <boxGeometry args={[dw * MM, (h - 2 * gap) * MM, PANEL * MM]} />
              {mat}
            </mesh>
            <mesh position={[hx * MM, handleY * MM, (PANEL / 2 + 10) * MM]}>
              <boxGeometry args={[12 * MM, Math.min(200, h * 0.25) * MM, 20 * MM]} />
              {handle}
            </mesh>
          </group>
        )
      })}
    </>
  )
}

function CabinetMesh({
  c,
  selected,
  onGrab,
}: {
  c: Cabinet
  selected: boolean
  onGrab: (e: ThreeEvent<PointerEvent>, item: PlacedItem) => void
}) {
  const { w, h, d } = c.size
  const plinth = c.props.category === 'base' || c.props.category === 'high'
  return (
    <group
      position={[c.position.x * MM, c.elevation * MM, c.position.y * MM]}
      rotation={[0, -c.rotation, 0]}
      onPointerDown={(e) => onGrab(e, c)}
    >
      <mesh position={[0, (h / 2) * MM, 0]} castShadow receiveShadow>
        <boxGeometry args={[w * MM, h * MM, d * MM]} />
        <meshStandardMaterial color={c.props.color} roughness={0.7} />
        {selected && <Edges color="#0b5cad" lineWidth={2} />}
      </mesh>
      {c.props.front === 'open' && (
        <mesh position={[0, (h / 2) * MM, (d / 2 - PANEL) * MM]}>
          <boxGeometry args={[(w - 2 * PANEL) * MM, (h - 2 * PANEL) * MM, 2 * MM]} />
          <meshStandardMaterial color="#d9d6d0" />
        </mesh>
      )}
      <Fronts c={c} />
      {plinth && c.elevation > 0 && (
        <mesh position={[0, (-c.elevation / 2) * MM, (d / 2 - 40) * MM]}>
          <boxGeometry args={[w * MM, c.elevation * MM, PANEL * MM]} />
          <meshStandardMaterial color={c.props.frontColor} roughness={0.6} />
        </mesh>
      )}
      {c.props.worktop && (
        <mesh position={[0, (h + WORKTOP_THICKNESS / 2) * MM, ((WORKTOP_DEPTH - d) / 2) * MM]} castShadow>
          <boxGeometry args={[w * MM, WORKTOP_THICKNESS * MM, WORKTOP_DEPTH * MM]} />
          <meshStandardMaterial color="#cbb79a" roughness={0.6} />
        </mesh>
      )}
    </group>
  )
}

/** Outlines and labels must not catch clicks (line raycasting has a wide threshold). */
const noRaycast = () => null

function SelectionBox({ w, h, d, color = '#0b5cad' }: { w: number; h: number; d: number; color?: string }) {
  const geom = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(w * MM, h * MM, d * MM)), [w, h, d])
  return (
    <lineSegments geometry={geom} position={[0, (h / 2) * MM, 0]} raycast={noRaycast}>
      <lineBasicMaterial color={color} depthTest={color === '#0b5cad'} />
    </lineSegments>
  )
}

/** Red outline around an item that overlaps another. */
function OverlapBox({ i }: { i: PlacedItem }) {
  return (
    <group position={[i.position.x * MM, i.elevation * MM, i.position.y * MM]} rotation={[0, -i.rotation, 0]}>
      <SelectionBox w={i.size.w + 10} h={i.size.h + 10} d={i.size.d + 10} color="#e5484d" />
    </group>
  )
}

const ringRadius = (i: PlacedItem) => Math.hypot(i.size.w, i.size.d) / 2 + 120
const RING_WIDTH = 110

/** Ring on the floor around the selected item; drag it to turn the item. */
function RotateRing({ i, active, onGrab }: { i: PlacedItem; active: boolean; onGrab: (e: ThreeEvent<PointerEvent>) => void }) {
  const r = ringRadius(i)
  const front = { x: -Math.sin(i.rotation), z: Math.cos(i.rotation) }
  const deg = Math.round((((i.rotation * 180) / Math.PI) % 360 + 360) % 360)
  const [hover, setHover] = useState(false)
  return (
    <group position={[i.position.x * MM, (i.elevation + 4) * MM, i.position.y * MM]}>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={3}
        onPointerDown={onGrab}
        onPointerOver={() => setHover(true)}
        onPointerOut={() => setHover(false)}
      >
        <ringGeometry args={[r * MM, (r + RING_WIDTH) * MM, 72]} />
        <meshBasicMaterial color="#0b5cad" transparent opacity={active || hover ? 0.8 : 0.45} side={THREE.DoubleSide} depthTest={false} />
      </mesh>
      <mesh position={[front.x * (r + RING_WIDTH / 2) * MM, 0, front.z * (r + RING_WIDTH / 2) * MM]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
        <circleGeometry args={[(RING_WIDTH * 0.9) * MM, 24]} />
        <meshBasicMaterial color="#ffffff" depthTest={false} />
      </mesh>
      {active && (
        <Html center position={[front.x * (r + 350) * MM, 0, front.z * (r + 350) * MM]} className="gap-label">
          {deg}°
        </Html>
      )}
    </group>
  )
}

/** Dimension lines from the dragged item out to the nearest walls. */
function WallGapLines({ i, lines }: { i: PlacedItem; lines: Line[] }) {
  const y = (i.elevation + 20) * MM
  return (
    <>
      {wallGaps(i, lines).filter((g) => g.dist > 0).map((g, k) => (
        <group key={k}>
          <DreiLine points={[[g.from.x * MM, y, g.from.y * MM], [g.to.x * MM, y, g.to.y * MM]]} color="#d9480f" lineWidth={2} depthTest={false} raycast={noRaycast} />
          <Html center position={[((g.from.x + g.to.x) / 2) * MM, y, ((g.from.y + g.to.y) / 2) * MM]} className="gap-label">
            {g.dist} mm
          </Html>
        </group>
      ))}
    </>
  )
}

function FurnitureObject({
  f,
  selected,
  onGrab,
}: {
  f: Furniture
  selected: boolean
  onGrab: (e: ThreeEvent<PointerEvent>, item: PlacedItem) => void
}) {
  return (
    <group
      position={[f.position.x * MM, f.elevation * MM, f.position.y * MM]}
      rotation={[0, -f.rotation, 0]}
      onPointerDown={(e) => onGrab(e, f)}
    >
      <FurnitureBody f={f} />
      {selected && <SelectionBox w={f.size.w} h={f.size.h} d={f.size.d} />}
    </group>
  )
}

/** Finds an item (cabinet or furniture) by id. */
const findItem = (p: Project, id: string | null) =>
  id ? p.cabinets.find((x) => x.id === id) ?? p.items.find((x) => x.id === id) : undefined

/* ---------------- main view ---------------- */

export default function View3D() {
  const { project, update, checkpoint, undo, redo } = useStore()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [walls, setWalls] = useState<WallMode>('low')
  const [showPlan, setShowPlan] = useState(false)
  const [newWidth, setNewWidth] = useState<Record<CabinetCategory, number>>({
    base: 600, wall: 600, high: 600, wardrobe: 1000,
  })
  const controls = useRef<OrbitImpl>(null)
  const [walk, setWalk] = useState(false)
  const walkInput = useRef(newWalkInput())
  const rects = useMemo(() => wallMass(project.lines, project.rooms, project.openings), [project.lines, project.rooms, project.openings])
  const fin = project.finishes
  const drag = useRef<{ mode: 'move' | 'rotate'; id: string; offset: Vec2; startAngle: number; startRot: number; carried: Carried[] } | null>(null)
  const [dragMode, setDragMode] = useState<'move' | 'rotate' | null>(null)
  const dragging = dragMode !== null

  const [tab, setTab] = useState<'cabinets' | 'furniture'>('cabinets')
  const [notice, setNotice] = useState('')
  const glbInput = useRef<HTMLInputElement>(null)
  const attachInput = useRef<HTMLInputElement>(null)
  const cabinets = project.cabinets.filter(isCabinet)
  const furniture = project.items.filter(isFurniture)
  const selectedItem = findItem(project, selectedId)
  const selected = selectedItem && isCabinet(selectedItem) ? selectedItem : undefined
  const selectedF = selectedItem && isFurniture(selectedItem) ? selectedItem : undefined
  const bounds = useMemo(() => planBounds(project), [project])
  const clashes = useMemo(() => overlapping([...project.cabinets, ...project.items]), [project.cabinets, project.items])
  const wallHeight = walls === 'full' || walk ? project.ceilingHeight : LOW_WALL

  /** Where the pointer ray meets the horizontal plane at `height` mm, in plan coordinates. */
  const planeHit = (e: ThreeEvent<PointerEvent>, height: number): Vec2 | null => {
    const hit = e.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height * MM), new THREE.Vector3())
    return hit ? { x: hit.x / MM, y: hit.z / MM } : null
  }

  const startDrag = (e: ThreeEvent<PointerEvent>, c: PlacedItem, mode: 'move' | 'rotate') => {
    if (e.button !== 0) return
    e.stopPropagation()
    setSelectedId(c.id)
    const all = [...project.cabinets, ...project.items]
    const carried = carriedBy(c, stackedOn(c, all))
    // Offset between the grab point on the floor and the item centre; for turning, the starting pointer angle.
    const p = planeHit(e, mode === 'rotate' ? c.elevation : 0) ?? c.position
    drag.current = {
      mode,
      id: c.id,
      offset: { x: c.position.x - p.x, y: c.position.y - p.y },
      startAngle: Math.atan2(p.y - c.position.y, p.x - c.position.x),
      startRot: c.rotation,
      carried,
    }
    checkpoint()
    setDragMode(mode)
  }
  const onGrab = (e: ThreeEvent<PointerEvent>, c: PlacedItem) => startDrag(e, c, 'move')

  const onDragMove = (e: ThreeEvent<PointerEvent>) => {
    const dr = drag.current
    if (!dr) return
    const shift = e.nativeEvent.shiftKey
    const target = { x: e.point.x / MM + dr.offset.x, y: e.point.z / MM + dr.offset.y }
    update(
      (p) => {
        const c = findItem(p, dr.id)
        if (!c) return
        const carriedIds = new Set(dr.carried.map((k) => k.id))
        const others = [...p.cabinets, ...p.items].filter((x) => x.id !== c.id && !carriedIds.has(x.id))
        if (dr.mode === 'rotate') {
          const q = planeHit(e, c.elevation)
          if (!q) return
          const raw = dr.startRot + Math.atan2(q.y - c.position.y, q.x - c.position.x) - dr.startAngle
          c.rotation = snapRotation(raw, c, p.lines, shift).rotation
        } else if (isFurniture(c)) {
          // Wall snap only closes the gap; it never turns the item (turn it with the ring).
          const inRoom = p.rooms.length ? (q: Vec2) => p.rooms.some((r) => pointInPolygon(q, r.polygon)) : undefined
          const snapped = shift || !c.props.wallSnap ? { position: target, rotation: c.rotation } : snapToWall(c, target, p.lines, others, inRoom)
          c.position = snapped.position
          c.rotation = snapped.rotation
          if (!shift && !isWallMounted(c)) {
            // Sit on top of whatever is underneath (desk, console, worktop…), else back on the floor.
            const under = surfaceUnder(c.position, others)
            c.elevation = under ? topOf(under) : restHeight(c)
            if (under && c.props.onCounter && isCabinet(under) && under.props.worktop) c.rotation = under.rotation
          }
        } else {
          const inRoom = p.rooms.length ? (q: Vec2) => p.rooms.some((r) => pointInPolygon(q, r.polygon)) : undefined
          const snapped = shift ? { position: target, rotation: c.rotation } : snapPlacement(c, target, p.lines, others, inRoom)
          c.position = snapped.position
          c.rotation = snapped.rotation
        }
        applyCarried(c, dr.carried, (id) => findItem(p, id))
      },
      { history: false },
    )
  }

  useEffect(() => {
    const up = () => {
      drag.current = null
      setDragMode(null)
    }
    window.addEventListener('pointerup', up)
    return () => window.removeEventListener('pointerup', up)
  }, [])

  const edit = (fn: (c: Cabinet) => void) =>
    update((p) => {
      const c = p.cabinets.find((x) => x.id === selectedId)
      if (c && isCabinet(c)) fn(c)
    })
  const editF = (fn: (f: Furniture) => void) =>
    update((p) => {
      const f = p.items.find((x) => x.id === selectedId)
      if (f && isFurniture(f)) fn(f)
    })
  /** Changes the selected item and carries along anything stacked on it. */
  const transformSelected = (fn: (i: PlacedItem) => void) =>
    update((p) => {
      const i = findItem(p, selectedId)
      if (!i) return
      const carried = carriedBy(i, stackedOn(i, [...p.cabinets, ...p.items]))
      fn(i)
      applyCarried(i, carried, (id) => findItem(p, id))
    })
  const rotate = () => transformSelected((i) => void (i.rotation += Math.PI / 2))
  /** Arrow keys move the selection along the plan axis closest to the camera's view. */
  const nudge = (key: string, step: number) => {
    const cam = controls.current
    const fx = cam ? cam.target.x - cam.object.position.x : 0
    const fz = cam ? cam.target.z - cam.object.position.z : -1
    const fwd = Math.abs(fx) > Math.abs(fz) ? { x: Math.sign(fx), y: 0 } : { x: 0, y: Math.sign(fz) || -1 }
    const right = { x: -fwd.y, y: fwd.x }
    const d = { arrowup: fwd, arrowdown: { x: -fwd.x, y: -fwd.y }, arrowright: right, arrowleft: { x: -right.x, y: -right.y } }[key]
    if (d) transformSelected((i) => void (i.position = { x: i.position.x + d.x * step, y: i.position.y + d.y * step }))
  }

  const addFurniture = (type: string) => {
    const def = FURNITURE.find((d) => d.type === type)!
    const f = createFurniture(def, bounds.center)
    update((p) => void p.items.push(f))
    setSelectedId(f.id)
  }

  const importGlb = async (file: File) => {
    try {
      const size = await glbSize(file)
      const modelId = await putImage(file)
      const f = customModelItem(file.name.replace(/\.glb$/i, ''), modelId, bounds.center)
      f.size = size
      update((p) => void p.items.push(f))
      setSelectedId(f.id)
      setNotice(`Imported ${file.name} (${size.w} × ${size.d} × ${size.h} mm).`)
    } catch (e) {
      setNotice(`Could not read that GLB file: ${e instanceof Error ? e.message : e}`)
    }
  }

  const attachGlb = async (file: File) => {
    if (!selectedF) return
    try {
      await glbSize(file) // validate
      const modelId = await putImage(file)
      const old = selectedF.props.modelId
      editF((f) => void (f.props.modelId = modelId))
      if (old) deleteImage(old)
      setNotice('Model attached. It stretches to fill the W × D × H below.')
    } catch (e) {
      setNotice(`Could not read that GLB file: ${e instanceof Error ? e.message : e}`)
    }
  }

  const add = (category: CabinetCategory) => {
    const c = createCabinet(category, bounds.center, newWidth[category])
    update((p) => void p.cabinets.push(c))
    setSelectedId(c.id)
  }

  const duplicate = () => {
    if (!selectedItem) return
    const selected = selectedItem
    const copy: PlacedItem = structuredClone(selected)
    copy.id = newId()
    // Place to the right along the width direction.
    copy.position = {
      x: selected.position.x + Math.cos(selected.rotation) * selected.size.w,
      y: selected.position.y + Math.sin(selected.rotation) * selected.size.w,
    }
    update((p) => void (isCabinet(copy) ? p.cabinets : p.items).push(copy))
    setSelectedId(copy.id)
  }

  const remove = () => {
    if (!selectedItem) return
    const id = selectedItem.id
    update((p) => {
      p.cabinets = p.cabinets.filter((c) => c.id !== id)
      p.items = p.items.filter((c) => c.id !== id)
    })
    setSelectedId(null)
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (walk || ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) return
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === 'z') return e.preventDefault(), e.shiftKey ? redo() : undo()
      if (mod && k === 'y') return e.preventDefault(), redo()
      if (mod) return
      if (k === 'delete' || k === 'backspace') return remove()
      if (k === 'escape') return setSelectedId(null)
      if (k.startsWith('arrow') && selectedItem) return e.preventDefault(), nudge(k, e.shiftKey ? 100 : 10)
      if (k === 'r' && selectedItem) return rotate()
      if (k === 'd' && selectedItem) return duplicate()
      if (k === 'w') return setWalls((m) => (m === 'full' ? 'low' : m === 'low' ? 'off' : 'full'))
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  })

  const camDist = (bounds.size * MM) * 1.1
  const cx = bounds.center.x * MM, cz = bounds.center.y * MM
  const resetCamera = (top: boolean) => {
    const c = controls.current
    if (!c) return
    c.target.set(cx, 0, cz)
    c.object.position.set(cx + (top ? 0 : camDist * 0.6), camDist * (top ? 1.4 : 0.9), cz + (top ? 0.001 : camDist * 0.9))
    c.update()
  }

  const interior = selected && interiorOf(selected)
  const def = selected && CATEGORIES[selected.props.category]

  return (
    <div className="view3d">
      <aside className="catalog">
        <div className="seg">
          <button className={tab === 'cabinets' ? 'active' : ''} onClick={() => setTab('cabinets')}>Cabinets</button>
          <button className={tab === 'furniture' ? 'active' : ''} onClick={() => setTab('furniture')}>Furniture</button>
        </div>
        {tab === 'cabinets' ? (
          <>
        <h3>Cabinets</h3>
        <p className="muted small">Sized to IKEA SG METOD and PAX frames so their organisers fit.</p>
        {(Object.keys(CATEGORIES) as CabinetCategory[]).map((cat) => {
          const d = CATEGORIES[cat]
          return (
            <div key={cat} className="cat">
              <div className="cat-title">
                {d.label} <span className="muted">({d.system})</span>
              </div>
              <div className="row">
                <select value={newWidth[cat]} onChange={(e) => setNewWidth({ ...newWidth, [cat]: +e.target.value })}>
                  {d.widths.map((w) => <option key={w} value={w}>{w / 10} cm wide</option>)}
                </select>
                <button className="primary" onClick={() => add(cat)}>Add</button>
              </div>
            </div>
          )
        })}
        <p className="muted small">
          Drag to move; it snaps to walls and neighbours (hold Shift to place freely). R rotate · Arrows nudge · D duplicate · Del delete · W walls.
        </p>
          </>
        ) : (
          <>
            <h3>Furniture & appliances</h3>
            {[...new Set(FURNITURE.map((f) => f.group))].map((group) => (
              <div key={group} className="cat">
                <div className="cat-title">{group}</div>
                <div className="chips">
                  {FURNITURE.filter((f) => f.group === group).map((f) => (
                    <button key={f.type} onClick={() => addFurniture(f.type)} title={`${f.size.w} × ${f.size.d} × ${f.size.h} mm`}>
                      {f.name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="cat">
              <div className="cat-title">Your own 3D model</div>
              <input
                ref={glbInput}
                type="file"
                accept=".glb,model/gltf-binary"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) importGlb(f)
                  e.target.value = ''
                }}
              />
              <button onClick={() => glbInput.current?.click()}>Import .glb file…</button>
              <p className="muted small">Free models: Sketchfab, Poly Pizza, or a maker's own downloads.</p>
            </div>
            {notice && <p className="muted small">{notice}</p>}
          </>
        )}
      </aside>

      <div className="stage">
        <div className="stage-tools" hidden={walk}>
          <span title="W cycles full, low and off">Walls <Kbd k="W" />:</span>
          {(['full', 'low', 'off'] as WallMode[]).map((m) => (
            <button key={m} className={walls === m ? 'active' : ''} onClick={() => setWalls(m)} title="Cycle with W">
              {m[0].toUpperCase() + m.slice(1)}
            </button>
          ))}
          <span className="sep" />
          <label className="check">
            <input type="checkbox" checked={showPlan} onChange={(e) => setShowPlan(e.target.checked)} /> Plan image
          </label>
          <span className="sep" />
          <button onClick={() => resetCamera(false)}>3D</button>
          <button onClick={() => resetCamera(true)}>Top</button>
          <span className="sep" />
          <button className="primary" onClick={() => { setSelectedId(null); setWalk(true) }} title="Walk around at eye height">Walk</button>
        </div>
        <Canvas
          shadows
          camera={{ position: [cx + camDist * 0.6, camDist * 0.9, cz + camDist * 0.9], fov: 45, near: 0.05, far: 3000 }}
          onPointerMissed={() => !dragging && setSelectedId(null)}
        >
          {fin.backdrop ? <Backdrop project={project} rects={rects} /> : <color attach="background" args={['#f3f4f6']} />}
          <hemisphereLight args={['#ffffff', '#8d877c', 0.9]} />
          {walk && <ambientLight intensity={0.6} />}
          <directionalLight
            position={[cx + SUN[0], SUN[1], cz + SUN[2]]}
            intensity={1.3}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-bias={-0.0005}
            shadow-normalBias={0.02}
            shadow-camera-left={-12}
            shadow-camera-right={12}
            shadow-camera-top={12}
            shadow-camera-bottom={-12}
          />
          {walk ? (
            <WalkControls input={walkInput} lines={project.lines} rooms={project.rooms} fallback={bounds.center} />
          ) : (
            <OrbitControls ref={controls} makeDefault enabled={!dragging} target={[cx, 0, cz]} maxPolarAngle={Math.PI / 2 - 0.02} />
          )}

          {/* Floor + drag surface */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0, cz]} receiveShadow onPointerMove={onDragMove}>
            <planeGeometry args={[60, 60]} />
            <meshStandardMaterial color="#c9ccd1" roughness={1} transparent={fin.backdrop} opacity={fin.backdrop ? 0 : 1} depthWrite={!fin.backdrop} />
          </mesh>
          {showPlan && <PlanImage project={project} />}
          {project.rooms.map((r) => <RoomFloor key={r.id} room={r} finishes={fin} ceiling={walk ? project.ceilingHeight : undefined} />)}
          {(walls !== 'off' || walk) && (
            <Walls lines={project.lines} rooms={project.rooms} openings={project.openings} height={wallHeight} rects={rects} finishes={fin} />
          )}
          {cabinets.map((c) => (
            <CabinetMesh key={c.id} c={c} selected={c.id === selectedId} onGrab={onGrab} />
          ))}
          {furniture.map((f) => (
            <FurnitureObject key={f.id} f={f} selected={f.id === selectedId} onGrab={onGrab} />
          ))}
          {[...cabinets, ...furniture].filter((i) => clashes.has(i.id)).map((i) => <OverlapBox key={i.id} i={i} />)}
          {selectedF && dragMode !== 'move' && (
            <RotateRing i={selectedF} active={dragMode === 'rotate'} onGrab={(e) => startDrag(e, selectedF, 'rotate')} />
          )}
          {dragMode === 'move' && selectedItem && <WallGapLines i={selectedItem} lines={project.lines} />}
        </Canvas>
        {walk && <WalkOverlay input={walkInput} onExit={() => setWalk(false)} />}
        {project.lines.length === 0 && (
          <p className="stage-hint muted">Trace walls in the 2D plan first; cabinets snap to them here.</p>
        )}
      </div>

      <aside className="sidebar">
        {selected && def && interior ? (
          <section>
            <h3>{def.label} · {def.system}</h3>
            <div className="interior">
              <strong>Interior for organisers</strong>
              <div>
                {interior.w} W × {interior.d} D × ~{interior.h} H mm
              </div>
              {!interior.exactWD && <div className="muted small">PAX interior is estimated from 18 mm panels.</div>}
            </div>
            <label>
              Width
              <select value={selected.size.w} onChange={(e) => edit((c) => void (c.size.w = +e.target.value))}>
                {def.widths.map((w) => <option key={w} value={w}>{w / 10} cm</option>)}
              </select>
            </label>
            <label>
              Height
              <select value={selected.size.h} onChange={(e) => edit((c) => void (c.size.h = +e.target.value))}>
                {def.heights.map((h) => <option key={h} value={h}>{h / 10} cm</option>)}
              </select>
            </label>
            {def.depths.length > 1 && (
              <label>
                Depth
                <select value={selected.size.d} onChange={(e) => edit((c) => void (c.size.d = +e.target.value))}>
                  {def.depths.map((d) => <option key={d} value={d}>{d / 10} cm</option>)}
                </select>
              </label>
            )}
            <label>
              Bottom above floor (mm)
              <input
                type="number"
                step={10}
                value={selected.elevation}
                onChange={(e) => edit((c) => void (c.elevation = +e.target.value))}
              />
            </label>
            <label>
              Front
              <select value={selected.props.front} onChange={(e) => edit((c) => void (c.props.front = e.target.value as FrontStyle))}>
                <option value="doors">Doors</option>
                <option value="drawers">Drawers</option>
                <option value="open">Open (no front)</option>
              </select>
            </label>
            <div className="row colors">
              <label>
                Frame
                <input type="color" value={selected.props.color} onChange={(e) => edit((c) => void (c.props.color = e.target.value))} />
              </label>
              <label>
                Front
                <input type="color" value={selected.props.frontColor} onChange={(e) => edit((c) => void (c.props.frontColor = e.target.value))} />
              </label>
            </div>
            {selected.props.category === 'base' && (
              <label className="check">
                <input type="checkbox" checked={selected.props.worktop} onChange={(e) => edit((c) => void (c.props.worktop = e.target.checked))} />
                Worktop ({WORKTOP_THICKNESS} mm)
              </label>
            )}
            <p className="muted small">
              Frame {selected.size.w} × {selected.size.d} × {selected.size.h} mm
              {(selected.props.category === 'base' || selected.props.category === 'high') &&
                ` · on ${LEG_HEIGHT} mm legs`}
            </p>
            <div className="row">
              <button onClick={rotate} title="Rotate 90° (R)">Rotate <Kbd k="R" /></button>
              <button onClick={duplicate} title="Duplicate (D)">Duplicate <Kbd k="D" /></button>
              <button className="danger" onClick={remove} title="Delete (Del)">Delete <Kbd k="Del" /></button>
            </div>
          </section>
        ) : selectedF ? (
          <section>
            <h3>Furniture</h3>
            <label>
              Name
              <input value={selectedF.props.name} onChange={(e) => editF((f) => void (f.props.name = e.target.value))} />
            </label>
            <div className="row dims">
              {(['w', 'd', 'h'] as const).map((k) => (
                <label key={k}>
                  {{ w: 'Width', d: 'Depth', h: 'Height' }[k]}
                  <input
                    type="number"
                    step={10}
                    min={10}
                    value={selectedF.size[k]}
                    onChange={(e) => editF((f) => void (f.size[k] = Math.max(10, +e.target.value)))}
                  />
                </label>
              ))}
            </div>
            <label>
              Bottom above floor (mm)
              <input type="number" step={10} value={selectedF.elevation} onChange={(e) => editF((f) => void (f.elevation = +e.target.value))} />
            </label>
            {!selectedF.props.modelId && (
              <label>
                Colour
                <input type="color" value={selectedF.props.color} onChange={(e) => editF((f) => void (f.props.color = e.target.value))} />
              </label>
            )}
            <label className="check">
              <input type="checkbox" checked={selectedF.props.wallSnap} onChange={(e) => editF((f) => void (f.props.wallSnap = e.target.checked))} />
              Snap to walls
            </label>
            <div className="model-box">
              <strong>3D model</strong>
              <input
                ref={attachInput}
                type="file"
                accept=".glb,model/gltf-binary"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) attachGlb(f)
                  e.target.value = ''
                }}
              />
              <div className="row">
                <button onClick={() => attachInput.current?.click()}>{selectedF.props.modelId ? 'Replace .glb…' : 'Use a .glb…'}</button>
                {selectedF.props.modelId && (
                  <button
                    onClick={() => {
                      const old = selectedF.props.modelId!
                      editF((f) => void delete f.props.modelId)
                      deleteImage(old)
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
              {notice && <p className="muted small">{notice}</p>}
            </div>
            <div className="row">
              <button onClick={rotate} title="Rotate 90° (R)">Rotate <Kbd k="R" /></button>
              <button onClick={duplicate} title="Duplicate (D)">Duplicate <Kbd k="D" /></button>
              <button className="danger" onClick={remove} title="Delete (Del)">Delete <Kbd k="Del" /></button>
            </div>
          </section>
        ) : (
          <section>
            <h3>Selection</h3>
            <p className="muted">Click a cabinet or furniture to edit it, or add one from the left.</p>
            <p className="muted">{cabinets.length} cabinets · {furniture.length} furniture items.</p>
          </section>
        )}
        {!selectedItem && <FinishesPanel />}
      </aside>
    </div>
  )
}
