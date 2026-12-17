import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as g from '../model/geometry'
import { newId, ROOM_TYPES, type Project, type RoomType, type Vec2 } from '../model/types'
import { useStore } from '../state/store'
import { deleteImage, putImage } from '../storage/projects'
import { ROOM_COLORS } from './roomColors'
import { useBackground } from './useBackground'

type Tool = 'select' | 'wall' | 'room' | 'calibrate'
type Selection = { kind: 'wall' | 'room'; id: string } | null
type View = { tx: number; ty: number; s: number } // screen px = world mm * s + t

/** Reference to a movable point in the project. */
type PointRef = { kind: 'wall'; id: string; end: 'a' | 'b' } | { kind: 'room'; id: string; index: number }

const DEFAULT_PX_PER_MM = 0.1 // 1 image px = 10 mm until calibrated
const SNAP_PX = 12
const TOOL_KEYS: Record<string, Tool> = { v: 'select', w: 'wall', r: 'room', c: 'calibrate' }

function getPoint(p: Project, r: PointRef): Vec2 | undefined {
  if (r.kind === 'wall') return p.walls.find((w) => w.id === r.id)?.[r.end]
  return p.rooms.find((x) => x.id === r.id)?.polygon[r.index]
}
function setPoint(p: Project, r: PointRef, v: Vec2) {
  if (r.kind === 'wall') {
    const w = p.walls.find((w) => w.id === r.id)
    if (w) w[r.end] = v
  } else {
    const room = p.rooms.find((x) => x.id === r.id)
    if (room) room.polygon[r.index] = v
  }
}
function allPointRefs(p: Project): PointRef[] {
  return [
    ...p.walls.flatMap((w) => [
      { kind: 'wall', id: w.id, end: 'a' } as const,
      { kind: 'wall', id: w.id, end: 'b' } as const,
    ]),
    ...p.rooms.flatMap((r) => r.polygon.map((_, index) => ({ kind: 'room', id: r.id, index }) as const)),
  ]
}
const fmtLen = (mm: number) => `${(mm / 1000).toFixed(2)} m`

