import { Html } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import {
  CATEGORIES,
  columns,
  frontPanels,
  isCorner,
  PANEL,
  WORKTOP_THICKNESS,
  type Cabinet,
  type Fitting,
  type FrontPanel,
  type WorktopRun,
} from '../model/catalog'
import { pointInPolygon } from '../model/geometry'
import { footprint } from '../model/placement'
import type { PlacedItem } from '../model/types'

const MM = 1 / 1000
const GAP = 3
const BACK = 8
const METAL = { color: '#8a8d91', metalness: 0.6, roughness: 0.3 }
const noRaycast = () => null

type Grab = (e: ThreeEvent<PointerEvent>, item: PlacedItem) => void

/** A box given in mm: centre and size. */
function Box({ at, size, color, rough = 0.7, ...rest }: { at: [number, number, number]; size: [number, number, number]; color: string; rough?: number; castShadow?: boolean; receiveShadow?: boolean }) {
  return (
    <mesh position={at.map((v) => v * MM) as [number, number, number]} {...rest}>
      <boxGeometry args={size.map((v) => Math.max(v, 0.1) * MM) as [number, number, number]} />
      <meshStandardMaterial color={color} roughness={rough} />
    </mesh>
  )
}

function Outline({ w, h, d, y = 0 }: { w: number; h: number; d: number; y?: number }) {
  const geom = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(w * MM, h * MM, d * MM)), [w, h, d])
  return (
    <lineSegments geometry={geom} position={[0, (y + h / 2) * MM, 0]} raycast={noRaycast}>
      <lineBasicMaterial color="#0b5cad" />
    </lineSegments>
  )
}

/** Height of door handles in the cabinet's own space: near the worktop for base units, near the bottom for wall units. */
function handleY(c: Cabinet, f: FrontPanel) {
  const { category } = c.props
  const top = f.y + f.h, len = Math.min(200, f.h * 0.25)
  if (category === 'wall' || category === 'wallcorner' || (category === 'besta' && c.elevation > 900)) return f.y + 50 + len / 2
  if (f.h > 900) return Math.min(Math.max(1000 - c.elevation, f.y + 150), top - 150)
  return top - 60 - len / 2
}

function Handle({ c, f, local }: { c: Cabinet; f: FrontPanel; local: { x: number; y: number } }) {
  const style = c.props.handle
  if (style === 'none' || f.kind === 'oven') return null
  const z = (PANEL / 2 + 12) * MM
  if (style === 'knob')
    return (
      <mesh position={[local.x * MM, local.y * MM, z]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[12 * MM, 12 * MM, 24 * MM, 16]} />
        <meshStandardMaterial {...METAL} />
      </mesh>
    )
  const horizontal = f.kind === 'drawer'
  const len = horizontal ? Math.min(f.w * 0.5, 320) : Math.min(200, f.h * 0.25)
  return (
    <mesh position={[local.x * MM, local.y * MM, z]}>
      <boxGeometry args={[(horizontal ? len : 12) * MM, (horizontal ? 12 : len) * MM, 20 * MM]} />
      <meshStandardMaterial {...METAL} />
    </mesh>
  )
}

