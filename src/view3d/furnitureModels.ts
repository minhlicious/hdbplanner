import { L_ARM, type Shape } from '../model/furniture'
import { Kit, fabric, glass, gloss, glow, metal, paint, roundRect, stone, tone, wood, type Mat, type ModelPart } from './kit'

interface Size { w: number; d: number; h: number }
type Build = (k: Kit, s: Size, color: string) => void

const STEEL = metal('#b9bec4')
const BRASS = metal('#c9a463')
const BLACK = metal('#33373c')
const LINEN = fabric('#f8f6f1')
const DARK_GLASS = glass('#14181d')
const RUBBER = paint('#26292d')
const SIDES = [-1, 1]

const corners = (fn: (sx: number, sz: number) => void) => SIDES.forEach((sx) => SIDES.forEach((sz) => fn(sx, sz)))

/** Four round legs that taper and lean out toward the floor, set `inset` from the edges. */
function splayedLegs(k: Kit, m: Mat, { w, d }: Size, top: number, r: number, inset: number, lean: number) {
  corners((sx, sz) =>
    k.rod(m, [sx * (w / 2 - r - inset), 0, sz * (d / 2 - r - inset)],
      [sx * (w / 2 - r - inset - lean), top, sz * (d / 2 - r - inset - lean)], r * 0.62, r),
  )
}

/** Evenly spaced fronts across a width, with small gaps between them. */
function fronts(w: number, n: number, gap: number, fn: (x: number, fw: number, i: number) => void) {
  const fw = (w - gap * (n - 1)) / n
  for (let i = 0; i < n; i++) fn(-w / 2 + fw / 2 + i * (fw + gap), fw, i)
}

const count = (length: number, each: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(length / each)))

/* ---------------- seating ---------------- */

const SEAT_TOP = 440

function sofaBack(k: Kit, m: Mat, x: number, w: number, z: number, h: number, n: number) {
  fronts(w, n, 6, (cx, cw) => k.soft(m, cw, h - SEAT_TOP + 20, 170, x + cx, SEAT_TOP - 25 + (h - SEAT_TOP + 20) / 2, z, { r: 60, puff: 34, rot: [-0.13, 0, 0] }))
}

const sofa: Build = (k, s, color) => {
  const { w, d, h } = s
  const body = fabric(color), cushion = fabric(tone(color, 0.035)), leg = wood('#6b4a32')
  const arm = Math.min(170, w * 0.18), back = Math.min(170, d * 0.2), inner = w - 2 * arm
  k.box(body, w - 20, 190, d - 40, 0, 205, 0, 25)
  k.soft(body, w - 10, h - 170, back, 0, 110 + (h - 170) / 2, -d / 2 + back / 2, { r: 55, puff: 8 })
  SIDES.forEach((sx) => k.soft(body, arm, 500, d - 20, sx * (w / 2 - arm / 2), 110 + 250, 0, { r: 55, puff: 10 }))
  const n = count(inner, 640, 1, 5)
  fronts(inner, n, 6, (x, cw) => k.soft(cushion, cw, 170, d - back - 20, x, SEAT_TOP - 85, back / 2 + 5, { r: 45, puff: 24 }))
  sofaBack(k, cushion, 0, inner, -d / 2 + back + 95, h, n)
  splayedLegs(k, leg, s, 120, 22, 50, 0)
}

const lsofa: Build = (k, s, color) => {
  const { w, d, h } = s
  const seat = Math.min(L_ARM.lsofa!, w * 0.6, d)
  const body = fabric(color), cushion = fabric(tone(color, 0.035)), leg = wood('#6b4a32')
  const arm = 170, back = 170, zc = -d / 2 + seat / 2
  const chaise = seat - arm, inner = w - 2 * arm
  k.box(body, w - 20, 190, seat - 30, 0, 205, zc, 25)
  if (d - seat > 40) k.box(body, chaise + 10, 190, d - seat + 60, w / 2 - arm - chaise / 2, 205, d / 2 - (d - seat + 60) / 2 - 10, 25)
  k.soft(body, w - 10, h - 170, back, 0, 110 + (h - 170) / 2, -d / 2 + back / 2, { r: 55, puff: 8 })
  SIDES.forEach((sx) => k.soft(body, arm, 500, seat - 20, sx * (w / 2 - arm / 2), 360, zc, { r: 55, puff: 10 }))
  // Long seats on the left, one deep cushion on the chaise.
  const run = inner - chaise, n = count(run, 700, 1, 5)
  fronts(run, n, 6, (x, cw) => k.soft(cushion, cw, 170, seat - back - 20, -w / 2 + arm + run / 2 + x, SEAT_TOP - 85, zc + back / 2 + 5, { r: 45, puff: 24 }))
  const deep = d - back - 10
  k.soft(cushion, chaise - 6, 170, deep, w / 2 - arm - chaise / 2 + 3, SEAT_TOP - 85, d / 2 - deep / 2, { r: 45, puff: 24 })
  const bz = -d / 2 + back + 95
  sofaBack(k, cushion, -w / 2 + arm + run / 2, run, bz, h, n)
  sofaBack(k, cushion, w / 2 - arm - chaise / 2, chaise - 6, bz, h, 1)
  const feet: [number, number][] = [
    [-w / 2 + 70, -d / 2 + 70], [w / 2 - 70, -d / 2 + 70], [-w / 2 + 70, -d / 2 + seat - 70],
    [w / 2 - arm - 60, d / 2 - 70], [w / 2 - seat + 60, d / 2 - 70],
  ]
  feet.forEach(([x, z]) => k.rod(leg, [x, 0, z], [x, 120, z], 14, 22))
}

