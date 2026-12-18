import { describe, expect, it } from 'vitest'
import { frontDir, snapPlacement } from './placement'

const wall = { id: 'w', a: { x: 0, y: 0 }, b: { x: 3000, y: 0 } }
const size = { w: 600, d: 600, h: 800 }

describe('snapPlacement', () => {
  it('pushes the back against the wall and faces away', () => {
    const r = snapPlacement({ size, rotation: 1 }, { x: 1500, y: 450 }, [wall], [])
    expect(r.position.y).toBeCloseTo(300)
    const f = frontDir(r.rotation)
    expect(f.y).toBeCloseTo(1)
  })
  it('works from the other side of the wall', () => {
    const r = snapPlacement({ size, rotation: 0 }, { x: 1500, y: -400 }, [wall], [])
    expect(r.position.y).toBeCloseTo(-300)
    expect(frontDir(r.rotation).y).toBeCloseTo(-1)
  })
  it('snaps flush to the wall end and to a neighbour', () => {
    expect(snapPlacement({ size, rotation: 0 }, { x: 350, y: 300 }, [wall], []).position.x).toBeCloseTo(300)
    const other = { position: { x: 1000, y: 300 }, rotation: 0, size }
    expect(snapPlacement({ size, rotation: 0 }, { x: 1650, y: 300 }, [wall], [other]).position.x).toBeCloseTo(1600)
  })
  it('skips wall sides outside the rooms', () => {
    const r = snapPlacement({ size, rotation: 0 }, { x: 1500, y: -400 }, [wall], [], (p) => p.y > 0)
    expect(r.wall).toBeNull()
  })
  it('leaves items far from walls alone', () => {
    const r = snapPlacement({ size, rotation: 0.3 }, { x: 1500, y: 2000 }, [wall], [])
    expect(r).toMatchObject({ position: { x: 1500, y: 2000 }, rotation: 0.3, wall: null })
  })

  const left = { id: 'l', a: { x: 0, y: 0 }, b: { x: 0, y: 3000 } }
  it('keeps backing onto its wall in a corner instead of flipping', () => {
    // Against the top wall, dragged into the corner: slightly nearer the side wall, but it stays put.
    const r = snapPlacement({ size, rotation: 0 }, { x: 280, y: 340 }, [wall, left], [])
    expect(r.wall?.id).toBe('w')
    expect(r.position).toEqual({ x: 300, y: 300 })
  })
  it('does not turn a long unit towards a side wall it is nowhere near', () => {
    const tv = { w: 1800, d: 400, h: 380 }
    const r = snapPlacement({ size: tv, rotation: 0 }, { x: 1300, y: 250 }, [wall, left], [])
    expect(r.wall?.id).toBe('w')
    expect(r.position.x).toBeCloseTo(1300)
  })
  it('stops at a side wall instead of going through it', () => {
    const r = snapPlacement({ size, rotation: 0 }, { x: 100, y: 300 }, [wall, left], [])
    expect(r.position.x).toBeCloseTo(300)
  })
  it('slides out of a neighbour at the same height, but wall cabinets pass over base cabinets', () => {
    const base = { position: { x: 1000, y: 300 }, rotation: 0, size, span: [80, 880] as [number, number] }
    const r = snapPlacement({ size, rotation: 0, span: [80, 880] }, { x: 1150, y: 300 }, [wall], [base])
    expect(r.position.x).toBeCloseTo(1600)
    const wallCab = { w: 600, d: 370, h: 800 }
    const w = snapPlacement({ size: wallCab, rotation: 0, span: [1450, 2250] }, { x: 1000, y: 200 }, [wall], [base])
    expect(w.position.x).toBeCloseTo(1000)
  })
})
