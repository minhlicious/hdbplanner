import { describe, expect, it } from 'vitest'
import { applianceFits, createCabinet, frontPanels, interiorOf, newFitting, normalizeCabinet, partsList, worktopRuns, type Cabinet } from './catalog'
import { overlaps, surfaceUnder } from './stacking'
import { createFurniture, FURNITURE } from './furniture'

describe('cabinet catalog', () => {
  it('matches IKEA METOD internal sizes', () => {
    const base = createCabinet('base', { x: 0, y: 0 })
    expect(base.size).toEqual({ w: 600, d: 600, h: 800 })
    expect(interiorOf(base)).toMatchObject({ w: 564, d: 580 })
    const wall = createCabinet('wall', { x: 0, y: 0 }, 800)
    expect(interiorOf(wall)).toMatchObject({ w: 764, d: 350 })
  })

  it('splits BESTÅ into 60 cm sections with one front each', () => {
    const tv = createCabinet('besta', { x: 0, y: 0 }, undefined, 'tvbench')
    expect(tv.size).toEqual({ w: 1800, d: 400, h: 380 })
    expect(frontPanels(tv)).toHaveLength(3)
    expect(interiorOf(tv).w).toBe(564)
  })

  it('lays out drawer and door fronts bottom to top', () => {
    const c = createCabinet('base', { x: 0, y: 0 })
    c.props.front = 'drawer-door'
    expect(frontPanels(c).map((f) => [f.kind, f.y, f.h])).toEqual([['door', 0, 600], ['drawer', 600, 200]])
    c.props.front = 'drawers3'
    expect(frontPanels(c).map((f) => f.h)).toEqual([400, 200, 200])
    c.props.front = 'doors'
    c.size.w = 800
    expect(frontPanels(c).map((f) => f.hinge)).toEqual(['left', 'right'])
  })

  it('upgrades old saved cabinets', () => {
    const old = { ...createCabinet('base', { x: 0, y: 0 }) } as Cabinet
    old.props = { category: 'base', front: 'drawers', color: '#fff', frontColor: '#fff', worktop: true } as unknown as Cabinet['props']
    const c = normalizeCabinet(old) as Cabinet
    expect(c.props.front).toBe('drawers3')
    expect(c.props.handle).toBe('bar')
    expect(c.props.fittings.length).toBeGreaterThan(0)
  })

  it('joins touching base cabinets and appliance spaces into one worktop', () => {
    const a = createCabinet('base', { x: 300, y: 300 })
    const b = createCabinet('base', { x: 900, y: 300 })
    const washer = createCabinet('gap', { x: 1500, y: 300 }, undefined, 'washer')
    const apart = createCabinet('base', { x: 3000, y: 300 })
    const runs = worktopRuns([a, b, washer, apart])
    expect(runs).toHaveLength(2)
    const long = runs.find((r) => r.ids.length === 3)!
    expect(long.length).toBe(1800)
    expect(long.bottom).toBe(880)
    expect(long.position.x).toBe(900)
  })

  it('puts a new organiser in the biggest empty gap', () => {
    const c = createCabinet('high', { x: 0, y: 0 })
    c.props.fittings = []
    const f = newFitting(c, 'shelf')
    expect(f.y % 32).toBe(0)
    expect(f.y).toBeGreaterThan(500)
    expect(f.y).toBeLessThan(900)
  })
})

describe('appliance spaces', () => {
  it('fits the Xiaomi 9 kg washer dryer under a standard worktop', () => {
    const space = createCabinet('gap', { x: 0, y: 0 }, undefined, 'washer')
    const fits = applianceFits(space.size, 'washer')
    expect(fits.find((f) => f.ref.name.includes('9 kg'))?.ok).toBe(true)
    expect(applianceFits({ w: 600, d: 600, h: 820 }, 'washer')[0].reason).toBe('40 mm too tall')
  })

  it('lets a washer slide under the worktop without a clash, while small items sit on top', () => {
    const space = createCabinet('gap', { x: 0, y: 0 }, undefined, 'washer')
    const washer = createFurniture(FURNITURE.find((d) => d.type === 'washer')!, { x: 0, y: 0 })
    expect(overlaps(space, washer)).toBe(false)
    expect(surfaceUnder({ x: 0, y: 0 }, [space], washer)).toBeUndefined()
    const microwave = createFurniture(FURNITURE.find((d) => d.type === 'microwave')!, { x: 0, y: 0 })
    expect(surfaceUnder({ x: 0, y: 0 }, [space], microwave)).toBe(space)
  })
})

describe('parts list', () => {
  it('lists frames, fronts, worktops and plinth', () => {
    const a = createCabinet('base', { x: 300, y: 300 })
    const b = createCabinet('base', { x: 900, y: 300 })
    b.props.front = 'drawers2'
    const names = partsList([a, b]).map((r) => `${r.qty} ${r.name}`)
    expect(names).toContain('2 Base cabinet frame 60×60×80 cm')
    expect(names).toContain('2 Drawer front 60×40 cm')
    expect(names).toContain('1 Worktop 120×64 cm')
    expect(names).toContain('1 Plinth, total 120 cm')
  })
})