const chair: Build = (k, s, color) => {
  const { w, d, h } = s
  const frame = wood(color), pad = fabric('#d9d0c1')
  const seat = Math.min(450, h * 0.55), zb = -d / 2 + 45
  // Front legs taper; the back legs carry on up as the back posts and lean away.
  SIDES.forEach((sx) => {
    k.rod(frame, [sx * (w / 2 - 22), 0, d / 2 - 24], [sx * (w / 2 - 38), seat - 20, d / 2 - 46], 11, 18)
    k.rod(frame, [sx * (w / 2 - 22), 0, -d / 2 + 14], [sx * (w / 2 - 38), seat - 20, zb], 11, 18)
    k.rod(frame, [sx * (w / 2 - 38), seat - 30, zb], [sx * (w / 2 - 44), h - 40, -d / 2 + 26], 18, 12)
    k.box(frame, 20, 45, d - 90, sx * (w / 2 - 40), seat - 42, 0, 6)
  })
  k.box(frame, w - 80, 45, 20, 0, seat - 42, d / 2 - 46, 6)
  k.box(frame, w - 80, 45, 20, 0, seat - 42, zb, 6)
  k.soft(pad, w - 30, 50, d - 60, 0, seat, 12, { r: 24, puff: 10 })
  const rail = Math.min(150, (h - seat) * 0.4)
  k.soft(frame, w - 50, rail, 22, 0, h - rail / 2, -d / 2 + 13, { r: 10, bend: 14 })
  k.soft(frame, w - 80, rail * 0.35, 18, 0, seat + (h - seat) * 0.36, -d / 2 + 26, { r: 8, bend: 10 })
}

const officechair: Build = (k, s, color) => {
  const { w, d, h } = s
  const shell = paint(color), mesh = fabric(tone(color, 0.06))
  const R = Math.min(w, d) / 2 - 30, seat = Math.min(480, h * 0.45)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 2, x = Math.cos(a) * R, z = Math.sin(a) * R
    k.rod(STEEL, [0, 105, 0], [x, 72, z], 26, 15)
    k.disc(RUBBER, 27, 40, x, 28, z, 'z')
    k.rod(BLACK, [x, 40, z], [x, 74, z], 9)
  }
  k.rod(BLACK, [0, 80, 0], [0, seat * 0.62, 0], 30)
  k.rod(STEEL, [0, seat * 0.6, 0], [0, seat - 60, 0], 17)
  k.box(shell, 200, 40, 240, 0, seat - 75, 0, 14)
  k.soft(mesh, w - 110, 85, d - 110, 0, seat - 20, 25, { r: 38, puff: 18 })
  // Spine, curved back and headrest.
  k.rod(shell, [0, seat - 75, -d / 2 + 160], [0, seat + 60, -d / 2 + 45], 20)
  k.rod(shell, [0, seat + 60, -d / 2 + 45], [0, h - 90, -d / 2 + 28], 20, 14)
  const back = Math.max(80, h - seat - 260)
  k.soft(mesh, w - 130, back, 50, 0, seat + 70 + back / 2, -d / 2 + 72, { r: 24, bend: 50, puff: 6 })
  k.soft(mesh, w * 0.46, 110, 50, 0, h - 60, -d / 2 + 60, { r: 24, bend: 22, puff: 6 })
  SIDES.forEach((sx) => {
    const x = sx * (w / 2 - 38)
    k.rod(shell, [sx * 90, seat - 75, 0], [x, seat - 60, 0], 14)
    k.rod(shell, [x, seat - 62, 0], [x, seat + 170, 0], 14)
    k.soft(shell, 70, 30, Math.min(260, d * 0.45), x, seat + 180, 15, { r: 14 })
  })
}

/* ---------------- beds ---------------- */

function bedding(k: Kit, w: number, z0: number, z1: number, y: number, accent: string, loft = 1) {
  const len = z1 - z0, sleepers = w > 1300 ? 2 : 1
  const mattress = 210 * loft, top = y + mattress
  k.soft(LINEN, w - 30, mattress, len - 10, 0, y + mattress / 2, (z0 + z1) / 2, { r: 45, puff: 8 })
  const pw = sleepers === 2 ? w * 0.43 : w * 0.7, pd = Math.min(430, len * 0.24)
  fronts(sleepers === 2 ? w - 90 : pw, sleepers, sleepers === 2 ? w - 90 - 2 * pw : 0, (x) =>
    k.soft(LINEN, pw, 150 * loft, pd, x, top + 62 * loft, z0 + pd / 2 + 25, { r: 70, puff: 48, rot: [0.16, 0, 0] }))
  // Duvet draped over the sides, with its top edge folded back.
  const dz0 = z0 + pd + 110, dl = z1 - dz0
  const drape = mattress * 0.72, thick = 62 * loft
  k.soft(fabric(tone(accent, 0.09)), w - 6, drape + thick, dl, 0, top + thick - (drape + thick) / 2, dz0 + dl / 2 - 2, { r: 55, wrinkle: 13 })
  k.soft(LINEN, w - 2, drape + thick + 8, 230, 0, top + thick + 10 - (drape + thick + 8) / 2, dz0 + 95, { r: 52, wrinkle: 7 })
}

