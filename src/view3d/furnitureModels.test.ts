import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { FURNITURE } from '../model/furniture'
import { furnitureModel, hasModel } from './furnitureModels'

const bounds = (parts: { geometry: THREE.BufferGeometry }[]) => {
  const box = new THREE.Box3()
  for (const p of parts) box.union(new THREE.Box3().setFromBufferAttribute(p.geometry.getAttribute('position') as THREE.BufferAttribute))
  return box
}
/** Taps stand above the counter the item is sized to. */
const TAPS = ['sink', 'basin']
const modelled = FURNITURE.filter((f) => hasModel(f.type, f.shape))

describe('furniture models', () => {
  it('covers the whole catalogue', () => {
    expect(FURNITURE.filter((f) => !hasModel(f.type, f.shape)).map((f) => f.type)).toEqual([])
  })

  it('keeps imported models on the plain box stand-in', () => {
    expect(hasModel('custom', 'box')).toBe(false)
  })

  it.each(modelled.map((f) => [f.type, f] as const))('%s fills its size without sticking out', (_, f) => {
    const box = bounds(furnitureModel(f.type, f.shape, f.size, f.color)!)
    const mm = (v: number) => v * 1000
    const slack = 12
    for (const [lo, hi, size] of [[box.min.x, box.max.x, f.size.w], [box.min.z, box.max.z, f.size.d]]) {
      expect(mm(lo)).toBeGreaterThan(-size / 2 - slack)
      expect(mm(hi)).toBeLessThan(size / 2 + slack)
      expect(mm(hi - lo)).toBeGreaterThan(size * 0.85)
    }
    expect(mm(box.min.y)).toBeGreaterThan(-2)
    expect(mm(box.min.y)).toBeLessThan(20)
    if (TAPS.includes(f.type)) expect(mm(box.max.y)).toBeGreaterThan(f.size.h)
    else expect(Math.abs(mm(box.max.y) - f.size.h)).toBeLessThan(slack)
  })

  it('survives very small and very large sizes', () => {
    for (const f of modelled)
      for (const s of [{ w: 10, d: 10, h: 10 }, { w: 120, d: 2000, h: 90 }, { w: 6000, d: 5000, h: 3000 }])
        for (const p of furnitureModel(f.type, f.shape, s, f.color)!)
          expect(p.geometry.getAttribute('position').array.every(Number.isFinite), `${f.type} ${JSON.stringify(s)}`).toBe(true)
  })

  it('stays light enough for phones', () => {
    for (const f of modelled) {
      const parts = furnitureModel(f.type, f.shape, f.size, f.color)!
      const triangles = parts.reduce((n, p) => n + p.geometry.getAttribute('position').count / 3, 0)
      expect(parts.length, f.type).toBeLessThanOrEqual(8)
      expect(triangles, f.type).toBeLessThan(25000)
    }
  })
})
