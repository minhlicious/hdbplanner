import { Edges, OrbitControls } from '@react-three/drei'
import { Canvas, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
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
import { snapPlacement } from '../model/placement'
import { pointInPolygon } from '../model/geometry'
import type { Line, Project, Room, Vec2 } from '../model/types'
import { newId } from '../model/types'
import { useStore } from '../state/store'
import { ROOM_COLORS } from '../editor/roomColors'
import { useBackground } from '../editor/useBackground'
import { wallMass } from './wallMass'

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

function RoomFloor({ room }: { room: Room }) {
  const geom = useMemo(() => {
    const shape = new THREE.Shape(room.polygon.map((p) => new THREE.Vector2(p.x * MM, -p.y * MM)))
    return new THREE.ShapeGeometry(shape)
  }, [room.polygon])
  return (
    <mesh geometry={geom} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]} receiveShadow>
      <meshStandardMaterial color={new THREE.Color(ROOM_COLORS[room.type]).lerp(new THREE.Color('#ffffff'), 0.55)} roughness={0.9} />
    </mesh>
  )
}

function Wall({ line, height }: { line: Line; height: number }) {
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
      <meshStandardMaterial color="#d8d3cb" roughness={0.95} />
    </mesh>
  )
}

/** Walls: solid mass between traced faces, plus thin panels for lone lines not backed by mass. */
function Walls({ lines, rooms, height }: { lines: Line[]; rooms: Room[]; height: number }) {
  const rects = useMemo(() => wallMass(lines, rooms), [lines, rooms])
  const lone = useMemo(() => {
    const inMass = (p: Vec2) => rects.some((r) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1)
    return lines.filter((l) => {
      const len = Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y) || 1
      const n = { x: -(l.b.y - l.a.y) / len, y: (l.b.x - l.a.x) / len }
      const m = { x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2 }
      return !inMass({ x: m.x + n.x * 40, y: m.y + n.y * 40 }) && !inMass({ x: m.x - n.x * 40, y: m.y - n.y * 40 })
    })
  }, [lines, rects])
  return (
    <>
      <WallMass rects={rects} height={height} />
      {lone.map((l) => <Wall key={l.id} line={l} height={height} />)}
    </>
  )
}