const bed = (storage: boolean): Build => (k, s, color) => {
  const { w, d, h } = s
  const frame = fabric(color), head = Math.min(100, d * 0.08)
  const base = storage ? 15 : 110, top = 330
  // Headboard with upholstered panels.
  k.soft(frame, w, h - 10, head - 25, 0, 10 + (h - 10) / 2, -d / 2 + (head - 25) / 2, { r: 28 })
  const n = count(w, 400, 2, 6), ph = Math.max(60, h - top - 60)
  fronts(w - 50, n, 4, (x, pw) => k.soft(frame, pw, ph, 60, x, h - 25 - ph / 2, -d / 2 + head - 30, { r: 26, puff: 12 }))
  k.box(frame, w, top - base, d - 30, 0, (top + base) / 2, 15, 22)
  if (storage) {
    SIDES.forEach((sx) => [-0.22, 0.22].forEach((q) => {
      k.box(frame, 8, 200, d * 0.4, sx * (w / 2 - 2), 170, d * q + 20, 3)
      k.box(BRASS, 8, 14, 150, sx * (w / 2 - 1), 235, d * q + 20, 3)
    }))
  } else {
    splayedLegs(k, wood('#6b4a32'), s, 120, 26, 45, 0)
  }
  bedding(k, w - 20, -d / 2 + head + 5, d / 2 - 15, top - 40, color)
}

const bunk: Build = (k, s, color) => {
  const { w, d, h } = s
  const frame = wood(color), post = 60, lower = 250, upper = Math.max(lower + 700, h - 450)
  corners((sx, sz) => k.box(frame, post, h, post, sx * (w / 2 - post / 2), h / 2, sz * (d / 2 - post / 2), 10))
  for (const y of [lower, upper]) {
    SIDES.forEach((sx) => k.box(frame, 28, 130, d - post, sx * (w / 2 - 24), y + 15, 0, 6))
    SIDES.forEach((sz) => k.box(frame, w - post, 130, 28, 0, y + 15, sz * (d / 2 - 24), 6))
    k.box(frame, w - 60, 20, d - 60, 0, y + 10, 0)
    // Slatted ends.
    SIDES.forEach((sz) => [150, 250].forEach((u) => y + u < h && k.box(frame, w - post, 60, 20, 0, y + u, sz * (d / 2 - 28), 6)))
    k.soft(LINEN, w - 80, 130, d - 80, 0, y + 85, 0, { r: 35, puff: 6 })
    k.soft(LINEN, (w - 80) * 0.7, 100, 340, 0, y + 185, -d / 2 + 240, { r: 45, puff: 30 })
    k.soft(fabric('#9fb0bd'), w - 74, 90, d * 0.62, 0, y + 135, d * 0.5 - 45 - d * 0.31, { r: 38, wrinkle: 9 })
  }
  // Guard rails along both sides of the top bunk, with a gap for the ladder.
  const gap = Math.min(450, d * 0.25)
  SIDES.forEach((sx) => [230, 330].forEach((u) => {
    const len = sx > 0 ? d - post - gap : d - post
    k.box(frame, 22, 60, len, sx * (w / 2 - 24), upper + u, sx > 0 ? -gap / 2 : 0, 6)
  }))
  k.box(frame, 30, 300, 40, w / 2 - 24, upper + 210, d / 2 - post / 2 - gap, 6)
  const lx = w / 2 - 16, lz = d / 2 - post - gap / 2
  SIDES.forEach((q) => k.box(frame, 30, upper + 300, 40, lx, (upper + 300) / 2, lz + q * (gap / 2 - 40), 6))
  const rungs = count(upper, 260, 2, 8)
  for (let i = 1; i <= rungs; i++) k.rod(frame, [lx, (i * upper) / (rungs + 0.4), lz - gap / 2 + 40], [lx, (i * upper) / (rungs + 0.4), lz + gap / 2 - 40], 15)
}

/* ---------------- tables ---------------- */

const dining: Build = (k, s, color) => {
  const { w, d, h } = s
  const m = wood(color), low = h < 500
  k.board(m, roundRect(w, d, 30), 32, h, 'x', 8)
  const inset = Math.min(70, d * 0.12)
  if (!low) {
    SIDES.forEach((sz) => k.box(m, w - 2 * inset - 60, 70, 20, 0, h - 66, sz * (d / 2 - inset - 25)))
    SIDES.forEach((sx) => k.box(m, 20, 70, d - 2 * inset - 60, sx * (w / 2 - inset - 25), h - 66, 0))
  }
  splayedLegs(k, m, s, h - 30, low ? 24 : 32, inset * 0.35, inset * 0.5)
}

const coffee: Build = (k, s, color) => {
  const { w, d, h } = s
  const m = wood(color)
  k.board(m, roundRect(w, d, 70), 28, h, 'x', 8)
  k.board(m, roundRect(w - 130, d - 130, 40), 18, h * 0.38, 'x', 5)
  splayedLegs(k, m, s, h - 26, 22, 25, 25)
}

const sidetable: Build = (k, s, color) => {
  const { w, d, h } = s
  const m = wood(color), r = Math.min(w, d) / 2
  k.board(m, roundRect(w, d, r * 0.4), 24, h, 'x', 7)
  k.board(m, roundRect(w - 90, d - 90, r * 0.3), 16, h * 0.3, 'x', 5)
  corners((sx, sz) => k.rod(BLACK, [sx * (w / 2 - 35), 0, sz * (d / 2 - 35)], [sx * (w / 2 - 50), h - 22, sz * (d / 2 - 50)], 9))
}

/** Square-section metal frame at one end of a desk. */
function deskFrame(k: Kit, x: number, z0: number, z1: number, top: number) {
  const t = 28
  for (const z of [z0 + t / 2, z1 - t / 2]) k.box(BLACK, t, top, t, x, top / 2, z, 3)
  k.box(BLACK, t, t, z1 - z0 - 2 * t, x, top - t / 2, (z0 + z1) / 2, 3)
  k.box(BLACK, t, t, z1 - z0 - 2 * t, x, t / 2, (z0 + z1) / 2, 3)
}

