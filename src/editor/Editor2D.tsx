import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as g from '../model/geometry'
import { newId, ROOM_TYPES, type LayerFlags, type Project, type RoomType, type Vec2 } from '../model/types'
import { useStore } from '../state/store'
import { deleteImage, putImage } from '../storage/projects'
import { isCabinet } from '../model/catalog'
import { isFurniture, planOutline } from '../model/furniture'
import { footprint } from '../model/placement'
import { ROOM_COLORS } from './roomColors'
import { Panel } from '../ui/Panel'
import { Kbd } from '../ui/Kbd'
import { OpeningSymbol } from './OpeningSymbol'
import {
  createOpening,
  cutLinesForDoor,
  DOOR_TYPES,
  openingRect,
  WINDOW_TYPES,
  type DoorType,
  type WindowType,
} from '../model/openings'
import { roomFromLines } from '../model/roomFromLines'
import { useBackground } from './useBackground'
import { useDetector } from './useDetector'
import { getSetting, setSetting } from '../storage/settings'
import { LAYER_VIEW, pickable, visible } from '../model/layers'
import { LayersList } from '../ui/LayersPanel'
import { useUi } from '../state/ui'

type Tool = 'select' | 'line' | 'room' | 'door' | 'window' | 'calibrate'
type Selection = { kind: 'line' | 'room' | 'opening'; id: string } | null
type View = { tx: number; ty: number; s: number } // screen px = world mm * s + t

/** Reference to a movable point in the project. */
type PointRef = { kind: 'line'; id: string; end: 'a' | 'b' } | { kind: 'room'; id: string; index: number }

const DEFAULT_PX_PER_MM = 0.1 // 1 image px = 10 mm until calibrated
const SNAP_PX = 12
const TOOL_KEYS: Record<string, Tool> = { v: 'select', l: 'line', r: 'room', d: 'door', w: 'window', c: 'calibrate' }
const TOOL_LABELS: Record<Tool, string> = { select: 'Select', line: 'Line', room: 'Room', door: 'Door', window: 'Window', calibrate: 'Calibrate' }
const toolKey = (t: Tool) => Object.keys(TOOL_KEYS).find((k) => TOOL_KEYS[k] === t)!.toUpperCase()

function getPoint(p: Project, r: PointRef): Vec2 | undefined {
  if (r.kind === 'line') return p.lines.find((w) => w.id === r.id)?.[r.end]
  return p.rooms.find((x) => x.id === r.id)?.polygon[r.index]
}
function setPoint(p: Project, r: PointRef, v: Vec2) {
  if (r.kind === 'line') {
    const w = p.lines.find((w) => w.id === r.id)
    if (w) w[r.end] = v
  } else {
    const room = p.rooms.find((x) => x.id === r.id)
    if (room) room.polygon[r.index] = v
  }
}
/** Every line end and room corner, optionally only of lines and rooms that pass `keep`. */
function allPointRefs(p: Project, keep: (x: LayerFlags) => boolean = () => true): PointRef[] {
  return [
    ...p.lines.filter(keep).flatMap((w) => [
      { kind: 'line', id: w.id, end: 'a' } as const,
      { kind: 'line', id: w.id, end: 'b' } as const,
    ]),
    ...p.rooms.filter(keep).flatMap((r) => r.polygon.map((_, index) => ({ kind: 'room', id: r.id, index }) as const)),
  ]
}
const fmtLen = (mm: number) => `${(mm / 1000).toFixed(2)} m`