export function Editor2D({ extraSnapPoints = [] }: { extraSnapPoints?: Vec2[] }) {
  const { project, update, checkpoint, undo, redo } = useStore()
  const svgRef = useRef<SVGSVGElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [tool, setTool] = useState<Tool>('wall')
  const [view, setView] = useState<View>({ tx: 40, ty: 40, s: 0.08 })
  const [draft, setDraft] = useState<Vec2[]>([])
  const [cursor, setCursor] = useState<Vec2 | null>(null)
  const [selection, setSelection] = useState<Selection>(null)
  const [roomType, setRoomType] = useState<RoomType>('Living')
  const [thickness, setThickness] = useState(150)
  const [space, setSpace] = useState(false)
  const pan = useRef<{ x: number; y: number; view: View } | null>(null)
  const drag = useRef<{ refs: PointRef[]; anchor?: Vec2 } | null>(null)

  const bg = project.background
  const bgImg = useBackground(bg?.imageId)
  const pxPerMm = bg?.pxPerMm ?? DEFAULT_PX_PER_MM

  const toWorld = useCallback(
    (e: { clientX: number; clientY: number }): Vec2 => {
      const r = svgRef.current!.getBoundingClientRect()
      return { x: (e.clientX - r.left - view.tx) / view.s, y: (e.clientY - r.top - view.ty) / view.s }
    },
    [view],
  )

  const snapCandidates = () => {
    const exclude = new Set(drag.current?.refs.map((r) => JSON.stringify(r)))
    const pts = allPointRefs(project)
      .filter((r) => !exclude.has(JSON.stringify(r)))
      .map((r) => getPoint(project, r)!)
    return [...pts, ...draft, ...extraSnapPoints]
  }

  /** Snap to existing points, else to 45° from `from` with 10 mm length steps. */
  const snap = (raw: Vec2, from: Vec2 | undefined, free: boolean): Vec2 => {
      const hit = g.nearest(raw, snapCandidates(), SNAP_PX / view.s)
      if (hit) return hit
      if (!from || free) return raw
      const p = g.snapAngle(from, raw, 45)
      const len = Math.round(g.dist(from, p) / 10) * 10
      const d = g.dist(from, p) || 1
      return { x: from.x + ((p.x - from.x) / d) * len, y: from.y + ((p.y - from.y) / d) * len }
  }

  const fit = useCallback(() => {
    const pts: Vec2[] = [...project.walls.flatMap((w) => [w.a, w.b]), ...project.rooms.flatMap((r) => r.polygon)]
    if (bgImg && bg) {
      pts.push(bg.offset, { x: bg.offset.x + bgImg.w / pxPerMm, y: bg.offset.y + bgImg.h / pxPerMm })
    }
    const el = svgRef.current
    if (!pts.length || !el) return
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y)
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const { width, height } = el.getBoundingClientRect()
    const s = Math.min((width - 80) / (x1 - x0 || 1), (height - 80) / (y1 - y0 || 1))
    setView({ s, tx: (width - (x1 - x0) * s) / 2 - x0 * s, ty: (height - (y1 - y0) * s) / 2 - y0 * s })
  }, [project, bg, bgImg, pxPerMm])

  // Fit once when a background image first loads.
  const fittedFor = useRef<string | null>(null)
  useEffect(() => {
    if (bgImg && fittedFor.current !== bg?.imageId) {
      fittedFor.current = bg?.imageId ?? null
      fit()
    }
  }, [bgImg, bg?.imageId, fit])

  /* ---------------- actions ---------------- */

  const finishDraft = () => setDraft([])

  const addRoom = (polygon: Vec2[]) => {
    const id = newId()
    update((p) => {
      const n = p.rooms.filter((r) => r.type === roomType).length
      p.rooms.push({ id, type: roomType, name: n ? `${roomType} ${n + 1}` : roomType, polygon })
    })
    setSelection({ kind: 'room', id })
    setDraft([])
  }

  const calibrate = (a: Vec2, b: Vec2) => {
    const measured = g.dist(a, b)
    const input = prompt(`Real length of this line in mm (currently ${Math.round(measured)} mm):`, '3000')
    const real = Number(input)
    setDraft([])
    if (!input || !(real > 0) || measured === 0) return
    const k = real / measured
    update((p) => {
      const o = p.background?.offset ?? { x: 0, y: 0 }
      const scale = (v: Vec2) => ({ x: o.x + (v.x - o.x) * k, y: o.y + (v.y - o.y) * k })
      p.walls.forEach((w) => ((w.a = scale(w.a)), (w.b = scale(w.b))))
      p.rooms.forEach((r) => (r.polygon = r.polygon.map(scale)))
      if (p.background) p.background.pxPerMm = pxPerMm / k
    })
    setView((v) => ({ ...v, s: v.s / k }))
  }

  const deleteSelection = () => {
    if (!selection) return
    update((p) => {
      if (selection.kind === 'wall') p.walls = p.walls.filter((w) => w.id !== selection.id)
      else p.rooms = p.rooms.filter((r) => r.id !== selection.id)
    })
    setSelection(null)
  }

  const importImage = async (file: File) => {
    const imageId = await putImage(file)
    const old = project.background?.imageId
    update((p) => {
      p.background = { imageId, pxPerMm: null, offset: { x: 0, y: 0 }, opacity: 0.6 }
    })
    if (old) deleteImage(old)
  }

  /* ---------------- pointer & keys ---------------- */

  const hitTest = (w: Vec2): Selection => {
    const tol = 6 / view.s
    const wall = [...project.walls].reverse().find((x) => g.distToSegment(w, x.a, x.b) <= x.thickness / 2 + tol)
    if (wall) return { kind: 'wall', id: wall.id }
    const room = [...project.rooms].reverse().find((r) => g.pointInPolygon(w, r.polygon))
    return room ? { kind: 'room', id: room.id } : null
  }

  /** Handle points shown for the current selection. */
  const handles: { ref: PointRef; p: Vec2 }[] = useMemo(() => {
    if (!selection) return []
    if (selection.kind === 'wall') {
      const w = project.walls.find((x) => x.id === selection.id)
      return w
        ? (['a', 'b'] as const).map((end) => ({ ref: { kind: 'wall', id: w.id, end } as PointRef, p: w[end] }))
        : []
    }
    const r = project.rooms.find((x) => x.id === selection.id)
    return r ? r.polygon.map((p, index) => ({ ref: { kind: 'room', id: r.id, index } as PointRef, p })) : []
  }, [selection, project])

  const onPointerDown = (e: React.PointerEvent) => {
    svgRef.current?.setPointerCapture(e.pointerId)
    if (e.button === 1 || e.button === 2 || space) {
      pan.current = { x: e.clientX, y: e.clientY, view }
      return
    }
    if (e.button !== 0) return
    const raw = toWorld(e)
    const last = draft.at(-1)

    if (tool === 'select') {
      const tol = 8 / view.s
      const h = handles.find((h) => g.dist(h.p, raw) <= tol)
      if (h) {
        // Move every point coincident with the grabbed handle (keeps joints connected).
        const refs = allPointRefs(project).filter((r) => g.same(getPoint(project, r)!, h.p))
        let anchor: Vec2 | undefined
        if (h.ref.kind === 'wall') {
          const w = project.walls.find((x) => x.id === h.ref.id)!
          anchor = h.ref.end === 'a' ? w.b : w.a
        }
        checkpoint()
        drag.current = { refs, anchor }
        return
      }
      setSelection(hitTest(raw))
      return
    }

    const p = snap(raw, last, e.shiftKey)
    if (tool === 'wall') {
      if (last && !g.same(last, p)) {
        update((d) => void d.walls.push({ id: newId(), a: last, b: p, thickness }))
      }
      if (draft.length > 0 && g.same(p, draft[0])) return finishDraft() // closed loop
      setDraft([...draft, p])
    } else if (tool === 'room') {
      if (draft.length >= 3 && g.same(p, draft[0])) return addRoom(draft)
      setDraft([...draft, p])
    } else if (tool === 'calibrate') {
      if (last) calibrate(last, p)
      else setDraft([p])
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (pan.current) {
      const { x, y, view: v } = pan.current
      setView({ ...v, tx: v.tx + e.clientX - x, ty: v.ty + e.clientY - y })
      return
    }
    const raw = toWorld(e)
    if (drag.current) {
      const p = snap(raw, drag.current.anchor, e.shiftKey)
      const refs = drag.current.refs
      update((d) => refs.forEach((r) => setPoint(d, r, p)), { history: false })
      return
    }
    setCursor(tool === 'select' ? raw : snap(raw, draft.at(-1), e.shiftKey))
  }

  const onPointerUp = () => {
    pan.current = null
    drag.current = null
  }

  const onWheel = (e: React.WheelEvent) => {
    const r = svgRef.current!.getBoundingClientRect()
    const mx = e.clientX - r.left, my = e.clientY - r.top
    const k = Math.exp(-e.deltaY * 0.0015)
    setView((v) => {
      const s = Math.min(2, Math.max(0.005, v.s * k))
      const f = s / v.s
      return { s, tx: mx - (mx - v.tx) * f, ty: my - (my - v.ty) * f }
    })
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        return e.shiftKey ? redo() : undo()
      }
      if (mod && e.key.toLowerCase() === 'y') return e.preventDefault(), redo()
      if (mod) return
      if (e.key === ' ') return e.preventDefault(), setSpace(true)
      if (e.key === 'Escape' || e.key === 'Enter') {
        if (e.key === 'Enter' && tool === 'room' && draft.length >= 3) return addRoom(draft)
        return draft.length ? finishDraft() : setSelection(null)
      }
      if (e.key === 'Delete' || e.key === 'Backspace') return deleteSelection()
      const t = TOOL_KEYS[e.key.toLowerCase()]
      if (t) {
        setTool(t)
        setDraft([])
      }
    }
    const up = (e: KeyboardEvent) => e.key === ' ' && setSpace(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  })

  /* ---------------- render ---------------- */

  const px = 1 / view.s // one screen pixel in world mm
  const selWall = selection?.kind === 'wall' ? project.walls.find((w) => w.id === selection.id) : undefined
  const selRoom = selection?.kind === 'room' ? project.rooms.find((r) => r.id === selection.id) : undefined
  const last = draft.at(-1)
  const gridStep = view.s > 0.15 ? 100 : 1000

  return (
    <div className="editor2d">
      <div className="toolbar">
        {(['select', 'wall', 'room', 'calibrate'] as Tool[]).map((t) => (
          <button
            key={t}
            className={tool === t ? 'active' : ''}
            onClick={() => (setTool(t), setDraft([]))}
            title={`Shortcut: ${Object.keys(TOOL_KEYS).find((k) => TOOL_KEYS[k] === t)!.toUpperCase()}`}
          >
            {{ select: 'Select', wall: 'Wall', room: 'Room', calibrate: 'Calibrate' }[t]}
          </button>
        ))}
        <span className="sep" />
        <button onClick={undo}>Undo</button>
        <button onClick={redo}>Redo</button>
        <button onClick={fit}>Fit</button>
      </div>

      <svg
        ref={svgRef}
        className={`canvas tool-${tool}${space ? ' panning' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => setCursor(null)}
        onWheel={onWheel}
        onDoubleClick={() => tool === 'room' && draft.length >= 3 ? addRoom(draft) : finishDraft()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <defs>
          <pattern
            id="grid"
            width={gridStep * view.s}
            height={gridStep * view.s}
            patternUnits="userSpaceOnUse"
            x={view.tx}
            y={view.ty}
          >
            <path d={`M ${gridStep * view.s} 0 L 0 0 0 ${gridStep * view.s}`} fill="none" stroke="#e5e7eb" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" />
        <g transform={`translate(${view.tx} ${view.ty}) scale(${view.s})`}>
          {bgImg && bg && (
            <image
              href={bgImg.url}
              x={bg.offset.x}
              y={bg.offset.y}
              width={bgImg.w / pxPerMm}
              height={bgImg.h / pxPerMm}
              opacity={bg.opacity}
              style={{ pointerEvents: 'none' }}
            />
          )}

          {project.rooms.map((r) => {
            const c = g.polygonCentroid(r.polygon)
            return (
              <g key={r.id}>
                <polygon
                  points={r.polygon.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill={ROOM_COLORS[r.type]}
                  fillOpacity={0.45}
                  stroke={selRoom?.id === r.id ? 'var(--accent)' : 'none'}
                  strokeWidth={2 * px}
                />
                <text x={c.x} y={c.y} fontSize={12 * px} textAnchor="middle" className="label">
                  <tspan x={c.x}>{r.name}</tspan>
                  <tspan x={c.x} dy={14 * px} className="muted">
                    {(g.polygonArea(r.polygon) / 1e6).toFixed(1)} m²
                  </tspan>
                </text>
              </g>
            )
          })}

          {project.walls.map((w) => (
            <line
              key={w.id}
              x1={w.a.x}
              y1={w.a.y}
              x2={w.b.x}
              y2={w.b.y}
              stroke={selWall?.id === w.id ? '#0b5cad' : '#374151'}
              strokeOpacity={0.85}
              strokeWidth={w.thickness}
              strokeLinecap="square"
            />
          ))}

          {selWall && (
            <text
              x={(selWall.a.x + selWall.b.x) / 2}
              y={(selWall.a.y + selWall.b.y) / 2 - selWall.thickness / 2 - 6 * px}
              fontSize={12 * px}
              textAnchor="middle"
              className="dim"
            >
              {fmtLen(g.dist(selWall.a, selWall.b))}
            </text>
          )}

          {handles.map((h, i) => (
            <circle key={i} cx={h.p.x} cy={h.p.y} r={5 * px} className="handle" strokeWidth={1.5 * px} />
          ))}

          {extraSnapPoints.map((p, i) => (
            <circle key={`x${i}`} cx={p.x} cy={p.y} r={3 * px} fill="#e11d48" opacity={0.6} />
          ))}

          {/* Draft preview */}
          {draft.length > 0 && tool === 'room' && (
            <polygon
              points={[...draft, ...(cursor ? [cursor] : [])].map((p) => `${p.x},${p.y}`).join(' ')}
              fill={ROOM_COLORS[roomType]}
              fillOpacity={0.3}
              stroke="var(--accent)"
              strokeWidth={1.5 * px}
              strokeDasharray={`${4 * px} ${3 * px}`}
            />
          )}
          {draft.length > 0 && tool === 'wall' && (
            <polyline
              points={draft.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="#374151"
              strokeWidth={thickness}
              strokeOpacity={0.5}
            />
          )}
          {last && cursor && (
            <>
              <line
                x1={last.x}
                y1={last.y}
                x2={cursor.x}
                y2={cursor.y}
                stroke={tool === 'calibrate' ? '#e11d48' : 'var(--accent)'}
                strokeWidth={tool === 'wall' ? thickness : 2 * px}
                strokeOpacity={tool === 'wall' ? 0.35 : 1}
              />
              <text
                x={(last.x + cursor.x) / 2}
                y={(last.y + cursor.y) / 2 - 10 * px}
                fontSize={12 * px}
                textAnchor="middle"
                className="dim"
              >
                {fmtLen(g.dist(last, cursor))}
              </text>
            </>
          )}
          {draft.map((p, i) => (
            <circle key={`d${i}`} cx={p.x} cy={p.y} r={3 * px} fill="var(--accent)" />
          ))}
          {cursor && tool !== 'select' && (
            <circle cx={cursor.x} cy={cursor.y} r={4 * px} fill="none" stroke="var(--accent)" strokeWidth={1.5 * px} />
          )}
        </g>
      </svg>

      <aside className="sidebar">
        <section>
          <h3>Floor plan image</h3>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) importImage(f)
              e.target.value = ''
            }}
          />
          <div className="row">
            <button onClick={() => fileRef.current?.click()}>{bg ? 'Replace…' : 'Import image…'}</button>
            {bg && (
              <button
                className="danger"
                onClick={() => {
                  const id = bg.imageId
                  update((p) => void (p.background = null))
                  deleteImage(id)
                }}
              >
                Remove
              </button>
            )}
          </div>
          {bg && (
            <>
              <label>
                Opacity
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={bg.opacity}
                  onChange={(e) => update((p) => void (p.background!.opacity = +e.target.value), { history: false })}
                />
              </label>
              <p className={bg.pxPerMm ? 'muted' : 'warn'}>
                {bg.pxPerMm
                  ? `Calibrated: 1 m = ${Math.round(bg.pxPerMm * 1000)} px`
                  : 'Not calibrated. Use Calibrate (C): click both ends of a known length.'}
              </p>
            </>
          )}
        </section>

        <section>
          <h3>Flat</h3>
          <label>
            Ceiling height (mm)
            <input
              type="number"
              value={project.ceilingHeight}
              step={10}
              onChange={(e) => update((p) => void (p.ceilingHeight = +e.target.value))}
            />
          </label>
          <p className="muted">
            {project.rooms.length} rooms ·{' '}
            {(project.rooms.reduce((s, r) => s + g.polygonArea(r.polygon), 0) / 1e6).toFixed(1)} m² marked
          </p>
        </section>

        {tool === 'wall' && (
          <section>
            <h3>Wall tool</h3>
            <label>
              Thickness (mm)
              <input type="number" value={thickness} step={10} onChange={(e) => setThickness(+e.target.value)} />
            </label>
            <p className="muted">Click to place points. Snaps to 45° and existing corners; hold Shift for free angle. Esc or double-click ends.</p>
          </section>
        )}

        {tool === 'room' && (
          <section>
            <h3>Room tool</h3>
            <label>
              Room type
              <select value={roomType} onChange={(e) => setRoomType(e.target.value as RoomType)}>
                {ROOM_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <p className="muted">Click the room's corners. Click the first point, double-click or press Enter to close.</p>
          </section>
        )}

        {selWall && (
          <section>
            <h3>Wall</h3>
            <p>Length: {fmtLen(g.dist(selWall.a, selWall.b))}</p>
            <label>
              Thickness (mm)
              <input
                type="number"
                step={10}
                value={selWall.thickness}
                onChange={(e) =>
                  update((p) => void (p.walls.find((w) => w.id === selWall.id)!.thickness = +e.target.value))
                }
              />
            </label>
            <button className="danger" onClick={deleteSelection}>Delete wall</button>
          </section>
        )}

        {selRoom && (
          <section>
            <h3>Room</h3>
            <label>
              Name
              <input
                value={selRoom.name}
                onChange={(e) => update((p) => void (p.rooms.find((r) => r.id === selRoom.id)!.name = e.target.value))}
              />
            </label>
            <label>
              Type
              <select
                value={selRoom.type}
                onChange={(e) =>
                  update((p) => void (p.rooms.find((r) => r.id === selRoom.id)!.type = e.target.value as RoomType))
                }
              >
                {ROOM_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <p>Area: {(g.polygonArea(selRoom.polygon) / 1e6).toFixed(2)} m²</p>
            <button className="danger" onClick={deleteSelection}>Delete room</button>
          </section>
        )}

        <section className="help muted">
          V select · W wall · R room · C calibrate · Space-drag / right-drag pan · wheel zoom · Del delete · Ctrl+Z undo
        </section>
      </aside>
    </div>
  )
}