const desk: Build = (k, s, color) => {
  const { w, d, h } = s
  const m = wood(color), t = 28, under = h - t
  k.board(m, roundRect(w, d, 12), t, h, 'x', 4)
  SIDES.forEach((sx) => deskFrame(k, sx * (w / 2 - 40), -d / 2 + 25, d / 2 - 25, under))
  k.box(BLACK, w - 100, 40, 20, 0, under - 25, -d / 2 + 60, 3)
  const dw = Math.min(420, w * 0.4), x = w / 2 - 60 - dw / 2
  k.box(m, dw, 100, d - 110, x, under - 50, 0)
  k.box(m, dw - 6, 92, 16, x, under - 50, d / 2 - 48, 3)
  k.box(BLACK, Math.min(130, dw * 0.4), 10, 14, x, under - 42, d / 2 - 36, 3)
}

const dressing: Build = (k, s, color) => {
  const { w, d, h } = s
  const m = wood(color), box = Math.min(150, h * 0.25)
  k.board(m, roundRect(w, d, 20), 24, h, 'x', 6)
  k.box(m, w - 50, box, d - 50, 0, h - 24 - box / 2, -8, 6)
  fronts(w - 70, count(w, 450, 1, 4), 8, (x, fw) => {
    k.box(m, fw, box - 18, 16, x, h - 24 - box / 2, d / 2 - 28, 4)
    k.disc(BRASS, 13, 18, x, h - 24 - box / 2, d / 2 - 14, 'z')
  })
  splayedLegs(k, m, s, h - 24 - box, 24, 20, 20)
}

const bench: Build = (k, s, color) => {
  const { w, d, h } = s
  const m = wood(color)
  k.board(m, roundRect(w, d, 25), 36, h, 'x', 9)
  const x = w / 2 - Math.min(140, w * 0.14)
  SIDES.forEach((sx) => {
    SIDES.forEach((sz) => k.rod(m, [sx * (x + 40), 0, sz * (d / 2 - 24)], [sx * x, h - 34, sz * (d / 2 - 70)], 14, 21))
    k.box(m, 36, 36, d - 100, sx * x, h - 54, 0, 6)
  })
  k.box(m, 2 * x, 40, 22, 0, h - 56, 0, 6)
}

const ldesk: Build = (k, s, color) => {
  const { w, d, h } = s
  const arm = Math.max(20, Math.min(L_ARM.ldesk!, w - 100, d - 100)), t = 28, under = h - t
  const hw = w / 2, hd = d / 2
  k.board(wood(color), [[-hw, -hd], [hw, -hd], [hw, hd], [hw - arm, hd], [hw - arm, -hd + arm], [-hw, -hd + arm]], t, h, 'x', 4)
  deskFrame(k, -hw + 40, -hd + 25, -hd + arm - 25, under)
  // The same frame turned across the end of the short side.
  const b = 28, x0 = hw - arm + 25, x1 = hw - 25, z = hd - 40
  for (const x of [x0 + b / 2, x1 - b / 2]) k.box(BLACK, b, under, b, x, under / 2, z, 3)
  for (const y of [under - b / 2, b / 2]) k.box(BLACK, x1 - x0 - 2 * b, b, b, (x0 + x1) / 2, y, z, 3)
  k.box(BLACK, b, under, b, hw - 40, under / 2, -hd + 40, 3)
  k.box(BLACK, w - 110, 40, 20, 0, under - 25, -hd + 40, 3)
  k.box(BLACK, 20, 40, d - 110, hw - 40, under - 25, 0, 3)
}

const roundtable: Build = (k, { w, d, h }, color) => {
  const r = Math.min(w, d) / 2, m = wood(color), white = gloss('#f1efea')
  k.lathe(m, [[0, h - 30], [r - 40, h - 30], [r - 6, h - 14], [r, h - 6], [r - 4, h], [0, h]])
  const b = r * 0.56
  k.lathe(white, [[0, 0], [b, 0], [b, 8], [b * 0.8, 22], [b * 0.42, 50], [b * 0.2, 110], [42, h * 0.4], [44, h * 0.6], [70, h * 0.84], [r * 0.4, h - 30], [0, h - 30]])
}

const ironing: Build = (k, { w, d, h }, color) => {
  const hw = w / 2, hd = d / 2
  const outline: [number, number][] = [[-hw, -hd * 0.8], [-hw + 40, -hd], [hw * 0.35, -hd], [hw * 0.75, -hd * 0.72], [hw * 0.95, -hd * 0.35], [hw, 0], [hw * 0.95, hd * 0.35], [hw * 0.75, hd * 0.72], [hw * 0.35, hd], [-hw + 40, hd], [-hw, hd * 0.8]]
  k.board(fabric(color), outline.map(([x, z]): [number, number] => [x, -z]).reverse(), 30, h, 'x', 10)
  const f = hd - 20, y = h - 32
  for (const [a, b, z] of [[-1, 1, f * 0.6], [1, -1, f * 0.4]] as const) {
    SIDES.forEach((sz) => k.rod(STEEL, [a * w * 0.3, 14, sz * z], [b * w * 0.28, y, sz * z * 0.8], 11))
    k.rod(STEEL, [a * w * 0.3, 14, -f], [a * w * 0.3, 14, f], 12)
    SIDES.forEach((sz) => k.rod(RUBBER, [a * w * 0.3, 14, sz * (f - 25)], [a * w * 0.3, 14, sz * f], 14))
  }
}

/* ---------------- kitchen ---------------- */

