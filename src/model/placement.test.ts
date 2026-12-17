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
})