function WallMass({ rects, height }: { rects: ReturnType<typeof wallMass>; height: number }) {
  const geom = useMemo(() => {
    if (!rects.length) return null
    const parts = rects.map((r) => {
      const g = new THREE.BoxGeometry((r.x1 - r.x0) * MM, 1, (r.y1 - r.y0) * MM)
      g.translate(((r.x0 + r.x1) / 2) * MM, 0.5, ((r.y0 + r.y1) / 2) * MM)
      return g
    })
    return mergeGeometries(parts)
  }, [rects])
  if (!geom) return null
  return (
    <mesh geometry={geom} scale={[1, height * MM, 1]} castShadow receiveShadow>
      <meshStandardMaterial color="#d8d3cb" roughness={0.95} />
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
  onGrab: (e: ThreeEvent<PointerEvent>, c: Cabinet) => void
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
  const drag = useRef<{ id: string; offset: Vec2 } | null>(null)
  const [dragging, setDragging] = useState(false)

  const cabinets = project.cabinets.filter(isCabinet)
  const selected = cabinets.find((c) => c.id === selectedId)
  const bounds = useMemo(() => planBounds(project), [project])
  const wallHeight = walls === 'full' ? project.ceilingHeight : LOW_WALL

  const onGrab = (e: ThreeEvent<PointerEvent>, c: Cabinet) => {
    if (e.button !== 0) return
    e.stopPropagation()
    setSelectedId(c.id)
    // Offset between the grab point on the floor and the cabinet centre.
    const hit = e.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3())
    const p = hit ? { x: hit.x / MM, y: hit.z / MM } : c.position
    drag.current = { id: c.id, offset: { x: c.position.x - p.x, y: c.position.y - p.y } }
    checkpoint()
    setDragging(true)
  }

  const onDragMove = (e: ThreeEvent<PointerEvent>) => {
    const dr = drag.current
    if (!dr) return
    const target = { x: e.point.x / MM + dr.offset.x, y: e.point.z / MM + dr.offset.y }
    update(
      (p) => {
        const c = p.cabinets.find((x) => x.id === dr.id)
        if (!c) return
        const others = p.cabinets.filter((x) => x.id !== c.id)
        const snapped = e.nativeEvent.shiftKey
          ? { position: target, rotation: c.rotation }
          : snapPlacement(c, target, p.lines, others, p.rooms.length ? (q) => p.rooms.some((r) => pointInPolygon(q, r.polygon)) : undefined)
        c.position = snapped.position
        c.rotation = snapped.rotation
      },
      { history: false },
    )
  }

  useEffect(() => {
    const up = () => {
      drag.current = null
      setDragging(false)
    }
    window.addEventListener('pointerup', up)
    return () => window.removeEventListener('pointerup', up)
  }, [])

  const edit = (fn: (c: Cabinet) => void) =>
    update((p) => {
      const c = p.cabinets.find((x) => x.id === selectedId)
      if (c && isCabinet(c)) fn(c)
    })

  const add = (category: CabinetCategory) => {
    const c = createCabinet(category, bounds.center, newWidth[category])
    update((p) => void p.cabinets.push(c))
    setSelectedId(c.id)
  }

  const duplicate = () => {
    if (!selected) return
    const copy: Cabinet = structuredClone(selected)
    copy.id = newId()
    // Place to the right along the width direction.
    copy.position = {
      x: selected.position.x + Math.cos(selected.rotation) * selected.size.w,
      y: selected.position.y + Math.sin(selected.rotation) * selected.size.w,
    }
    update((p) => void p.cabinets.push(copy))
    setSelectedId(copy.id)
  }

  const remove = () => {
    if (!selected) return
    update((p) => void (p.cabinets = p.cabinets.filter((c) => c.id !== selected.id)))
    setSelectedId(null)
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) return
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === 'z') return e.preventDefault(), e.shiftKey ? redo() : undo()
      if (mod && k === 'y') return e.preventDefault(), redo()
      if (mod) return
      if (k === 'delete' || k === 'backspace') return remove()
      if (k === 'escape') return setSelectedId(null)
      if (k === 'r' && selected) return edit((c) => void (c.rotation += Math.PI / 2))
      if (k === 'd' && selected) return duplicate()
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
          Drag to move; it snaps to walls and neighbours (hold Shift to place freely). R rotate · D duplicate · Del delete · W walls.
        </p>
      </aside>

      <div className="stage">
        <div className="stage-tools">
          <span>Walls:</span>
          {(['full', 'low', 'off'] as WallMode[]).map((m) => (
            <button key={m} className={walls === m ? 'active' : ''} onClick={() => setWalls(m)}>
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
        </div>
        <Canvas
          shadows
          camera={{ position: [cx + camDist * 0.6, camDist * 0.9, cz + camDist * 0.9], fov: 45, near: 0.05, far: 200 }}
          onPointerMissed={() => !dragging && setSelectedId(null)}
        >
          <color attach="background" args={['#f3f4f6']} />
          <hemisphereLight args={['#ffffff', '#8d877c', 0.9]} />
          <directionalLight
            position={[cx + 3, 10, cz + 5]}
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
          <OrbitControls ref={controls} makeDefault enabled={!dragging} target={[cx, 0, cz]} maxPolarAngle={Math.PI / 2 - 0.02} />

          {/* Floor + drag surface */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0, cz]} receiveShadow onPointerMove={onDragMove}>
            <planeGeometry args={[60, 60]} />
            <meshStandardMaterial color="#c9ccd1" roughness={1} />
          </mesh>
          {showPlan && <PlanImage project={project} />}
          {project.rooms.map((r) => <RoomFloor key={r.id} room={r} />)}
          {walls !== 'off' && (
            <Walls lines={project.lines} rooms={project.rooms} height={wallHeight} />
          )}
          {cabinets.map((c) => (
            <CabinetMesh key={c.id} c={c} selected={c.id === selectedId} onGrab={onGrab} />
          ))}
        </Canvas>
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
              <button onClick={() => edit((c) => void (c.rotation += Math.PI / 2))}>Rotate 90°</button>
              <button onClick={duplicate}>Duplicate</button>
              <button className="danger" onClick={remove}>Delete</button>
            </div>
          </section>
        ) : (
          <section>
            <h3>Selection</h3>
            <p className="muted">Click a cabinet to edit it, or add one from the left.</p>
            <p className="muted">{cabinets.length} cabinets in this plan.</p>
          </section>
        )}
      </aside>
    </div>
  )
}