const hood: Build = (k, { w, d, h }, color) => {
  const m = metal(color), lip = Math.min(55, h * 0.2), rise = h * 0.28
  k.box(m, w, lip, d, 0, lip / 2, 0, 4)
  // Sloped canopy up to the chimney.
  const cw = Math.min(320, w * 0.45), cd = Math.min(280, d * 0.6), cz = -d / 2 + cd / 2
  k.taper(m, [w - 30, d - 20], [cw, cd], rise, lip, -d / 2)
  k.box(m, cw, h - lip - rise, cd, 0, lip + rise + (h - lip - rise) / 2, cz, 4)
  k.box(DARK_GLASS, w * 0.3, lip * 0.5, 4, 0, lip / 2, d / 2 - 1, 1)
  for (let i = -1; i <= 1; i++) k.disc(glow('#dfeaf5'), 4, 3, i * 40, lip / 2, d / 2 - 0.5, 'z')
  SIDES.forEach((sx) => k.box(BLACK, w * 0.4, 4, d * 0.65, sx * w * 0.22, 2, 0, 1))
}

/** Bar handle across the front, inside the item's depth. */
function bar(k: Kit, m: Mat, x: number, y: number, z: number, len: number, upright = false) {
  const half = len / 2, u = (t: number): [number, number, number] => (upright ? [x, y + t, z] : [x + t, y, z])
  k.rod(m, u(-half), u(half), 7)
  for (const t of [-half + 20, half - 20]) {
    const [px, py] = u(t)
    k.rod(m, [px, py, z - 26], [px, py, z], 5)
  }
}

const oven: Build = (k, { w, d, h }, color) => {
  const panel = Math.min(110, h * 0.2), f = d / 2 - 36
  k.box(paint(tone(color, 0.03)), w - 6, h - 4, d - 40, 0, h / 2, -20)
  k.box(STEEL, w, panel, 24, 0, h - panel / 2, f - 6, 3)
  k.box(DARK_GLASS, w * 0.3, panel * 0.5, 4, 0, h - panel / 2, f + 6, 1)
  for (let i = -1; i <= 1; i++) k.box(glow('#cfe6ff'), 16, 4, 2, i * 26, h - panel / 2, f + 8.5, 0.5)
  SIDES.forEach((sx) => k.disc(BLACK, Math.min(22, panel * 0.3), 24, sx * w * 0.32, h - panel / 2, f + 16, 'z'))
  const dh = h - panel - 10
  k.box(STEEL, w, dh, 22, 0, dh / 2 + 2, f - 7, 3)
  k.box(DARK_GLASS, w - 24, dh - 24, 6, 0, dh / 2 + 2, f + 5, 2)
  k.box(glass('#2b2622'), w * 0.68, dh * 0.52, 3, 0, dh * 0.42, f + 8, 1)
  for (let i = 0; i < 3; i++) k.box(metal('#6d6a66'), w * 0.64, 3, 2, 0, dh * (0.28 + i * 0.14), f + 10, 0.5)
  bar(k, STEEL, 0, dh - 45, d / 2 - 8, w * 0.8)
}

const microwave: Build = (k, { w, d, h }, color) => {
  const f = d / 2 - 28, side = Math.min(110, w * 0.24)
  k.box(paint(color), w, h - 12, d - 34, 0, 12 + (h - 12) / 2, -17, 10)
  k.box(DARK_GLASS, w - side - 14, h - 40, 14, -side / 2, 12 + (h - 12) / 2, f - 3, 5)
  k.box(glass('#3a3f45'), (w - side) * 0.72, (h - 40) * 0.62, 3, -side / 2 - 8, 12 + (h - 12) / 2, f + 4.5, 1)
  bar(k, STEEL, w / 2 - side - 16, 12 + (h - 12) / 2, d / 2 - 8, h * 0.6, true)
  const px = w / 2 - side / 2 - 2
  k.box(DARK_GLASS, side - 18, h - 40, 10, px, 12 + (h - 12) / 2, f - 4, 3)
  k.box(glow('#8fe0c0'), side * 0.5, h * 0.07, 2, px, h * 0.8, f + 2, 0.5)
  for (let r = 0; r < 3; r++) for (let c = -1; c <= 1; c++) k.box(paint('#8b9197'), side * 0.14, h * 0.04, 2, px + c * side * 0.22, h * (0.62 - r * 0.09), f + 2, 0.5)
  k.disc(STEEL, side * 0.2, 14, px, h * 0.27, f + 7, 'z')
  corners((sx, sz) => k.disc(RUBBER, 14, 14, sx * (w / 2 - 40), 7, sz * (d / 2 - 60)))
}

const dishwasher: Build = (k, { w, d, h }, color) => {
  const m = metal(color), kick = Math.min(90, h * 0.11), f = d / 2 - 32
  k.box(paint('#5d636a'), w - 10, h - kick, d - 50, 0, kick + (h - kick) / 2, -20)
  k.box(RUBBER, w - 40, kick, d - 100, 0, kick / 2, -20)
  const top = Math.min(110, h * 0.14)
  k.box(m, w - 4, h - kick - top - 4, 24, 0, kick + (h - kick - top - 4) / 2, f - 8, 5)
  k.box(m, w - 4, top, 24, 0, h - top / 2, f - 8, 5)
  k.box(DARK_GLASS, w * 0.34, top * 0.34, 3, 0, h - top / 2, f + 4.5, 1)
  k.box(glow('#cfe6ff'), 34, 6, 2, 0, h - top / 2, f + 6.5, 0.5)
  SIDES.forEach((sx) => [0, 1].forEach((i) => k.disc(STEEL, 8, 6, sx * (w * 0.27 + i * 30), h - top / 2, f + 6, 'z')))
  bar(k, STEEL, 0, h - top - 45, d / 2 - 8, w * 0.8)
}

