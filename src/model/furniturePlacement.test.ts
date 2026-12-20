import { describe, expect, it } from 'vitest'
import { createCabinet } from './catalog'
import { createFurniture, FURNITURE } from './furniture'
import { snapRotation, snapToWall, squareDiff, wallGaps } from './placement'
import { applyCarried, carriedBy, overlaps, restHeight, stackedOn, surfaceUnder, topOf } from './stacking'

const DEG = Math.PI / 180
const wall = { id: 'w', a: { x: 0, y: 0 }, b: { x: 3000, y: 0 } }
const def = (t: string) => FURNITURE.find((d) => d.type === t)!

describe('snapToWall', () => {
  const size = { w: 1000, d: 600, h: 500 }
  it('closes the gap without turning the item', () => {
    // Rotated 90°: the 1000 mm width now runs across the wall, so 500 mm faces it.
    const r = snapToWall({ size, rotation: 90 * DEG }, { x: 1500, y: 700 }, [wall], [])
    expect(r.rotation).toBeCloseTo(90 * DEG)
    expect(r.position.y).toBeCloseTo(500)
  })
  it('trues up a nearly square item', () => {
    const r = snapToWall({ size, rotation: 6 * DEG }, { x: 1500, y: 400 }, [wall], [])
    expect(r.rotation).toBeCloseTo(0)
    expect(r.position.y).toBeCloseTo(300)
  })
  it('ignores walls the item is not square to', () => {
    const r = snapToWall({ size, rotation: 30 * DEG }, { x: 1500, y: 400 }, [wall], [])
    expect(r.wall).toBeNull()
    expect(r.rotation).toBeCloseTo(30 * DEG)
  })
  it('slides flush to the wall end', () => {
    expect(snapToWall({ size, rotation: 0 }, { x: 560, y: 300 }, [wall], []).position.x).toBeCloseTo(500)
  })
})

describe('snapRotation', () => {
  const item = { position: { x: 1500, y: 500 }, rotation: 0, size: { w: 600, d: 600, h: 500 } }
  it('squares up to a nearby wall', () => {
    expect(snapRotation(97 * DEG, item, [wall]).rotation).toBeCloseTo(90 * DEG)
  })
  it('steps in 15° away from walls', () => {
    expect(snapRotation(37 * DEG, { ...item, position: { x: 1500, y: 5000 } }, [wall]).rotation).toBeCloseTo(30 * DEG)
  })
  it('turns freely with Shift', () => {
    expect(snapRotation(37 * DEG, item, [wall], true).rotation).toBeCloseTo(37 * DEG)
  })
  it('squareDiff stays within ±45°', () => {
    expect(squareDiff(100 * DEG, 0) / DEG).toBeCloseTo(-10)
    expect(squareDiff(-170 * DEG, 0) / DEG).toBeCloseTo(-10)
  })
})

describe('wallGaps', () => {
  it('measures from each side to the nearest wall', () => {
    const box = [wall, { id: 'r', a: { x: 3000, y: 0 }, b: { x: 3000, y: 3000 } }]
    const gaps = wallGaps({ position: { x: 1000, y: 1000 }, rotation: 0, size: { w: 600, d: 400, h: 1 } }, box)
    expect(gaps.map((g) => g.dist).sort((a, b) => a - b)).toEqual([800, 1700])
  })
})

describe('stacking', () => {
  it('finds the surface under a point and carries stacked items', () => {
    const desk = createFurniture(def('desk'), { x: 0, y: 0 })
    const monitor = createFurniture(def('monitor'), { x: 100, y: 0 })
    expect(surfaceUnder(monitor.position, [desk])).toBe(desk)
    monitor.elevation = topOf(desk)
    expect(stackedOn(desk, [desk, monitor])).toEqual([monitor])
    const carried = carriedBy(desk, [monitor])
    desk.position = { x: 1000, y: 0 }
    desk.rotation = Math.PI / 2
    applyCarried(desk, carried, () => monitor)
    expect(monitor.position.x).toBeCloseTo(1000)
    expect(monitor.position.y).toBeCloseTo(100)
  })
  it('counts the worktop and skips wall cabinets and rugs', () => {
    const base = createCabinet('base', { x: 0, y: 0 })
    expect(topOf(base)).toBe(80 + 800 + 28)
    expect(surfaceUnder({ x: 0, y: 0 }, [createCabinet('wall', { x: 0, y: 0 })])).toBeUndefined()
    const rug = createFurniture(def('rug'), { x: 0, y: 0 })
    const sofa = createFurniture(def('sofa3'), { x: 0, y: 0 })
    sofa.elevation = topOf(rug)
    expect(stackedOn(rug, [rug, sofa])).toEqual([])
  })
  it('wall-mounted TV rests at its mounting height', () => {
    expect(restHeight(createFurniture(def('tv'), { x: 0, y: 0 }))).toBe(700)
  })
})

describe('overlaps', () => {
  const a = createFurniture(def('bedside'), { x: 0, y: 0 })
  it('flags real overlaps but not flush or stacked items', () => {
    expect(overlaps(a, { ...a, id: 'b', position: { x: 200, y: 0 } })).toBe(true)
    expect(overlaps(a, { ...a, id: 'b', position: { x: 450, y: 0 } })).toBe(false)
    expect(overlaps(a, { ...a, id: 'b', elevation: 550 })).toBe(false)
  })
})

it('has a super single bed', () => {
  expect(def('bedss').size).toMatchObject({ w: 1070, d: 1900 })
})

it('does not flag furniture standing on a rug', () => {
  const rug = createFurniture(def('rug'), { x: 0, y: 0 })
  expect(overlaps(rug, createFurniture(def('coffee'), { x: 0, y: 0 }))).toBe(false)
})

describe('L-shaped furniture', () => {
  // 1500 × 1500 desk at the origin: back arm along y ∈ [-750, -150], return on the right x ∈ [150, 750].
  const desk = createFurniture(def('ldesk'), { x: 0, y: 0 })
  const chairAt = (x: number, y: number) => createFurniture(def('officechair'), { x, y })
  it('leaves the inside corner free for a chair', () => {
    expect(overlaps(desk, chairAt(-300, 400))).toBe(false)
    expect(overlaps(desk, chairAt(-300, -400))).toBe(true)
    expect(overlaps(desk, chairAt(450, 400))).toBe(true)
  })
  it('moves the return to the left when mirrored', () => {
    const m = { ...desk, props: { ...desk.props, mirrored: true } }
    expect(overlaps(m, chairAt(450, 400))).toBe(false)
    expect(overlaps(m, chairAt(-450, 400))).toBe(true)
  })
  it('only holds things on the desktop', () => {
    expect(surfaceUnder({ x: -300, y: 400 }, [desk])).toBeUndefined()
    expect(surfaceUnder({ x: -300, y: -400 }, [desk])).toBe(desk)
  })
})