/** One door or drawer front, drawn at z = 0 facing +z, with x/y in the cabinet's own space. */
function Front({ c, f }: { c: Cabinet; f: FrontPanel }) {
  const w = f.w - 2 * GAP, h = f.h - 2 * GAP
  const cy = f.y + f.h / 2
  const color = c.props.frontColor
  let body
  if (f.kind === 'glass') {
    const rail = 60
    body = (
      <>
        <Box at={[f.x, cy + h / 2 - rail / 2, 0]} size={[w, rail, PANEL]} color={color} rough={0.5} />
        <Box at={[f.x, cy - h / 2 + rail / 2, 0]} size={[w, rail, PANEL]} color={color} rough={0.5} />
        <Box at={[f.x - w / 2 + rail / 2, cy, 0]} size={[rail, h, PANEL]} color={color} rough={0.5} />
        <Box at={[f.x + w / 2 - rail / 2, cy, 0]} size={[rail, h, PANEL]} color={color} rough={0.5} />
        <mesh position={[f.x * MM, cy * MM, 0]}>
          <boxGeometry args={[(w - 2 * rail) * MM, (h - 2 * rail) * MM, 4 * MM]} />
          <meshStandardMaterial color="#cfe3ea" transparent opacity={0.35} roughness={0.05} />
        </mesh>
      </>
    )
  } else if (f.kind === 'oven') {
    body = (
      <>
        <Box at={[f.x, cy - 40, 0]} size={[w, h - 80, PANEL]} color="#1d1f22" rough={0.15} />
        <Box at={[f.x, cy + h / 2 - 40, 0]} size={[w, 80, PANEL]} color="#9aa0a6" rough={0.3} />
        <mesh position={[f.x * MM, (cy + h / 2 - 120) * MM, (PANEL / 2 + 12) * MM]}>
          <boxGeometry args={[(w * 0.7) * MM, 14 * MM, 20 * MM]} />
          <meshStandardMaterial {...METAL} />
        </mesh>
      </>
    )
  } else {
    body = <Box at={[f.x, cy, 0]} size={[w, h, PANEL]} color={color} rough={0.5} castShadow />
  }
  const hx = f.kind === 'drawer' ? f.x : f.hinge === 'left' ? f.x + w / 2 - 40 : f.x - w / 2 + 40
  const hy = f.kind === 'drawer' ? f.y + f.h - 50 : handleY(c, f)
  return (
    <>
      {body}
      <Handle c={c} f={f} local={{ x: hx, y: hy }} />
    </>
  )
}

/** Shelves, drawers and rails inside one bay of a cabinet. */
function FittingMesh({ fit, x, iw, d }: { fit: Fitting; x: number; iw: number; d: number }) {
  const y = PANEL + fit.y
  const z = BACK / 2
  const depth = d - BACK - 20
  switch (fit.type) {
    case 'shelf':
      return <Box at={[x, y + 9, z]} size={[iw - 4, 18, depth]} color="#efede8" />
    case 'drawer':
      return (
        <>
          <Box at={[x, y + 6, z]} size={[iw - 12, 12, depth - 20]} color="#e6e3dd" />
          <Box at={[x, y + 75, z + (depth - 20) / 2]} size={[iw - 12, 150, 16]} color="#d9d6d0" />
          <Box at={[x, y + 60, z - (depth - 20) / 2]} size={[iw - 12, 120, 12]} color="#e6e3dd" />
          <Box at={[x - (iw - 12) / 2 + 6, y + 60, z]} size={[12, 120, depth - 20]} color="#e6e3dd" />
          <Box at={[x + (iw - 12) / 2 - 6, y + 60, z]} size={[12, 120, depth - 20]} color="#e6e3dd" />
        </>
      )
    case 'rail':
      return (
        <mesh position={[x * MM, (y + 15) * MM, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[12 * MM, 12 * MM, (iw - 4) * MM, 12]} />
          <meshStandardMaterial {...METAL} />
        </mesh>
      )
    case 'shoe':
      return (
        <group position={[x * MM, (y + 60) * MM, z * MM]} rotation={[0.35, 0, 0]}>
          <Box at={[0, 0, 0]} size={[iw - 8, 12, depth - 40]} color="#e6e3dd" />
          <Box at={[0, 20, (depth - 40) / 2]} size={[iw - 8, 30, 10]} color="#9aa0a6" />
        </group>
      )
    case 'basket':
      return (
        <mesh position={[x * MM, (y + 80) * MM, z * MM]}>
          <boxGeometry args={[(iw - 12) * MM, 160 * MM, (depth - 20) * MM, 8, 3, 6]} />
          <meshStandardMaterial color="#9aa0a6" wireframe />
        </mesh>
      )
  }
}

function StraightCabinet({ c, showFronts }: { c: Cabinet; showFronts: boolean }) {
  const { w, h, d } = c.size
  const def = CATEGORIES[c.props.category]
  const col = c.props.color
  const cols = columns(c)
  return (
    <>
      {/* Carcass: sides, top, bottom, back and dividers, so the inside is visible with fronts hidden. */}
      <Box at={[-w / 2 + PANEL / 2, h / 2, 0]} size={[PANEL, h, d]} color={col} castShadow receiveShadow />
      <Box at={[w / 2 - PANEL / 2, h / 2, 0]} size={[PANEL, h, d]} color={col} castShadow receiveShadow />
      <Box at={[0, PANEL / 2, 0]} size={[w - 2 * PANEL, PANEL, d]} color={col} receiveShadow />
      <Box at={[0, h - PANEL / 2, 0]} size={[w - 2 * PANEL, PANEL, d]} color={col} castShadow receiveShadow />
      <Box at={[0, h / 2, -d / 2 + BACK / 2]} size={[w - 2 * PANEL, h - 2 * PANEL, BACK]} color="#dedbd5" receiveShadow />
      {cols.slice(1).map((k, i) => (
        <Box key={i} at={[k.x - k.w / 2, h / 2, 0]} size={[PANEL, h - 2 * PANEL, d]} color={col} />
      ))}
      {cols.map((k, i) =>
        (c.props.fittings ?? []).map((fit) => <FittingMesh key={`${i}${fit.id}`} fit={fit} x={k.x} iw={k.w - 2 * PANEL} d={d} />),
      )}
      {showFronts && (
        <group position={[0, 0, (d / 2 + PANEL / 2) * MM]}>
          {frontPanels(c).map((f, i) => <Front key={i} c={c} f={f} />)}
        </group>
      )}
      {def.plinth && c.elevation > 0 && <Box at={[0, -c.elevation / 2, d / 2 - 40]} size={[w, c.elevation, PANEL]} color={c.props.frontColor} rough={0.6} />}
      {c.props.category === 'besta' && c.elevation > 0 && c.elevation <= 200 &&
        [-1, 1].flatMap((sx) => [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[(sx * (w / 2 - 40)) * MM, (-c.elevation / 2) * MM, (sz * (d / 2 - 40)) * MM]}>
            <cylinderGeometry args={[15 * MM, 12 * MM, c.elevation * MM, 12]} />
            <meshStandardMaterial {...METAL} />
          </mesh>
        )))}
    </>
  )
}