const ricecooker: Build = (k, { w, d, h }, color) => {
  const r = Math.min(w, d) / 2 - 8, sx = (w / 2 - 6) / r, sz = (d / 2 - 14) / r, body = gloss(color), z = -6
  k.lathe(RUBBER, [[0, 0], [r * 0.72, 0], [r * 0.72, 10], [0, 10]], 0, 0, z, sx, sz)
  k.lathe(body, [[0, 8], [r * 0.8, 8], [r * 0.93, h * 0.12], [r, h * 0.35], [r * 0.99, h * 0.62], [r * 0.95, h * 0.7], [0, h * 0.7]], 0, 0, z, sx, sz)
  k.lathe(STEEL, [[0, h * 0.7], [r * 0.955, h * 0.7], [r * 0.955, h * 0.73], [0, h * 0.73]], 0, 0, z, sx, sz)
  k.lathe(body, [[r * 0.94, h * 0.73], [r * 0.9, h * 0.82], [r * 0.7, h * 0.9], [r * 0.35, h * 0.94], [0, h * 0.95]], 0, 0, z, sx, sz)
  k.disc(BLACK, r * 0.14, h * 0.05, 0, h * 0.955, z - d * 0.2)
  k.soft(paint('#50565c'), w * 0.42, h * 0.07, d * 0.13, 0, h * 0.95, z + d * 0.14, { r: 8 })
  k.soft(DARK_GLASS, w * 0.42, h * 0.3, 26, 0, h * 0.38, d / 2 - 15, { r: 10, bend: -6 })
  k.box(glow('#ffb074'), w * 0.14, h * 0.05, 3, 0, h * 0.43, d / 2 - 2, 1)
}

const kettle: Build = (k, { w, d, h }, color) => {
  const r = Math.min(d / 2 - 2, w * 0.36), m = metal(color), x = -w / 2 + r + w * 0.1
  k.lathe(RUBBER, [[0, 0], [r, 0], [r, h * 0.06], [r * 0.9, h * 0.08], [0, h * 0.08]], x)
  k.lathe(m, [[0, h * 0.08], [r * 0.97, h * 0.08], [r * 0.99, h * 0.14], [r * 0.9, h * 0.5], [r * 0.72, h * 0.8], [r * 0.68, h * 0.86], [0, h * 0.86]], x)
  k.lathe(RUBBER, [[r * 0.67, h * 0.86], [r * 0.6, h * 0.91], [r * 0.15, h * 0.93], [r * 0.15, h * 0.97], [r * 0.12, h], [0, h]], x)
  k.rod(m, [x - r * 0.6, h * 0.62, 0], [-w / 2 + 10, h * 0.84, 0], r * 0.26, r * 0.12)
  const hx = w / 2 - 14
  k.soft(RUBBER, hx - x - r * 0.5, h * 0.07, 24, (hx + x + r * 0.5) / 2, h * 0.83, 0, { r: 8 })
  k.rod(RUBBER, [hx - 4, h * 0.85, 0], [hx - 10, h * 0.3, 0], 12, 10)
  k.rod(RUBBER, [hx - 10, h * 0.32, 0], [x + r * 0.9, h * 0.2, 0], 10, 8)
}

const island: Build = (k, { w, d, h }, color) => {
  const top = stone('#f1efeb'), body = paint(color), t = 40, kick = 80
  k.board(top, roundRect(w, d, 6), t, h, 'x', 4)
  // Overhang at the back for stools; doors and drawers face the front.
  const bd = Math.max(40, d - Math.min(280, d * 0.3)), bz = d / 2 - bd / 2 - 40, bh = h - t - kick, bw = w - 60
  k.box(RUBBER, bw - 60, kick, bd - 60, 0, kick / 2, bz - 10)
  k.box(body, bw, bh, bd, 0, kick + bh / 2, bz)
  SIDES.forEach((sx) => k.box(body, 30, h - t, d - 50, sx * (w / 2 - 25), (h - t) / 2, 0, 3))
  const n = count(bw, 480, 1, 6), f = bz + bd / 2
  fronts(bw - 20, n, 5, (x, fw, i) => {
    const dh = bh * 0.24
    k.box(body, fw, dh - 5, 18, x, h - t - dh / 2 - 4, f + 6, 3)
    k.box(body, fw, bh - dh - 8, 18, x, kick + (bh - dh) / 2, f + 6, 3)
    bar(k, BRASS, x, h - t - dh / 2 - 4, f + 32, Math.min(160, fw * 0.5))
    bar(k, BRASS, x + (i % 2 ? -1 : 1) * (fw / 2 - 40), kick + (bh - dh) * 0.72, f + 32, Math.min(160, bh * 0.3), true)
  })
}

/* ---------------- storage ---------------- */

const tvconsole: Build = (k, s, color) => {
  const { w, d, h } = s
  const m = wood(color), leg = Math.min(130, h * 0.3), t = 20, bh = h - leg, inner = w - 2 * t
  k.box(m, w, t, d, 0, h - t / 2, 0, 5)
  k.box(m, w, t, d, 0, leg + t / 2, 0, 5)
  SIDES.forEach((sx) => k.box(m, t, bh, d, sx * (w / 2 - t / 2), leg + bh / 2, 0, 5))
  k.box(paint(tone(color, -0.14)), inner, bh - 2 * t, 10, 0, leg + bh / 2, -d / 2 + 12)
  // Slatted doors either side of an open shelf.
  const side = inner * 0.33
  SIDES.forEach((sx) => {
    const x = sx * (inner / 2 - side / 2)
    k.box(m, side, bh - 2 * t, 14, x, leg + bh / 2, d / 2 - 28, 2)
    fronts(side - 8, count(side, 32, 4, 40), 9, (q, sw) => k.box(m, sw, bh - 2 * t - 8, 12, x + q, leg + bh / 2, d / 2 - 16, 3))
    k.box(m, t, bh - 2 * t, d - 40, sx * (inner / 2 - side - t / 2), leg + bh / 2, -8)
  })
  k.box(m, inner - 2 * side - 2 * t, 16, d - 50, 0, leg + bh * 0.52, -10)
  splayedLegs(k, m, s, leg + 2, 22, 30, 25)
}

