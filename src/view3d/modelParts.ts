import { fabric, glass, metal, paint, type Kit, type Mat } from './kit'

/* Finishes and small assemblies shared by the furniture models. */

export interface Size { w: number; d: number; h: number }
export type Build = (k: Kit, s: Size, color: string) => void

export const STEEL = metal('#b9bec4')
export const BRASS = metal('#c9a463')
export const BLACK = metal('#33373c')
export const LINEN = fabric('#f8f6f1')
export const DARK_GLASS = glass('#14181d')
export const RUBBER = paint('#26292d')
export const SIDES = [-1, 1]

export const corners = (fn: (sx: number, sz: number) => void) => SIDES.forEach((sx) => SIDES.forEach((sz) => fn(sx, sz)))

/** Four round legs that taper and lean out toward the floor, set `inset` from the edges. */
export function splayedLegs(k: Kit, m: Mat, { w, d }: Size, top: number, r: number, inset: number, lean: number) {
  corners((sx, sz) =>
    k.rod(m, [sx * (w / 2 - r - inset), 0, sz * (d / 2 - r - inset)],
      [sx * (w / 2 - r - inset - lean), top, sz * (d / 2 - r - inset - lean)], r * 0.62, r),
  )
}

/** Evenly spaced fronts across a width, with small gaps between them. */
export function fronts(w: number, n: number, gap: number, fn: (x: number, fw: number, i: number) => void) {
  const fw = (w - gap * (n - 1)) / n
  for (let i = 0; i < n; i++) fn(-w / 2 + fw / 2 + i * (fw + gap), fw, i)
}

export const count = (length: number, each: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(length / each)))

/** Bar handle across the front, inside the item's depth. */
export function bar(k: Kit, m: Mat, x: number, y: number, z: number, len: number, upright = false) {
  const half = len / 2, u = (t: number): [number, number, number] => (upright ? [x, y + t, z] : [x + t, y, z])
  k.rod(m, u(-half), u(half), 7)
  for (const t of [-half + 20, half - 20]) {
    const [px, py] = u(t)
    k.rod(m, [px, py, z - 26], [px, py, z], 5)
  }
}
