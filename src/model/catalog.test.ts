import { describe, expect, it } from 'vitest'
import { createCabinet, interiorOf } from './catalog'

describe('cabinet catalog', () => {
  it('matches IKEA METOD internal sizes', () => {
    const base = createCabinet('base', { x: 0, y: 0 })
    expect(base.size).toEqual({ w: 600, d: 600, h: 800 })
    expect(interiorOf(base)).toMatchObject({ w: 564, d: 580 })
    const wall = createCabinet('wall', { x: 0, y: 0 }, 800)
    expect(interiorOf(wall)).toMatchObject({ w: 764, d: 350 })
  })
})