const shoe: Build = (k, s, color) => {
  const { w, d, h } = s
  const m = wood(color), leg = Math.min(120, h * 0.14), bh = h - leg, body = d - 28
  k.box(m, w, 22, d, 0, h - 11, 0, 6)
  k.box(m, w - 6, bh - 20, body, 0, leg + (bh - 20) / 2, -14, 4)
  const cols = count(w, 420, 1, 4), rows = count(bh, 420, 1, 5), fh = (bh - 34) / rows
  fronts(w - 18, cols, 5, (x, fw) => {
    for (let r = 0; r < rows; r++) {
      // Flaps with a finger slot along the top.
      const y = leg + 6 + r * fh + fh / 2
      k.box(paint(color), fw, fh - 5, 18, x, y, d / 2 - 20, 4)
      k.box(RUBBER, Math.min(120, fw * 0.35), 16, 3, x, y + fh / 2 - 26, d / 2 - 11, 1)
    }
  })
  splayedLegs(k, m, s, leg + 2, 20, 25, 15)
}

const bedside: Build = (k, s, color) => {
  const { w, d, h } = s
  const m = wood(color), leg = Math.min(150, h * 0.28), bh = h - leg, n = count(bh, 190, 1, 4), fh = (bh - 40) / n
  k.box(m, w, bh, d - 26, 0, leg + bh / 2, -13, 10)
  for (let i = 0; i < n; i++) {
    const y = leg + 20 + fh * i + fh / 2
    k.box(paint(color), w - 40, fh - 6, 16, 0, y, d / 2 - 22, 4)
    k.disc(BRASS, 12, 14, 0, y, d / 2 - 7, 'z')
  }
  splayedLegs(k, m, s, leg + 4, 20, 20, 15)
}

const altar: Build = (k, s, color) => {
  const { w, d, h } = s
  const m = wood(color), dark = wood(tone(color, -0.05)), t = 34
  // Top with raised ends, carved apron, drawers and doors with round brass plates.
  k.box(m, w, t, d, 0, h - 26 - t / 2, 0, 6)
  SIDES.forEach((sx) => {
    k.box(m, 60, 26, d, sx * (w / 2 - 30), h - 22, 0, 10)
    k.box(m, 26, 40, d, sx * (w / 2 - 13), h - 20, 0, 10)
  })
  const top = h - 26 - t, bw = w - 90, foot = Math.min(90, h * 0.1), bh = top - foot, f = d / 2 - 40
  k.box(m, bw, bh, d - 70, 0, foot + bh / 2, -5, 4)
  k.box(dark, bw + 30, 26, d - 40, 0, top - 13, 0, 8)
  k.box(dark, bw + 30, 30, d - 40, 0, foot + 15, 0, 8)
  corners((sx, sz) => k.box(dark, 56, foot, 56, sx * (bw / 2 - 15), foot / 2, sz * (d / 2 - 50), 10))
  const dh = bh * 0.2, n = count(bw, 380, 2, 5)
  fronts(bw - 40, n, 10, (x, fw) => {
    k.box(dark, fw, dh - 14, 16, x, top - 30 - dh / 2, f + 4, 4)
    k.disc(BRASS, 15, 6, x, top - 30 - dh / 2, f + 14, 'z')
    k.ring(BRASS, 14, 2.5, x, top - 42 - dh / 2, f + 20)
  })
  const doorH = bh - dh - 74, y = foot + 34 + doorH / 2
  fronts(bw - 40, 2, 4, (x, fw) => {
    k.box(m, fw, doorH, 16, x, y, f + 4, 4)
    k.box(dark, fw - 70, doorH - 70, 8, x, y, f + 12, 4)
    k.box(m, fw - 100, doorH - 100, 8, x, y, f + 14, 4)
  })
  const plate = Math.min(70, doorH * 0.2)
  k.disc(BRASS, plate, 4, 0, y, f + 18, 'z')
  SIDES.forEach((sx) => k.ring(BRASS, plate * 0.28, 3.5, sx * plate * 0.45, y - 6, f + 24))
}

/* ---------------- bathroom and gadgets ---------------- */

const towelrack: Build = (k, { w, d, h }, color) => {
  const m = metal(color), r = Math.min(9, h * 0.18), y = h / 2
  SIDES.forEach((sx) => {
    const x = sx * (w / 2 - Math.min(26, h / 2))
    k.disc(m, Math.min(26, h / 2), 10, x, y, -d / 2 + 5, 'z')
    k.rod(m, [x, y, -d / 2 + 5], [x, y, d / 2 - r], r)
  })
  for (const z of [d / 2 - r, 0]) k.rod(m, [-w / 2 + 8, y, z], [w / 2 - 8, y, z], r)
}

