import { describe, expect, it } from 'vitest'
import { layoutCrowd } from './crowd'
import type { PlacedItem, Room } from './types'

const room = { id: 'r', name: 'Living', polygon: [{ x: 0, y: 0 }, { x: 5000, y: 0 }, { x: 5000, y: 4000 }, { x: 0, y: 4000 }] } as Room
const none = { horse: 0, human: 0, cash: 0 }

describe('crowd layout', () => {
  it('packs people inside the room and reports what still fits', () => {
    const l = layoutCrowd([room], [], { ...none, human: 10 }, 1)
    expect(l.spots.human).toHaveLength(10)
    expect(l.room.human).toBe(80 - 10)
    for (const s of l.spots.human) {
      expect(s.x).toBeGreaterThan(0); expect(s.x).toBeLessThan(5000)
      expect(s.z).toBe(0)
    }
  })
  it('stacks once the floor is full', () => {
    const l = layoutCrowd([room], [], { ...none, human: 100 }, 1)
    expect(l.room.human).toBe(0)
    expect(l.spots.human.filter((s) => s.z > 0)).toHaveLength(20)
  })
  it('keeps clear of floor furniture and of horses', () => {
    const sofa = { id: 's', kind: 'furniture', position: { x: 2500, y: 2000 }, elevation: 0, rotation: 0, size: { w: 5000, d: 2000, h: 800 } } as PlacedItem
    const l = layoutCrowd([room], [sofa], { ...none, horse: 2, human: 999 }, 3)
    expect(l.spots.horse).toHaveLength(2)
    expect(l.room.human).toBe(0)
    const floor = l.spots.human.filter((s) => s.z === 0)
    expect(floor.every((s) => s.y < 1000 || s.y > 3000)).toBe(true)
    expect(floor.length).toBeLessThan(40)
  })
  it('is stable for a seed', () => {
    expect(layoutCrowd([room], [], { ...none, cash: 5 }, 7)).toEqual(layoutCrowd([room], [], { ...none, cash: 5 }, 7))
  })
})
