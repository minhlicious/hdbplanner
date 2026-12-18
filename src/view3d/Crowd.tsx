import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CASH_PER_BUNDLE, CROWD, type CrowdCounts, type CrowdKind, type CrowdLayout, type Spot } from '../model/crowd'

const MM = 1 / 1000
/** Above this many of a kind, skip the idle sway to keep the frame rate up. */
const ANIMATE_MAX = 3000

/** A box in mm: size w (x, forward) × h (up) × d (z, sideways), centred at x, y, z, tilted about z. */
function box(w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0) {
  const g = new THREE.BoxGeometry(w * MM, h * MM, d * MM)
  if (tilt) g.rotateZ(tilt)
  g.translate(x * MM, y * MM, z * MM)
  return g
}
const merge = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs)!

interface Part {
  geom: THREE.BufferGeometry
  palette: string[]
}

/** Low-poly models built from boxes, one instanced mesh per colour part. */
function buildParts(kind: CrowdKind): Part[] {
  if (kind === 'horse') {
    const legs = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => box(140, 800, 140, sx * 560, 470, sz * 170)))
    return [
      {
        geom: merge([box(1500, 620, 560, 0, 1170, 0), ...legs, box(320, 760, 260, 830, 1530, 0, -0.6), box(560, 260, 230, 1100, 1830, 0, -0.35), box(90, 160, 60, 960, 2010, 70), box(90, 160, 60, 960, 2010, -70)]),
        palette: ['#8b5a2b', '#6b4226', '#a0522d', '#3b2a1e', '#c9a27a', '#f2efe9', '#5c3a1e'],
      },
      {
        geom: merge([box(110, 700, 80, 700, 1640, 0, -0.6), box(120, 700, 120, -820, 1000, 0, 0.35), ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => box(160, 90, 160, sx * 560, 45, sz * 170)))]),
        palette: ['#1f1a17', '#2b211b', '#e8e0d0'],
      },
    ]
  }
  if (kind === 'human') {
    return [
      { geom: merge([box(220, 580, 380, 0, 1150, 0), box(100, 560, 100, 0, 1140, 250), box(100, 560, 100, 0, 1140, -250)]), palette: ['#d94a4a', '#3c78d8', '#f2c14e', '#4caf50', '#ffffff', '#8e44ad', '#ff8c42', '#222222', '#20b2aa'] },
      { geom: merge([box(160, 860, 150, 0, 430, 90), box(160, 860, 150, 0, 430, -90)]), palette: ['#2d3a55', '#1f1f1f', '#8b7d6b', '#4a5568', '#3b5b8c'] },
      { geom: merge([box(200, 240, 190, 0, 1580, 0), box(90, 90, 90, 0, 820, 250), box(90, 90, 90, 0, 820, -250)]), palette: ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'] },
      { geom: box(215, 70, 205, -10, 1730, 0), palette: ['#1b1b1b', '#4b3621', '#a0522d', '#d4b483', '#888888'] },
    ]
  }
  return [
    { geom: box(156, 11, 66, 0, 6, 0), palette: ['#4f7fbf', '#5a8ccc', '#4673ad'] },
    { geom: box(30, 13, 70, 0, 6, 0), palette: ['#f4e7c5'] },
  ]
}

const tmp = new THREE.Object3D()
const col = new THREE.Color()

function setMatrices(meshes: (THREE.InstancedMesh | null)[], spots: Spot[], t: number, animate: boolean) {
  spots.forEach((s, i) => {
    const sway = animate ? Math.sin(t * 0.8 + i * 1.7) * 0.12 : 0
    const bob = animate ? Math.max(0, Math.sin(t * 1.3 + i * 2.3)) * 0.01 : 0
    tmp.position.set(s.x * MM, s.z * MM + 0.003 + bob, s.y * MM)
    tmp.rotation.set(0, -(s.yaw + sway), 0)
    tmp.updateMatrix()
    for (const m of meshes) m?.setMatrixAt(i, tmp.matrix)
  })
  for (const m of meshes) if (m) m.instanceMatrix.needsUpdate = true
}