const heater: Build = (k, { w, d, h }, color) => {
  const r = Math.min(w, d) / 2 - 4, pipe = Math.min(50, h * 0.08), sx = (w / 2 - 2) / r, sz = (d / 2 - 6) / r
  const e = Math.min(60, h * 0.12)
  k.lathe(gloss(color), [[0, pipe], [r - e, pipe], [r - e * 0.3, pipe + e * 0.3], [r, pipe + e], [r, h - e], [r - e * 0.3, h - e * 0.3], [r - e, h], [0, h]], 0, 0, -4, sx, sz)
  k.lathe(STEEL, [[r + 0.5, h * 0.3], [r + 1.5, h * 0.3], [r + 1.5, h * 0.312], [r + 0.5, h * 0.312]], 0, 0, -4, sx, sz)
  k.disc(DARK_GLASS, Math.min(38, w * 0.09), 12, 0, h * 0.21, d / 2 - 8, 'z')
  k.box(glow('#ff9a5c'), 14, 4, 3, 0, h * 0.21, d / 2 - 2, 0.5)
  SIDES.forEach((q) => {
    k.rod(metal('#c58a5a'), [q * w * 0.15, 0, -d * 0.1], [q * w * 0.15, pipe + 6, -d * 0.1], 10)
    k.disc(paint(q < 0 ? '#c8453b' : '#3b74c8'), 16, 10, q * w * 0.15, pipe - 8, -d * 0.1)
  })
}

const robovac: Build = (k, { w, d, h }, color) => {
  const m = gloss(color), trim = paint(tone(color, -0.1))
  // Washing tower with a cave at the bottom that the robot half parks in.
  const td = d * 0.62, tz = -d / 2 + td / 2, cave = Math.min(130, h * 0.32), wall = w * 0.05
  k.soft(m, w, h - cave, td, 0, cave + (h - cave) / 2, tz, { r: 32 })
  SIDES.forEach((sx) => k.box(m, wall, cave + 40, td - 20, sx * (w / 2 - wall / 2 - 2), (cave + 40) / 2, tz, 6))
  k.box(RUBBER, w - 2 * wall, cave + 20, 20, 0, (cave + 20) / 2, -d / 2 + 14)
  k.box(trim, w - 10, 10, d - 10, 0, 5, 0, 4)
  k.box(trim, w * 0.8, 4, 20, 0, h * 0.8, tz + td / 2 - 6, 1)
  k.box(DARK_GLASS, w * 0.28, 5, td * 0.3, 0, h - 1, tz, 2)
  const r = Math.min((w - 2 * wall) / 2 - 8, d * 0.4), rh = Math.min(92, cave - 16), rz = d / 2 - r - 4
  k.lathe(RUBBER, [[0, 12], [r - 6, 12], [r, 22], [r, rh * 0.55], [0, rh * 0.55]], 0, 0, rz)
  k.lathe(m, [[r, rh * 0.55], [r, rh * 0.8], [r - 6, rh * 0.88], [0, rh * 0.88]], 0, 0, rz)
  k.disc(trim, r * 0.24, rh * 0.22, 0, rh * 0.95, rz + r * 0.1)
  k.box(glow('#bfe3ff'), 30, 4, 3, 0, rh * 0.68, d / 2 - 4, 1)
}

const pc: Build = (k, { w, d, h }, color) => {
  const m = paint(color), foot = 14, y = foot + (h - foot) / 2, bh = h - foot
  corners((sx, sz) => k.box(RUBBER, 30, foot, 50, sx * (w / 2 - 28), foot / 2, sz * (d / 2 - 60)))
  k.box(m, w - 8, bh, d - 16, 0, y, -6, 6)
  // Glass side with the glow of the parts behind it.
  k.box(DARK_GLASS, 5, bh - 40, d - 70, -w / 2 + 3, y, -6, 2)
  k.box(BLACK, w - 24, bh - 24, 8, 0, y, d / 2 - 11, 4)
  const r = Math.min(w * 0.36, bh * 0.14)
  for (let i = -1; i <= 1; i++) {
    const fy = y + i * r * 2.25
    k.ring(glow('#7db7ff'), r, 3, 0, fy, d / 2 - 5)
    k.disc(RUBBER, r * 0.35, 6, 0, fy, d / 2 - 6, 'z')
    for (let b = 0; b < 7; b++) k.box(RUBBER, r * 0.6, r * 0.28, 3, ...spoke((b / 7) * Math.PI * 2, r * 0.62, fy, d / 2 - 6), 1)
  }
  k.disc(glow('#ffffff'), 5, 3, w * 0.3, h - 1.5, d / 2 - 40)
}
const spoke = (a: number, r: number, y: number, z: number): [number, number, number] => [Math.cos(a) * r, y + Math.sin(a) * r, z]

/* ---------------- lookup ---------------- */

/** By item type first, so flats saved before a piece had its own model pick it up too. */
const BY_TYPE: Record<string, Build> = {
  hood, oven, microwave, dishwasher, ricecooker, kettle, island, ironing,
  towelrack, heater, tvconsole, shoe, altar, robovac, bedside, pc,
  officechair, coffee, sidetable, bench, desk, dressing, bedstorage: bed(true),
}
const BY_SHAPE: Partial<Record<Shape, Build>> = {
  sofa, lsofa, bed: bed(false), bunk, chair, table: dining, ldesk, roundtable,
}

const builder = (type: string, shape: Shape): Build | undefined => (Object.hasOwn(BY_TYPE, type) ? BY_TYPE[type] : BY_SHAPE[shape])

/** Whether an item has a detailed model rather than a simple stand-in. */
export const hasModel = (type: string, shape: Shape) => !!builder(type, shape)

/** Detailed model in metres, one part per material, or null when there is none. */
export function furnitureModel(type: string, shape: Shape, size: Size, color: string): ModelPart[] | null {
  const build = builder(type, shape)
  if (!build) return null
  const k = new Kit()
  build(k, size, color)
  return k.build()
}
