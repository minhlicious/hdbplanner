import { distToSegment, pointInPolygon, polygonArea, polygonCentroid } from '../model/geometry'
import type { Line, Room, Vec2 } from '../model/types'

/** Body radius for first-person walking (mm). */
export const BODY_RADIUS = 220
export const EYE_HEIGHT = 1600

type Seg = Pick<Line, 'a' | 'b'>

/** True if a body at p would overlap any wall face line. Door gaps are already cut out of the lines. */
export function collides(p: Vec2, lines: Seg[], r = BODY_RADIUS) {
  return lines.some((l) => distToSegment(p, l.a, l.b) < r)
}

/**
 * Moves from p by d, sliding along walls: tries the full step, then each axis alone.
 * Long steps are split so a fast move can't tunnel through a thin wall.
 */
export function moveWithCollision(p: Vec2, d: Vec2, lines: Seg[], r = BODY_RADIUS): Vec2 {
  const len = Math.hypot(d.x, d.y)
  const steps = Math.max(1, Math.ceil(len / (r / 2)))
  let cur = p
  for (let i = 0; i < steps; i++) {
    const sx = d.x / steps, sy = d.y / steps
    const tries = [{ x: cur.x + sx, y: cur.y + sy }, { x: cur.x + sx, y: cur.y }, { x: cur.x, y: cur.y + sy }]
    const next = tries.find((q) => !collides(q, lines, r))
    if (!next) break
    cur = next
  }
  return cur
}

const PREFERRED = ['Living', 'Dining', 'Master Bedroom', 'Bedroom', 'Kitchen']

/** A free spot to drop the walker: the middle of the living room if possible, else the plan centre. */
export function walkStart(rooms: Room[], lines: Seg[], fallback: Vec2): Vec2 {
  const ordered = [...rooms].sort((a, b) => {
    const pa = PREFERRED.indexOf(a.type), pb = PREFERRED.indexOf(b.type)
    return (pa < 0 ? 99 : pa) - (pb < 0 ? 99 : pb) || Math.abs(polygonArea(b.polygon)) - Math.abs(polygonArea(a.polygon))
  })
  const seeds = [...ordered.map((r) => polygonCentroid(r.polygon)), fallback]
  for (const s of seeds) {
    // Spiral out from the seed until a free spot turns up.
    for (let k = 0; k < 60; k++) {
      const ang = k * 2.4, rad = k * 60
      const q = { x: s.x + Math.cos(ang) * rad, y: s.y + Math.sin(ang) * rad }
      const inside = !rooms.length || rooms.some((r) => pointInPolygon(q, r.polygon))
      if (inside && !collides(q, lines)) return q
    }
  }
  return fallback
}

/** Input shared between the DOM overlay (touch, mouse, keys) and the in-canvas controller. */
export interface WalkInput {
  /** Joystick / keys: x = strafe right, y = forward, each −1..1. */
  move: Vec2
  keys: Set<string>
  /** Pending look deltas in px. */
  look: Vec2
  /** Taps to teleport to, in normalised device coords. */
  taps: Vec2[]
}

export const newWalkInput = (): WalkInput => ({ move: { x: 0, y: 0 }, keys: new Set(), look: { x: 0, y: 0 }, taps: [] })