export function Editor2D() {
  const { project, update, checkpoint, undo, redo } = useStore()
  const svgRef = useRef<SVGSVGElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [tool, setTool] = useState<Tool>('line')
  const [view, setView] = useState<View>({ tx: 40, ty: 40, s: 0.08 })
  const [draft, setDraft] = useState<Vec2[]>([])
  const [cursor, setCursor] = useState<Vec2 | null>(null)
  const [selection, setSelection] = useState<Selection>(null)
  const selectedFlags: LayerFlags | undefined = selection
    ? (selection.kind === 'line' ? project.lines : selection.kind === 'room' ? project.rooms : project.openings).find((x) => x.id === selection.id)
    : undefined
  const visibleLines = project.lines.filter(visible)
  // Select whatever the layers panel picked while 3D was showing.
  const focus = useUi((u) => u.focus)
  useEffect(() => {
    if (!focus || LAYER_VIEW[focus.kind] !== '2d') return
    setTool('select')
    setSelection({ kind: focus.kind as 'line' | 'room' | 'opening', id: focus.id })
    useUi.getState().focusOn(null)
  }, [focus])
  const [roomType, setRoomType] = useState<RoomType>('Living')
  const [doorType, setDoorType] = useState<DoorType>('single')
  const [windowType, setWindowType] = useState<WindowType>('casement')
  const [roomFromImage, setRoomFromImage] = useState(false)
  const [space, setSpace] = useState(false)
  const [freeAngle, setFreeAngle] = useState(false) // touch stand-in for holding Shift
  const [snapOn, setSnapOn] = useState(() => getSetting('hdbp:snap') !== 'off')
  const [lineWidth, setLineWidth] = useState(() => Number(getSetting('hdbp:lineWidth')) || 4)
  const toggleSnap = () =>
    setSnapOn((v) => {
      setSetting('hdbp:snap', v ? 'off' : 'on')
      return !v
    })
  const zoomBy = (k: number) => {
    const r = svgRef.current!.getBoundingClientRect()
    const mx = r.width / 2, my = r.height / 2
    setView((v) => {
      const s = Math.min(2, Math.max(0.005, v.s * k))
      const f = s / v.s
      return { s, tx: mx - (mx - v.tx) * f, ty: my - (my - v.ty) * f }
    })
  }
  const pan = useRef<{ x: number; y: number; view: View } | null>(null)
  const drag = useRef<{ refs: PointRef[]; anchor?: Vec2 } | null>(null)

  const bg = project.background
  const bgImg = useBackground(bg?.imageId)
  const pxPerMm = bg?.pxPerMm ?? DEFAULT_PX_PER_MM

  /* ---------- auto-detect ---------- */
  const [minWallPx, setMinWallPx] = useState(4)
  const [doorMm, setDoorMm] = useState(1000)
  const [autoRoom, setAutoRoom] = useState(true)
  const [detected, setDetected] = useState<Vec2[][]>([]) // image px
  const [detectMsg, setDetectMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const { detector, status } = useDetector(bgImg?.url, minWallPx)
  const offset = bg?.offset ?? { x: 0, y: 0 }
  const toWorldFromPx = (p: Vec2): Vec2 => ({ x: offset.x + p.x / pxPerMm, y: offset.y + p.y / pxPerMm })
  const toPx = (p: Vec2): Vec2 => ({ x: (p.x - offset.x) * pxPerMm, y: (p.y - offset.y) * pxPerMm })
  const detectedWorld = detected.map((l) => l.map(toWorldFromPx))
  const extraSnapPoints = detectedWorld.flat()
  useEffect(() => setDetected([]), [bg?.imageId, minWallPx])

  const runDetect = async () => {
    if (!detector) return
    setBusy(true)
    try {
      const loops = await detector.detect()
      setDetected(loops)
      setDetectMsg(`Found ${loops.reduce((s, l) => s + l.length, 0)} wall edges. Corners are now snap points.`)
    } catch (e) {
      setDetectMsg(String(e))
    } finally {
      setBusy(false)
    }
  }

  const acceptDetected = () => {
    update((p) => {
      for (const loop of detectedWorld)
        loop.forEach((a, i) => p.lines.push({ id: newId(), a, b: loop[(i + 1) % loop.length] }))
    })
    setDetected([])
    setDetectMsg('Added detected edges as lines.')
  }

  const fillRoomAt = async (world: Vec2) => {
    if (!detector) return
    setBusy(true)
    try {
      const r = await detector.room(toPx(world), doorMm * pxPerMm)
      if ('error' in r) return setDetectMsg(r.error)
      addRoom(r.polygon.map(toWorldFromPx))
      setDetectMsg(r.leaked ? 'Room touched the image edge, the outline may have leaked outside. Check it.' : '')
    } finally {
      setBusy(false)
    }
  }

  const toWorld = useCallback(
    (e: { clientX: number; clientY: number }): Vec2 => {
      const r = svgRef.current!.getBoundingClientRect()
      return { x: (e.clientX - r.left - view.tx) / view.s, y: (e.clientY - r.top - view.ty) / view.s }
    },
    [view],
  )

  const snapCandidates = () => {
    const exclude = new Set(drag.current?.refs.map((r) => JSON.stringify(r)))
    const pts = allPointRefs(project, visible)
      .filter((r) => !exclude.has(JSON.stringify(r)))
      .map((r) => getPoint(project, r)!)
    return [...pts, ...draft, ...extraSnapPoints]
  }

  /** Snap to existing points, else to 45° from `from` with 10 mm length steps. */
  const snap = (raw: Vec2, from: Vec2 | undefined, free: boolean): Vec2 => {
      if (!snapOn) return raw
      const hit = g.nearest(raw, snapCandidates(), SNAP_PX / view.s)
      if (hit) return hit
      if (!from || free) return raw
      const p = g.snapAngle(from, raw, 45)
      const len = Math.round(g.dist(from, p) / 10) * 10
      const d = g.dist(from, p) || 1
      return { x: from.x + ((p.x - from.x) / d) * len, y: from.y + ((p.y - from.y) / d) * len }
  }

  const fit = useCallback(() => {
    const pts: Vec2[] = [...project.lines.flatMap((w) => [w.a, w.b]), ...project.rooms.flatMap((r) => r.polygon)]
    if (bgImg && bg) {
      pts.push(bg.offset, { x: bg.offset.x + bgImg.w / pxPerMm, y: bg.offset.y + bgImg.h / pxPerMm })
    }
    const el = svgRef.current
    if (!pts.length || !el) return
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y)
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const box = el.getBoundingClientRect()
    const { width } = box
    // On phones the closed bottom sheets cover the bottom of the canvas: fit above them.
    const sheet = el.closest('.editor2d')?.querySelector('.panel')?.getBoundingClientRect()
    const height = sheet && sheet.top > box.top && sheet.top < box.bottom ? sheet.top - box.top : box.height
    const s = Math.min((width - 80) / (x1 - x0 || 1), (height - 80) / (y1 - y0 || 1))
    setView({ s, tx: (width - (x1 - x0) * s) / 2 - x0 * s, ty: (height - (y1 - y0) * s) / 2 - y0 * s })
  }, [project, bg, bgImg, pxPerMm])

  // Fit the plan to the screen when the editor opens, so phones don't start zoomed in on one corner.
  const fittedOnOpen = useRef(false)
  useEffect(() => {
    if (fittedOnOpen.current || bg) return
    fittedOnOpen.current = true
    fit()
  }, [fit, bg])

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
    applyScale(real / measured)
  }

  /** Multiply all plan geometry (and the image) by k around the image origin. */
  const applyScale = (k: number) => {
    update((p) => {
      const o = p.background?.offset ?? { x: 0, y: 0 }
      const scale = (v: Vec2) => ({ x: o.x + (v.x - o.x) * k, y: o.y + (v.y - o.y) * k })
      p.lines.forEach((w) => ((w.a = scale(w.a)), (w.b = scale(w.b))))
      p.rooms.forEach((r) => (r.polygon = r.polygon.map(scale)))
      p.openings.forEach((o) => ((o.a = scale(o.a)), (o.b = scale(o.b)), (o.depth = Math.round(o.depth * k))))
      if (p.background) p.background.pxPerMm = pxPerMm / k
    })
    setView((v) => ({ ...v, s: v.s / k }))
  }

  const deleteSelection = () => {
    if (!selection || selectedFlags?.locked) return
    update((p) => {
      if (selection.kind === 'line') p.lines = p.lines.filter((w) => w.id !== selection.id)
      else if (selection.kind === 'opening') p.openings = p.openings.filter((o) => o.id !== selection.id)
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

  const hitTest = (w: Vec2, touch = false): Selection => {
    const tol = (touch ? 14 : 6) / view.s
    const opening = project.openings.filter(pickable).reverse().find((o) => g.pointInPolygon(w, openingRect(o)) || g.distToSegment(w, o.a, o.b) <= tol)
    if (opening) return { kind: 'opening', id: opening.id }
    const line = project.lines.filter(pickable).reverse().find((x) => g.distToSegment(w, x.a, x.b) <= tol)
    if (line) return { kind: 'line', id: line.id }
    const room = project.rooms.filter(pickable).reverse().find((r) => g.pointInPolygon(w, r.polygon))
    return room ? { kind: 'room', id: room.id } : null
  }

  /** Handle points shown for the current selection. */
  const handles: { ref: PointRef; p: Vec2 }[] = useMemo(() => {
    if (!selection || selectedFlags?.locked || selectedFlags?.hidden) return []
    if (selection.kind === 'line') {
      const w = project.lines.find((x) => x.id === selection.id)
      return w
        ? (['a', 'b'] as const).map((end) => ({ ref: { kind: 'line', id: w.id, end } as PointRef, p: w[end] }))
        : []
    }
    const r = project.rooms.find((x) => x.id === selection.id)
    return r ? r.polygon.map((p, index) => ({ ref: { kind: 'room', id: r.id, index } as PointRef, p })) : []
  }, [selection, project, selectedFlags])

  /** Fingers and pens currently on the canvas, in client px. */
  const touches = useRef(new Map<number, Vec2>())
  /** A one-finger press that becomes a tap on release, or a pan if it moves. */
  const tap = useRef<{ id: number; x: number; y: number; raw: Vec2; free: boolean } | null>(null)
  const pinch = useRef<{ d: number; mid: Vec2; view: View } | null>(null)
  const lastPointer = useRef('mouse')
  const isTouch = (e: React.PointerEvent) => e.pointerType === 'touch' || e.pointerType === 'pen'

  const grabHandle = (raw: Vec2, touch: boolean) => {
    const tol = (touch ? 22 : 8) / view.s
    const h = handles.find((h) => g.dist(h.p, raw) <= tol)
    if (!h) return false
    // Move every point coincident with the grabbed handle (keeps joints connected), but never a locked one.
    const refs = allPointRefs(project, pickable).filter((r) => g.same(getPoint(project, r)!, h.p))
    let anchor: Vec2 | undefined
    if (h.ref.kind === 'line') {
      const w = project.lines.find((x) => x.id === h.ref.id)!
      anchor = h.ref.end === 'a' ? w.b : w.a
    }
    checkpoint()
    drag.current = { refs, anchor }
    return true
  }

  /** Apply the current tool at a world point (a click, or a tap on touch). */
  const act = (raw: Vec2, free: boolean, touch: boolean) => {
    const last = draft.at(-1)
    if (tool === 'select') return setSelection(hitTest(raw, touch))

    const p = snap(raw, last, free)
    if (tool === 'line') {
      if (last && !g.same(last, p)) {
        update((d) => void d.lines.push({ id: newId(), a: last, b: p }))
      }
      if (draft.length > 0 && g.same(p, draft[0])) return finishDraft() // closed loop
      setDraft([...draft, p])
    } else if (tool === 'room') {
      if (autoRoom && draft.length === 0) {
        if (project.lines.length && !roomFromImage) {
          const r = roomFromLines(project.lines, project.openings, raw)
          if ('error' in r) return setDetectMsg(r.error)
          setDetectMsg('')
          return addRoom(r.polygon)
        }
        if (detector && status === 'ready') return void fillRoomAt(raw)
      }
      if (draft.length >= 3 && g.same(p, draft[0])) return addRoom(draft)
      setDraft([...draft, p])
    } else if (tool === 'door' || tool === 'window') {
      if (!last) return setDraft([p])
      if (g.dist(last, p) < 200) return setDraft([])
      const o = createOpening(tool, tool === 'door' ? doorType : windowType, last, p, project.lines)
      update((d) => {
        if (o.kind === 'door') d.lines = cutLinesForDoor(d.lines, o)
        d.openings.push(o)
      })
      setSelection({ kind: 'opening', id: o.id })
      setDraft([])
    } else if (tool === 'calibrate') {
      if (last) calibrate(last, p)
      else setDraft([p])
    }
  }

  const startPinch = () => {
    const [a, b] = [...touches.current.values()]
    const r = svgRef.current!.getBoundingClientRect()
    pinch.current = { d: g.dist(a, b) || 1, mid: { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top }, view }
  }

  const onPointerDown = (e: React.PointerEvent) => {
    svgRef.current?.setPointerCapture(e.pointerId)
    lastPointer.current = e.pointerType
    if (isTouch(e)) {
      // One finger taps or drags, two fingers pinch-zoom and pan.
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.current.size === 2) {
        tap.current = null
        pan.current = null
        drag.current = null
        setCursor(null)
        return startPinch()
      }
      if (touches.current.size > 2) return
      const raw = toWorld(e)
      if (tool === 'select' && grabHandle(raw, true)) return
      tap.current = { id: e.pointerId, x: e.clientX, y: e.clientY, raw, free: freeAngle }
      if (tool !== 'select') setCursor(snap(raw, draft.at(-1), freeAngle))
      return
    }
    if (e.button === 1 || e.button === 2 || space) {
      pan.current = { x: e.clientX, y: e.clientY, view }
      return
    }
    if (e.button !== 0) return
    const raw = toWorld(e)
    if (tool === 'select' && grabHandle(raw, false)) return
    act(raw, e.shiftKey || freeAngle, false)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (isTouch(e) && touches.current.has(e.pointerId)) {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pinch.current) {
        if (touches.current.size < 2) return
        const [a, b] = [...touches.current.values()]
        const r = svgRef.current!.getBoundingClientRect()
        const { d, mid, view: v } = pinch.current
        const m = { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top }
        const s = Math.min(2, Math.max(0.005, (v.s * g.dist(a, b)) / d))
        // Keep the world point that was under the fingers' midpoint under it.
        const wx = (mid.x - v.tx) / v.s, wy = (mid.y - v.ty) / v.s
        setView({ s, tx: m.x - wx * s, ty: m.y - wy * s })
        return
      }
      const t = tap.current
      if (t && t.id === e.pointerId && Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10) {
        // The finger moved: this is a one-finger pan, not a tap.
        tap.current = null
        setCursor(null)
        pan.current = { x: t.x, y: t.y, view }
      }
      if (tap.current && tool !== 'select') setCursor(snap(toWorld(e), draft.at(-1), freeAngle))
    }
    if (pan.current) {
      const { x, y, view: v } = pan.current
      setView({ ...v, tx: v.tx + e.clientX - x, ty: v.ty + e.clientY - y })
      return
    }
    if (isTouch(e) && !drag.current) return
    const raw = toWorld(e)
    if (drag.current) {
      const p = snap(raw, drag.current.anchor, e.shiftKey || freeAngle)
      const refs = drag.current.refs
      update((d) => refs.forEach((r) => setPoint(d, r, p)), { history: false })
      return
    }
    setCursor(tool === 'select' ? raw : snap(raw, draft.at(-1), e.shiftKey || freeAngle))
  }

  const onPointerUp = (e: React.PointerEvent) => {
    if (isTouch(e)) {
      touches.current.delete(e.pointerId)
      if (pinch.current) {
        // Wait until every finger is up before the next gesture.
        if (touches.current.size === 0) pinch.current = null
        return
      }
      const t = tap.current
      tap.current = null
      if (t && t.id === e.pointerId && e.type === 'pointerup') act(t.raw, t.free, true)
    }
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
      if (e.key === 'Backspace' && draft.length) return setDraft(draft.slice(0, -1))
      if (e.key === 'Delete' || e.key === 'Backspace') return deleteSelection()
      const key = e.key.toLowerCase()
      if (key === 's') return toggleSnap()
      if (key === 'f') return fit()
      if (key === '=' || key === '+') return zoomBy(1.25)
      if (key === '-' || key === '_') return zoomBy(0.8)
      const arrows: Record<string, [number, number]> = { arrowleft: [1, 0], arrowright: [-1, 0], arrowup: [0, 1], arrowdown: [0, -1] }
      if (arrows[key]) {
        e.preventDefault()
        const step = e.shiftKey ? 200 : 50
        return setView((v) => ({ ...v, tx: v.tx + arrows[key][0] * step, ty: v.ty + arrows[key][1] * step }))
      }
      const t = TOOL_KEYS[key]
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
  const selLine = selection?.kind === 'line' ? project.lines.find((w) => w.id === selection.id) : undefined
  const selOpening = selection?.kind === 'opening' ? project.openings.find((o) => o.id === selection.id) : undefined
  const selRoom = selection?.kind === 'room' ? project.rooms.find((r) => r.id === selection.id) : undefined
  const last = draft.at(-1)
  const gridStep = view.s > 0.15 ? 100 : 1000

  return (
    <div className="editor2d">
      <div className="toolbar">
        {(['select', 'line', 'room', 'door', 'window', 'calibrate'] as Tool[]).map((t) => (
          <button
            key={t}
            className={tool === t ? 'active' : ''}
            onClick={() => (setTool(t), setDraft([]))}
            title={`${TOOL_LABELS[t]} (${toolKey(t)})`}
          >
            {TOOL_LABELS[t]} <Kbd k={toolKey(t)} />
          </button>
        ))}
        <span className="sep" />
        <button className="desk-only" onClick={undo} title="Undo (Ctrl+Z)">Undo <Kbd k="Ctrl+Z" /></button>
        <button className="desk-only" onClick={redo} title="Redo (Ctrl+Shift+Z / Ctrl+Y)">Redo <Kbd k="Ctrl+Y" /></button>
        <button onClick={fit} title="Fit to view (F)">Fit <Kbd k="F" /></button>
        <span className="sep" />
        <button className={snapOn ? 'active' : ''} onClick={toggleSnap} title="Toggle snapping (S)">
          Snap: {snapOn ? 'on' : 'off'} <Kbd k="S" />
        </button>
      </div>

      <Panel className="catalog" title="Layers" side="left">
        <LayersList view="2d" selected={selection?.id ?? null} onSelect={(r) => {
          if (!r) return setSelection(null)
          setTool('select')
          setDraft([])
          setSelection({ kind: r.kind as 'line' | 'room' | 'opening', id: r.id })
        }} />
      </Panel>

      <div className="canvas-wrap">
        <svg
          ref={svgRef}
          className={`canvas tool-${tool}${space ? ' panning' : ''}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={() => setCursor(null)}
          onWheel={onWheel}
          onDoubleClick={() => {
            if (lastPointer.current !== 'mouse') return // taps use the Done button
            if (tool === 'room' && draft.length >= 3) addRoom(draft)
            else finishDraft()
          }}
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

            {project.rooms.filter(visible).map((r) => {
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

            {project.items.filter(isFurniture).filter(visible).map((f) => (
              <g key={f.id} style={{ pointerEvents: 'none' }}>
                <polygon
                  points={planOutline(f).map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="#fff"
                  fillOpacity={0.7}
                  stroke="#9ca3af"
                  strokeWidth={1 * px}
                />
                <text x={f.position.x} y={f.position.y} fontSize={10 * px} textAnchor="middle" dominantBaseline="middle" className="label">
                  {f.props.name}
                </text>
              </g>
            ))}
            {project.cabinets.filter(isCabinet).filter(visible).map((c) => {
              // Wall cabinets hang above and appliance spaces are empty: draw both dashed.
              const dashed = ['wall', 'wallcorner', 'gap'].includes(c.props.category)
              return (
                <g key={c.id} style={{ pointerEvents: 'none' }}>
                  <polygon
                    points={footprint(c).map((p) => `${p.x},${p.y}`).join(' ')}
                    fill={dashed ? 'none' : '#fff'}
                    fillOpacity={0.8}
                    stroke="#6b7280"
                    strokeWidth={1.2 * px}
                    strokeDasharray={dashed ? `${4 * px} ${3 * px}` : undefined}
                  />
                  {c.props.category === 'gap' && (
                    <text x={c.position.x} y={c.position.y} fontSize={10 * px} textAnchor="middle" dominantBaseline="middle" className="label">
                      {{ washer: 'Washer', dishwasher: 'Dishwasher', fridge: 'Fridge', other: 'Appliance' }[c.props.appliance ?? 'other']}
                    </text>
                  )}
                </g>
              )
            })}

            {/* White halo under each line keeps it readable over dark or grey scans. */}
            {visibleLines.map((w) => (
              <line
                key={`h${w.id}`}
                x1={w.a.x}
                y1={w.a.y}
                x2={w.b.x}
                y2={w.b.y}
                stroke="#fff"
                strokeOpacity={0.9}
                strokeWidth={(lineWidth + 3 + (selLine?.id === w.id ? 2 : 0)) * px}
                strokeLinecap="round"
              />
            ))}
            {visibleLines.map((w) => (
              <line
                key={w.id}
                x1={w.a.x}
                y1={w.a.y}
                x2={w.b.x}
                y2={w.b.y}
                stroke={selLine?.id === w.id ? '#f97316' : '#1d4ed8'}
                strokeWidth={(lineWidth + (selLine?.id === w.id ? 2 : 0)) * px}
                strokeLinecap="round"
              />
            ))}

            {selLine && (
              <text
                x={(selLine.a.x + selLine.b.x) / 2}
                y={(selLine.a.y + selLine.b.y) / 2 - 8 * px}
                fontSize={12 * px}
                textAnchor="middle"
                className="dim"
              >
                {fmtLen(g.dist(selLine.a, selLine.b))}
              </text>
            )}

            {project.openings.filter(visible).map((o) => (
              <OpeningSymbol key={o.id} o={o} px={px} selected={selOpening?.id === o.id} />
            ))}

            {handles.map((h, i) => (
              <circle key={i} cx={h.p.x} cy={h.p.y} r={5 * px} className="handle" strokeWidth={1.5 * px} />
            ))}

            {detectedWorld.map((loop, i) => (
              <polygon
                key={`dl${i}`}
                points={loop.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="#e11d48"
                strokeWidth={1.5 * px}
                strokeDasharray={`${5 * px} ${3 * px}`}
              />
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
            {last && cursor && (
              <>
                <line
                  x1={last.x}
                  y1={last.y}
                  x2={cursor.x}
                  y2={cursor.y}
                  stroke={tool === 'calibrate' ? '#e11d48' : 'var(--accent)'}
                  strokeWidth={2 * px}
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
        {/* Touch stand-ins for keyboard and double-click actions. */}
        <div className="touchbar" onPointerDown={(e) => e.stopPropagation()}>
          <button onClick={undo}>Undo</button>
          <button onClick={redo}>Redo</button>
          {draft.length > 0 && <button onClick={() => setDraft(draft.slice(0, -1))}>Back</button>}
          {draft.length > 0 && (
            <button className="primary" onClick={() => (tool === 'room' && draft.length >= 3 ? addRoom(draft) : finishDraft())}>
              Done
            </button>
          )}
          {selection && tool === 'select' && !selectedFlags?.locked && <button className="danger" onClick={deleteSelection}>Delete</button>}
          {tool !== 'select' && (
            <button className={freeAngle ? 'active' : ''} onClick={() => setFreeAngle((v) => !v)} title="Free angle (same as holding Shift)">
              Free angle
            </button>
          )}
          <button onClick={fit}>Fit</button>
        </div>
      </div>

      <Panel className="sidebar" title="Plan settings" side="right">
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
              <button
                disabled={!detector || status !== 'ready' || busy}
                onClick={async () => {
                  const input = prompt('Flat floor area in m² (from the HDB brochure, e.g. 93):')
                  const m2 = Number(input)
                  if (!input || !(m2 > 0) || !detector) return
                  const px2 = await detector.footprint()
                  if (!px2) return setDetectMsg('Could not find a closed outer wall to measure.')
                  // New px/mm so the footprint equals the given area.
                  const next = Math.sqrt(px2 / (m2 * 1e6))
                  applyScale(pxPerMm / next)
                  setDetectMsg(`Calibrated from ${m2} m² floor area. Fine-tune with Calibrate (C) if needed.`)
                }}
              >
                Calibrate from flat area…
              </button>
            </>
          )}
        </section>

        {bg && (
          <section>
            <h3>Auto-detect</h3>
            <label>
              Min wall thickness: {minWallPx} px
              <input type="range" min={1} max={30} value={minWallPx} onChange={(e) => setMinWallPx(+e.target.value)} />
            </label>
            <p className="muted">Raise it until text and furniture symbols disappear from the detection.</p>
            <div className="row">
              <button className="primary" disabled={status !== 'ready' || busy} onClick={runDetect}>
                {status === 'loading' ? 'Preparing…' : busy ? 'Working…' : 'Detect walls'}
              </button>
              {detected.length > 0 && (
                <>
                  <button onClick={acceptDetected}>Add as lines</button>
                  <button onClick={() => setDetected([])}>Clear</button>
                </>
              )}
            </div>
            {detectMsg && <p className="muted">{detectMsg}</p>}
            {status === 'error' && <p className="error">Could not read the image for detection.</p>}
          </section>
        )}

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

        {tool === 'line' && (
          <section>
            <h3>Line tool</h3>
            <label>
              Line thickness on screen: {lineWidth} px
              <input
                type="range"
                min={1}
                max={10}
                value={lineWidth}
                onChange={(e) => {
                  setLineWidth(+e.target.value)
                  setSetting('hdbp:lineWidth', e.target.value)
                }}
              />
            </label>
            <p className="muted">Trace wall faces as lines. Draw both faces of a wall, so thin, piped or thick shelter walls keep their real thickness. Snaps to 45° and existing points (S toggles snapping; hold Shift for free angle). Esc or double-click ends.</p>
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
            <label className="check">
              <input type="checkbox" checked={autoRoom} onChange={(e) => setAutoRoom(e.target.checked)} />
              Click inside a room to outline it
            </label>
            {autoRoom && (
              <>
                <div className="seg">
                  <button className={!roomFromImage ? 'active' : ''} onClick={() => setRoomFromImage(false)}>From lines</button>
                  <button className={roomFromImage ? 'active' : ''} disabled={!bg} onClick={() => setRoomFromImage(true)}>From image</button>
                </div>
                {roomFromImage && (
                  <label>
                    Max door width (mm)
                    <input type="number" step={50} value={doorMm} onChange={(e) => setDoorMm(+e.target.value)} />
                  </label>
                )}
              </>
            )}
            {detectMsg && tool === 'room' && <p className="warn">{detectMsg}</p>}
            <p className="muted">
              {!autoRoom
                ? "Click the room's corners. Click the first point, double-click or press Enter to close."
                : roomFromImage
                  ? 'Uses the plan image. Openings narrower than the door width count as closed.'
                  : 'Uses your traced lines. Doors count as closed, so rooms stop at doorways.'}
            </p>
          </section>
        )}

        {(tool === 'door' || tool === 'window') && (
          <section>
            <h3>{tool === 'door' ? 'Door tool' : 'Window tool'}</h3>
            <label>
              Type
              {tool === 'door' ? (
                <select value={doorType} onChange={(e) => setDoorType(e.target.value as DoorType)}>
                  {DOOR_TYPES.map((d) => <option key={d.type} value={d.type}>{d.label}</option>)}
                </select>
              ) : (
                <select value={windowType} onChange={(e) => setWindowType(e.target.value as WindowType)}>
                  {WINDOW_TYPES.map((d) => <option key={d.type} value={d.type}>{d.label}</option>)}
                </select>
              )}
            </label>
            <p className="muted">
              Click one side of the opening, then the other, along the same wall face.
              {tool === 'door'
                ? ' Wall thickness comes from the wall ends; wall lines across the opening are cut and capped.'
                : ' Wall thickness comes from the face behind it.'}
            </p>
          </section>
        )}

        {selOpening && (
          <section>
            <h3>{selOpening.kind === 'door' ? 'Door' : 'Window'}</h3>
            <label>
              Type
              <select
                value={selOpening.type}
                onChange={(e) =>
                  update((p) => {
                    const o = p.openings.find((x) => x.id === selOpening.id)!
                    o.type = e.target.value as DoorType | WindowType
                    if (o.kind === 'window') o.sill = o.type === 'bay' ? 500 : o.sill === 500 ? 900 : o.sill
                  })
                }
              >
                {(selOpening.kind === 'door' ? DOOR_TYPES : WINDOW_TYPES).map((d) => (
                  <option key={d.type} value={d.type}>{d.label}</option>
                ))}
              </select>
            </label>
            <p>Width: {Math.round(g.dist(selOpening.a, selOpening.b))} mm</p>
            <div className="row dims">
              {(['depth', 'sill', 'head'] as const)
                .filter((k) => !(k === 'sill' && selOpening.kind === 'door'))
                .map((k) => (
                  <label key={k}>
                    {{ depth: 'Wall (mm)', sill: 'Sill (mm)', head: 'Top (mm)' }[k]}
                    <input
                      type="number"
                      step={10}
                      value={selOpening[k]}
                      onChange={(e) => update((p) => void (p.openings.find((x) => x.id === selOpening.id)![k] = +e.target.value))}
                    />
                  </label>
                ))}
            </div>
            {selOpening.kind === 'door' && selOpening.type !== 'sliding' && (
              <div className="row">
                <button onClick={() => update((p) => { const o = p.openings.find((x) => x.id === selOpening.id)!; o.flipSwing = !o.flipSwing })}>Flip swing</button>
                {selOpening.type !== 'double' && (
                  <button onClick={() => update((p) => { const o = p.openings.find((x) => x.id === selOpening.id)!; o.flipHinge = !o.flipHinge })}>Flip hinge</button>
                )}
              </div>
            )}
            {selOpening.kind === 'window' && (
              <button onClick={() => update((p) => { const o = p.openings.find((x) => x.id === selOpening.id)!; o.side = o.side === 1 ? -1 : 1 })}>
                Flip to other wall face
              </button>
            )}
            <button className="danger" onClick={deleteSelection} disabled={!!selectedFlags?.locked} title={selectedFlags?.locked ? "Locked: unlock it in Layers to delete" : "Delete (Del)"}>Delete {selOpening.kind} <Kbd k="Del" /></button>
          </section>
        )}

        {selLine && (
          <section>
            <h3>Line</h3>
            <p>Length: {fmtLen(g.dist(selLine.a, selLine.b))}</p>
            <button className="danger" onClick={deleteSelection} disabled={!!selectedFlags?.locked} title={selectedFlags?.locked ? "Locked: unlock it in Layers to delete" : "Delete (Del)"}>Delete line <Kbd k="Del" /></button>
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
            <button
              onClick={() => {
                const cur = g.polygonArea(selRoom.polygon) / 1e6
                const input = prompt('Real area of this room in m² (rescales the whole plan):', cur.toFixed(2))
                const real = Number(input)
                if (input && real > 0 && cur > 0) applyScale(Math.sqrt(real / cur))
              }}
            >
              Calibrate from this room's area…
            </button>
            <button className="danger" onClick={deleteSelection} disabled={!!selectedFlags?.locked} title={selectedFlags?.locked ? "Locked: unlock it in Layers to delete" : "Delete (Del)"}>Delete room <Kbd k="Del" /></button>
          </section>
        )}

        <section className="help muted">Press ? for help and keyboard shortcuts.</section>
      </Panel>

    </div>
  )
}

