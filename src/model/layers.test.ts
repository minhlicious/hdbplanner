import { describe, expect, it } from 'vitest'
import { createProject, type Project } from './types'
import { layerGroups, removeLayer, renameLayer, setLayerFlag } from './layers'
import { createCabinet } from './catalog'
import { createFurniture, FURNITURE } from './furniture'

function sample(): Project {
  const p = createProject('t')
  p.lines.push({ id: 'l1', a: { x: 0, y: 0 }, b: { x: 1000, y: 0 } }, { id: 'l2', a: { x: 1000, y: 0 }, b: { x: 1000, y: 1000 } })
  p.rooms.push({ id: 'r1', type: 'Kitchen', name: 'Kitchen', polygon: [] })
  p.openings.push({ id: 'o1', kind: 'door', type: 'single', a: { x: 0, y: 0 }, b: { x: 900, y: 0 }, depth: 150, side: 1, sill: 0, head: 2100, flipSwing: false, flipHinge: false })
  p.cabinets.push({ ...createCabinet('base', { x: 0, y: 0 }, 600), id: 'c1' })
  p.items.push({ ...createFurniture(FURNITURE.find((f) => f.type === 'fridge')!, { x: 0, y: 0 }), id: 'f1' })
  return p
}

describe('layers', () => {
  it('lists every kind with readable labels', () => {
    const g = layerGroups(sample())
    expect(g.map((x) => x.title)).toEqual(['Furniture', 'Cabinets', 'Doors & windows', 'Walls', 'Rooms'])
    expect(g.flatMap((x) => x.layers.map((l) => l.label))).toEqual(['Fridge', 'Base cabinet 600', 'Single swing door', 'Wall line 1', 'Wall line 2', 'Kitchen'])
  })

  it('renames, and an empty name falls back to the default', () => {
    const p = sample()
    renameLayer(p, { kind: 'line', id: 'l2' }, 'Kitchen wall')
    renameLayer(p, { kind: 'item', id: 'f1' }, 'Big fridge')
    renameLayer(p, { kind: 'room', id: 'r1' }, '  ')
    const labels = layerGroups(p).flatMap((x) => x.layers.map((l) => l.label))
    expect(labels).toContain('Kitchen wall')
    expect(p.items[0].props!.name).toBe('Big fridge')
    expect(p.rooms[0].name).toBe('Kitchen')
    renameLayer(p, { kind: 'line', id: 'l2' }, '')
    expect(p.lines[1].name).toBeUndefined()
  })

  it('hides and locks, and a locked layer cannot be removed', () => {
    const p = sample()
    setLayerFlag(p, { kind: 'cabinet', id: 'c1' }, 'locked', true)
    setLayerFlag(p, { kind: 'line', id: 'l1' }, 'hidden', true)
    expect(removeLayer(p, { kind: 'cabinet', id: 'c1' })).toBe(false)
    expect(p.cabinets).toHaveLength(1)
    expect(layerGroups(p).find((g) => g.kind === 'line')!.layers[0].hidden).toBe(true)
    setLayerFlag(p, { kind: 'cabinet', id: 'c1' }, 'locked', false)
    expect('locked' in p.cabinets[0]).toBe(false)
    expect(removeLayer(p, { kind: 'cabinet', id: 'c1' })).toBe(true)
    expect(p.cabinets).toHaveLength(0)
  })
})