/** L-shaped corner unit: one arm along the back wall and one along the side wall. */
function CornerCabinet({ c, showFronts }: { c: Cabinet; showFronts: boolean }) {
  const def = CATEGORIES[c.props.category]
  const S = c.size.w, h = c.size.h, a = def.arm!
  const s = c.props.hinge === 'left' ? -1 : 1 // side of the second arm
  const col = c.props.color
  const open = S - a // exposed length of each arm
  const armX = s * (S / 2 - a / 2)
  const front = { kind: c.props.front === 'glass' ? 'glass' : 'door', y: 0, w: open, h } as const
  const T = WORKTOP_THICKNESS, deep = a + PANEL + c.props.overhang
  return (
    <>
      <Box at={[0, h / 2, -S / 2 + a / 2]} size={[S, h, a]} color={col} castShadow receiveShadow />
      <Box at={[armX, h / 2, a / 2]} size={[a, h, S - a]} color={col} castShadow receiveShadow />
      {showFronts && (
        <>
          <group position={[(-s * a / 2) * MM, 0, (-S / 2 + a + PANEL / 2) * MM]}>
            <Front c={c} f={{ ...front, x: 0, hinge: s > 0 ? 'left' : 'right' }} />
          </group>
          <group position={[(s * (S / 2 - a - PANEL / 2)) * MM, 0, (a / 2) * MM]} rotation={[0, -s * Math.PI / 2, 0]}>
            <Front c={c} f={{ ...front, x: 0, hinge: s > 0 ? 'left' : 'right' }} />
          </group>
        </>
      )}
      {def.plinth && c.elevation > 0 && (
        <>
          <Box at={[-s * a / 2, -c.elevation / 2, -S / 2 + a - 40]} size={[open, c.elevation, PANEL]} color={c.props.frontColor} />
          <Box at={[s * (S / 2 - a + 40), -c.elevation / 2, a / 2]} size={[PANEL, c.elevation, open]} color={c.props.frontColor} />
        </>
      )}
      {c.props.worktop && (
        <>
          <Box at={[0, h + T / 2, -S / 2 + deep / 2]} size={[S, T, deep]} color={c.props.worktopColor} rough={0.5} castShadow />
          <Box at={[s * (S / 2 - deep / 2), h + T / 2, (deep + (S - deep) / 2) - S / 2 + 0]} size={[deep, T, S - deep]} color={c.props.worktopColor} rough={0.5} castShadow />
        </>
      )}
    </>
  )
}

