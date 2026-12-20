import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { pointInPolygon } from '../model/geometry'
import type { Line, Room, Vec2 } from '../model/types'
import { collides, EYE_HEIGHT, moveWithCollision, walkStart, type WalkInput } from './walk'

const MM = 1 / 1000
const SPEED = 1400 // mm/s
const LOOK = 0.005 // rad per px dragged

/** First-person camera: eye height, walls block, doorways are gaps (leaves never block). Restores the orbit camera on exit. */
export function WalkControls({ input: inputRef, lines, rooms, fallback }: { input: React.RefObject<WalkInput>; lines: Line[]; rooms: Room[]; fallback: Vec2 }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const pos = useRef<Vec2>(fallback)
  const yaw = useRef(0)
  const pitch = useRef(0)
  const ray = useMemo(() => new THREE.Raycaster(), [])

  useEffect(() => {
    const saved = { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov }
    pos.current = walkStart(rooms, lines, fallback)
    yaw.current = 0
    pitch.current = 0
    camera.fov = 70
    camera.updateProjectionMatrix()
    return () => {
      camera.position.copy(saved.p)
      camera.quaternion.copy(saved.q)
      camera.fov = saved.fov
      camera.updateProjectionMatrix()
    }
    // Only on entering walk mode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useFrame((_, dt) => {
    const input = inputRef.current
    dt = Math.min(dt, 0.1)
    yaw.current -= input.look.x * LOOK
    pitch.current = Math.max(-1.4, Math.min(1.4, pitch.current - input.look.y * LOOK))
    input.look = { x: 0, y: 0 }

    const k = input.keys
    let mx = input.move.x + (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
    let my = input.move.y + (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
    const m = Math.hypot(mx, my)
    if (m > 1) {
      mx /= m
      my /= m
    }
    if (mx || my) {
      const speed = SPEED * (k.has('shift') ? 1.8 : 1) * dt
      // Plan axes: three x = plan x, three z = plan y. Yaw 0 looks toward −z (plan −y).
      const fx = -Math.sin(yaw.current), fy = -Math.cos(yaw.current)
      const rx = Math.cos(yaw.current), ry = -Math.sin(yaw.current)
      const d = { x: (fx * my + rx * mx) * speed, y: (fy * my + ry * mx) * speed }
      pos.current = moveWithCollision(pos.current, d, lines)
    }

    for (const t of input.taps.splice(0)) {
      ray.setFromCamera(new THREE.Vector2(t.x, t.y), camera)
      const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3())
      if (!hit) continue
      const q = { x: hit.x / MM, y: hit.z / MM }
      const inside = !rooms.length || rooms.some((r) => pointInPolygon(q, r.polygon))
      if (inside && !collides(q, lines)) pos.current = q
    }

    camera.position.set(pos.current.x * MM, EYE_HEIGHT * MM, pos.current.y * MM)
    camera.rotation.set(pitch.current, yaw.current, 0, 'YXZ')
  })
  return null
}

const KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift']

/**
 * Covers the 3D stage while walking. Touch: left thumb is a joystick, drag elsewhere to look,
 * tap the floor to jump there. Mouse: drag to look, click to jump. Keys: WASD / arrows, Shift to hurry.
 */
export function WalkOverlay({ input: inputRef, onExit, doorsOpen, onToggleDoors }: { input: React.RefObject<WalkInput>; onExit: () => void; doorsOpen: boolean; onToggleDoors: () => void }) {
  const I = () => inputRef.current
  const el = useRef<HTMLDivElement>(null)
  const ptrs = useRef(new Map<number, { kind: 'stick' | 'look'; x0: number; y0: number; x: number; y: number; t0: number }>())
  const [stick, setStick] = useState<{ x0: number; y0: number; x: number; y: number } | null>(null)
  const R = 50

  useEffect(() => {
    const keys = inputRef.current.keys
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if (k === 'escape') return onExit()
      if (k === 'o' && !e.repeat) return onToggleDoors()
      if (KEYS.includes(k)) keys.add(k)
    }
    const up = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase())
    const blur = () => keys.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      keys.clear()
    }
  }, [inputRef, onExit, onToggleDoors])

  const local = (e: React.PointerEvent) => {
    const r = el.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }
  }

  const onDown = (e: React.PointerEvent) => {
    const p = local(e)
    el.current!.setPointerCapture(e.pointerId)
    const hasStick = [...ptrs.current.values()].some((v) => v.kind === 'stick')
    const kind = e.pointerType === 'touch' && p.x < p.w * 0.45 && !hasStick ? 'stick' : 'look'
    ptrs.current.set(e.pointerId, { kind, x0: p.x, y0: p.y, x: p.x, y: p.y, t0: performance.now() })
    if (kind === 'stick') setStick({ x0: p.x, y0: p.y, x: p.x, y: p.y })
  }

  const onMove = (e: React.PointerEvent) => {
    const s = ptrs.current.get(e.pointerId)
    if (!s) return
    const p = local(e)
    if (s.kind === 'look') {
      I().look = { x: I().look.x + (p.x - s.x), y: I().look.y + (p.y - s.y) }
    } else {
      let dx = p.x - s.x0, dy = p.y - s.y0
      const m = Math.hypot(dx, dy)
      if (m > R) {
        dx *= R / m
        dy *= R / m
      }
      I().move = { x: dx / R, y: -dy / R }
      setStick({ x0: s.x0, y0: s.y0, x: s.x0 + dx, y: s.y0 + dy })
    }
    s.x = p.x
    s.y = p.y
  }

  const onUp = (e: React.PointerEvent) => {
    const s = ptrs.current.get(e.pointerId)
    if (!s) return
    ptrs.current.delete(e.pointerId)
    if (s.kind === 'stick') {
      I().move = { x: 0, y: 0 }
      setStick(null)
    } else if (Math.hypot(s.x - s.x0, s.y - s.y0) < 8 && performance.now() - s.t0 < 350) {
      const p = local(e)
      I().taps.push({ x: (p.x / p.w) * 2 - 1, y: -(p.y / p.h) * 2 + 1 })
    }
  }

  return (
    <div
      ref={el}
      className="walk-overlay"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="walk-bar" onPointerDown={(e) => e.stopPropagation()}>
        <button className="primary" onClick={onExit}>Exit walk</button>
        <button onClick={onToggleDoors} title="Open or close every door (O)">{doorsOpen ? 'Close doors' : 'Open doors'}</button>
        <span className="walk-hint">
          Drag to look · tap the floor to jump · <span className="kb">WASD / arrows to walk, Shift to hurry</span>
          <span className="touch">left thumb to walk</span>
        </span>
      </div>
      {stick && (
        <>
          <div className="stick-base" style={{ left: stick.x0 - R, top: stick.y0 - R, width: 2 * R, height: 2 * R }} />
          <div className="stick-knob" style={{ left: stick.x - 22, top: stick.y - 22 }} />
        </>
      )}
      {!stick && <div className="stick-ghost" />}
    </div>
  )
}