function Kind({ kind, spots }: { kind: CrowdKind; spots: Spot[] }) {
  const parts = useMemo(() => buildParts(kind), [kind])
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([])
  const n = spots.length
  const animate = kind !== 'cash' && n <= ANIMATE_MAX

  useLayoutEffect(() => {
    setMatrices(meshes.current, spots, performance.now() / 1000, false)
    meshes.current.forEach((m, p) => {
      if (!m) return
      const pal = parts[p].palette
      for (let i = 0; i < n; i++) m.setColorAt(i, col.set(pal[(i * 7 + p * 3 + ((i * 2654435761) >>> 28)) % pal.length]))
      if (m.instanceColor) m.instanceColor.needsUpdate = true
      m.computeBoundingSphere()
    })
  }, [spots, parts, n])

  useFrame(({ clock }) => {
    if (animate) setMatrices(meshes.current, spots, clock.elapsedTime, true)
  })

  if (!n) return null
  return (
    <>
      {parts.map((p, i) => (
        <instancedMesh
          key={`${i}-${n}`}
          ref={(m) => void (meshes.current[i] = m)}
          args={[p.geom, undefined, n]}
          castShadow={kind !== 'cash'}
          receiveShadow
          frustumCulled={false}
        >
          <meshStandardMaterial roughness={kind === 'cash' ? 0.6 : 0.85} />
        </instancedMesh>
      ))}
    </>
  )
}

/** The horses, people and cash inside the 3D scene. */
export function CrowdScene({ layout }: { layout: CrowdLayout }) {
  return (
    <>
      {CROWD.map((d) => (
        <Kind key={d.kind} kind={d.kind} spots={layout.spots[d.kind]} />
      ))}
    </>
  )
}

const MAX = 50000
const STEP: CrowdCounts = { horse: 1, human: 1, cash: 10 }
const ICON: Record<CrowdKind, string> = { horse: '🐎', human: '🧍', cash: '💵' }

/** Floating panel in Present mode to pick how many of each to pack in. */
export function CrowdPanel({ counts, setCounts, room, onShuffle, onClose, dropKind, setDropKind, dropped, onClearDrops }: {
  counts: CrowdCounts
  setCounts: (c: CrowdCounts) => void
  room: CrowdCounts
  onShuffle: () => void
  onClose: () => void
  dropKind: CrowdKind | null
  setDropKind: (k: CrowdKind | null) => void
  dropped: number
  onClearDrops: () => void
}) {
  const set = (k: CrowdKind, v: number) => setCounts({ ...counts, [k]: Math.max(0, Math.min(MAX, Math.round(v) || 0)) })
  return (
    <div className="crowd-panel" role="dialog" aria-label="Add horses, people and cash">
      <div className="crowd-head">
        <strong>How many fit?</strong>
        <button className="icon" onClick={onClose} aria-label="Close">✕</button>
      </div>
      {CROWD.map((d) => (
        <div key={d.kind} className="crowd-row">
          <button
            className={`crowd-name${dropKind === d.kind ? ' active' : ''}`}
            onClick={() => setDropKind(dropKind === d.kind ? null : d.kind)}
            title="Pick, then tap the flat to drop one. Hold to rain them."
            aria-pressed={dropKind === d.kind}
          >
            {ICON[d.kind]} {d.name}
          </button>
          <button onClick={() => set(d.kind, counts[d.kind] - STEP[d.kind])} aria-label={`Fewer ${d.name}`}>−</button>
          <input type="number" min={0} max={MAX} value={counts[d.kind]} onChange={(e) => set(d.kind, +e.target.value)} aria-label={d.name} />
          <button onClick={() => set(d.kind, counts[d.kind] + STEP[d.kind])} aria-label={`More ${d.name}`}>+</button>
          <button onClick={() => set(d.kind, counts[d.kind] + room[d.kind])} disabled={!room[d.kind]} title="Fill the free floor">Fill</button>
          <button onClick={() => set(d.kind, Math.max(1, counts[d.kind] * 2))} title="Double it">×2</button>
          <span className="crowd-note muted small">
            {room[d.kind] ? `${room[d.kind].toLocaleString()} more fit` : counts[d.kind] ? 'Floor full, extras pile on top' : 'No floor'}
            {d.kind === 'cash' && counts.cash > 0 && ` · S$${(counts.cash * CASH_PER_BUNDLE).toLocaleString()}`}
          </span>
        </div>
      ))}
      <p className="crowd-drop small">
        {dropKind
          ? `Tap the flat to drop ${dropKind === 'cash' ? 'cash' : `a ${dropKind}`}. Hold to make it rain.`
          : 'Pick Horses, People or Cash, then tap the flat to drop them in.'}
        {dropped > 0 && ` ${dropped.toLocaleString()} dropped.`}
      </p>
      <div className="row">
        <button onClick={onShuffle}>Reshuffle</button>
        <button onClick={() => { setCounts({ horse: 0, human: 0, cash: 0 }); onClearDrops() }}>Clear</button>
      </div>
      <p className="muted small">Cash comes in bundles of 100 S$50 notes. Everything clears when you leave Present.</p>
    </div>
  )
}
