import { describe, expect, it } from 'vitest'
import type { Line, Room, Vec2 } from '../model/types'
import { defaultFinishes } from '../model/types'
import { collides, moveWithCollision, walkStart } from './walk'
import { faceColor, roomFloor } from './finishes'

const loop = (pts: Vec2[]): Line[] => pts.map((a, i) => ({ id: 'l' + i, a, b: pts[(i + 1) % pts.length] }))
const box = (x0: number, y0: number, x1: number, y1: number) => [
  { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 },
]

describe('walking', () => {
  const lines = loop(box(0, 0, 4000, 3000))
  it('stops at walls but slides along them', () => {
    const p = moveWithCollision({ x: 2000, y: 1500 }, { x: 5000, y: 0 }, lines)
    expect(p.x).toBeLessThan(4000)
    expect(collides(p, lines)).toBe(false)
    const s = moveWithCollision({ x: 3700, y: 1500 }, { x: 500, y: 500 }, lines)
    expect(s.y).toBeGreaterThan(1900) // slid along the wall in y
  })
  it('passes through a door gap', () => {
    // Wall at x=2000 with a 900 gap from y=1000 to 1900.
    const wall: Line[] = [
      { id: 'a', a: { x: 2000, y: 0 }, b: { x: 2000, y: 1000 } },
      { id: 'b', a: { x: 2000, y: 1900 }, b: { x: 2000, y: 3000 } },
    ]
    expect(moveWithCollision({ x: 1500, y: 1450 }, { x: 1000, y: 0 }, wall).x).toBe(2500)
    expect(moveWithCollision({ x: 1500, y: 500 }, { x: 1000, y: 0 }, wall).x).toBeLessThan(2000)
  })
  it('starts in the living room', () => {
    const rooms: Room[] = [
      { id: 'b', type: 'Bedroom', name: '', polygon: box(0, 0, 3000, 3000) },
      { id: 'l', type: 'Living', name: '', polygon: box(3000, 0, 7000, 3000) },
    ]
    const p = walkStart(rooms, [], { x: 0, y: 0 })
    expect(p.x).toBeGreaterThan(3000)
  })
})

describe('finishes', () => {
  const f = defaultFinishes()
  const rooms: Room[] = [
    { id: 'a', type: 'Bedroom', name: '', polygon: box(0, 0, 3000, 3000), wallColor: '#ff0000' },
    { id: 'b', type: 'Bathroom/WC', name: '', polygon: box(3200, 0, 5000, 3000) },
  ]
  it('colours each wall face by the room it faces', () => {
    // Wall between x=3000..3200: left face looks into the bedroom, right face into the bathroom.
    expect(faceColor({ x: 3000, y: 1500 }, { x: -1, y: 0 }, rooms, f)).toBe('#ff0000')
    expect(faceColor({ x: 3200, y: 1500 }, { x: 1, y: 0 }, rooms, f)).toBe(f.wallColor)
  })
  it('wet rooms default to tiles', () => {
    expect(roomFloor(rooms[1], f).pattern).toBe('tiles')
    expect(roomFloor(rooms[0], f)).toEqual(f.floor)
  })
})