const APPLIANCE_LABEL = { washer: 'Washer space', dishwasher: 'Dishwasher space', fridge: 'Fridge space', other: 'Appliance space' }

export function CabinetMesh({ c, selected, showFronts, onGrab }: { c: Cabinet; selected: boolean; showFronts: boolean; onGrab: Grab }) {
  const { w, h, d } = c.size
  const cat = c.props.category
  let body
  if (cat === 'gap') {
    body = <GapBody c={c} selected={selected} />
  } else if (cat === 'panel') {
    body = <Box at={[0, h / 2, 0]} size={[w, h, d]} color={c.props.frontColor} rough={0.6} castShadow receiveShadow />
  } else if (isCorner(c)) {
    body = <CornerCabinet c={c} showFronts={showFronts} />
  } else {
    body = <StraightCabinet c={c} showFronts={showFronts || c.props.front === 'open'} />
  }
  return (
    <group position={[c.position.x * MM, c.elevation * MM, c.position.y * MM]} rotation={[0, -c.rotation, 0]} onPointerDown={(e) => onGrab(e, c)}>
      {body}
      {selected && <Outline w={w + 4} h={h + 4} d={d + 4} y={-2} />}
    </group>
  )
}

/** An appliance space: a faint box to fill with an appliance from the Furniture tab. */
function GapBody({ c, selected }: { c: Cabinet; selected: boolean }) {
  const { w, h, d } = c.size
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(w * MM, h * MM, d * MM)), [w, h, d])
  return (
    <>
      <mesh position={[0, (h / 2) * MM, 0]}>
        <boxGeometry args={[w * MM, h * MM, d * MM]} />
        <meshBasicMaterial color="#2f7dd1" transparent opacity={selected ? 0.12 : 0.06} depthWrite={false} />
      </mesh>
      <lineSegments geometry={edges} position={[0, (h / 2) * MM, 0]} raycast={noRaycast}>
        <lineBasicMaterial color="#7aa7d9" />
      </lineSegments>
      {selected && (
        <Html center position={[0, (h / 2) * MM, 0]} className="gap-label">
          {APPLIANCE_LABEL[c.props.appliance ?? 'other']}
        </Html>
      )}
    </>
  )
}

/** One continuous worktop slab per run of touching base cabinets. Clicking it picks the cabinet underneath. */
export function WorktopRuns({ runs, cabinets, onGrab }: { runs: WorktopRun[]; cabinets: Cabinet[]; onGrab: Grab }) {
  return (
    <>
      {runs.map((r) => (
        <mesh
          key={r.key}
          position={[r.position.x * MM, (r.bottom + WORKTOP_THICKNESS / 2) * MM, r.position.y * MM]}
          rotation={[0, -r.rotation, 0]}
          castShadow
          receiveShadow
          onPointerDown={(e) => {
            const p = { x: e.point.x / MM, y: e.point.z / MM }
            const inRun = cabinets.filter((c) => r.ids.includes(c.id))
            const hit = inRun.find((c) => pointInPolygon(p, footprint(c))) ?? inRun[0]
            if (hit) onGrab(e, hit)
          }}
        >
          <boxGeometry args={[r.length * MM, WORKTOP_THICKNESS * MM, r.depth * MM]} />
          <meshStandardMaterial color={r.color} roughness={0.45} />
        </mesh>
      ))}
    </>
  )
}
