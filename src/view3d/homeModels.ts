import { clear, fabric, glass, gloss, glow, leaf, metal, mirror, paint, roundRect, satin, shade, tone, wood, type Kit, type Mat } from './kit'
import { BLACK, BRASS, DARK_GLASS, RUBBER, SIDES, STEEL, bar, corners, count, fronts, splayedLegs, type Build } from './modelParts'

/* Models named after the catalogue shape they draw. */

const CHROME = metal('#d9dde1')
const CERAMIC = gloss('#fbfbf9')

/** Repeatable random numbers, so an item looks the same every time it is drawn. */
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}

/** Open-topped basin: four walls and a floor, `t` thick. */
function tray(k: Kit, m: Mat, w: number, h: number, d: number, x: number, bottom: number, z: number, t: number) {
  k.box(m, w, t, d, x, bottom + t / 2, z, 3)
  SIDES.forEach((s) => {
    k.box(m, t, h, d, x + s * (w / 2 - t / 2), bottom + h / 2, z, 4)
    k.box(m, w, h, t, x, bottom + h / 2, z + s * (d / 2 - t / 2), 4)
  })
}

/** Swan-neck tap standing at (x, y, z) and reaching forward. */
function tap(k: Kit, x: number, y: number, z: number, h: number, reach: number) {
  const r = reach / 2
  k.disc(CHROME, 24, 8, x, y + 4, z)
  k.rod(CHROME, [x, y, z], [x, y + h - r, z], 12)
  let from: [number, number, number] = [x, y + h - r, z]
  for (let i = 1; i <= 14; i++) {
    const a = (i / 14) * Math.PI
    const to: [number, number, number] = [x, y + h - r + Math.sin(a) * r, z + r - Math.cos(a) * r]
    k.rod(CHROME, from, to, 11)
    from = to
  }
  k.rod(CHROME, from, [x, from[1] - 30, from[2]], 11, 13)
  k.rod(CHROME, [x + 10, y + 45, z], [x + 65, y + 70, z], 8, 6)
}

/* ---------------- kitchen and laundry ---------------- */

export const sink: Build = (k, { w, d, h }, color) => {
  const m = metal(color), bw = w * 0.56, bx = -w / 2 + bw / 2 + 25, bd = Math.max(20, d - 110), bz = 30
  tray(k, m, bw, h - 4, bd, bx, 0, bz, 10)
  // Deck around the bowl, with drainer ridges beside it.
  const top = h - 4, right = bx + bw / 2, z0 = bz - bd / 2, z1 = bz + bd / 2
  k.box(m, 26, 8, d, -w / 2 + 13, top, 0, 3)
  k.box(m, w / 2 - right + 4, 8, d, (w / 2 + right) / 2 - 2, top, 0, 3)
  k.box(m, bw + 8, 8, z0 + d / 2 + 4, bx, top, (z0 - d / 2) / 2 + 2, 3)
  k.box(m, bw + 8, 8, d / 2 - z1 + 4, bx, top, (z1 + d / 2) / 2 - 2, 3)
  const dw = w / 2 - right - 50
  for (let i = 0; i < 7; i++) k.box(m, dw, 5, 7, right + 25 + dw / 2, h - 1, bz - bd * 0.36 + (i * bd * 0.72) / 6, 2)
  k.disc(BLACK, 34, 6, bx, 12, bz)
  k.ring(CHROME, 36, 4, bx, 13, bz, 'y')
  tap(k, bx, h, -d / 2 + 38, 290, 170)
}

export const hob: Build = (k, { w, d, h }, color) => {
  const plate = h * 0.55
  k.box(paint('#2b2f33'), w - 50, plate, d - 50, 0, plate / 2, 0, 3)
  k.board(glass(color), roundRect(w, d, 14), 8, plate + 4, 'x', 2)
  const n = count(w, 330, 1, 5), top = plate + 4
  fronts(w - 30, n, 0, (x, fw) => {
    const r = Math.min(fw * 0.38, d * 0.3), z = -d * 0.08
    k.disc(STEEL, r * 0.62, 5, x, top + 2, z)
    k.disc(BLACK, r * 0.42, (h - top) * 0.6, x, top + (h - top) * 0.3, z)
    k.ring(BRASS, r * 0.43, 2, x, top + (h - top) * 0.45, z, 'y')
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a)
      k.rod(BLACK, [x + c * r, h - 5, z + s * r], [x + c * r * 0.35, h - 5, z + s * r * 0.35], 5)
      k.rod(BLACK, [x + c * r, top, z + s * r], [x + c * r, h - 4, z + s * r], 5)
    }
    k.ring(BLACK, r, 5, x, top + 5, z, 'y')
    k.disc(STEEL, Math.min(20, d * 0.06), h - top - 2, x, top + (h - top - 2) / 2, d / 2 - Math.min(40, d * 0.11))
  })
}

export const fridge: Build = (k, { w, d, h }, color) => {
  const m = satin(color), side = satin(tone(color, -0.08)), f = d / 2 - 60, foot = 30
  k.box(side, w, h - foot, d - 60, 0, foot + (h - foot) / 2, -30, 8)
  k.box(RUBBER, w - 40, foot + 10, d - 120, 0, (foot + 10) / 2, -30)
  // Freezer below, fridge above, with a dark line between the doors.
  const split = foot + (h - foot) * 0.36
  k.box(RUBBER, w - 16, h - foot - 20, 12, 0, foot + (h - foot) / 2, f + 2, 2)
  const door = (y0: number, y1: number) => k.box(m, w, y1 - y0, 34, 0, (y0 + y1) / 2, f + 18, 13)
  door(foot, split - 4)
  door(split + 4, h)
  const hx = -w / 2 + 45, len = Math.min(420, h * 0.24)
  bar(k, STEEL, hx, split + 50 + len / 2, d / 2 - 8, len, true)
  bar(k, STEEL, hx, split - 45 - len / 2, d / 2 - 8, len, true)
  k.box(DARK_GLASS, w * 0.16, h * 0.05, 3, w * 0.12, h * 0.78, f + 36, 1)
  for (let i = -1; i <= 1; i++) k.box(glow('#cfe6ff'), w * 0.02, 3, 2, w * 0.12 + i * w * 0.045, h * 0.78, f + 38, 0.5)
}

export const washer: Build = (k, { w, d, h }, color) => {
  const m = gloss(color), f = d / 2 - 34, foot = 18, panel = Math.min(130, h * 0.16)
  k.box(m, w, h - foot, d - 34, 0, foot + (h - foot) / 2, -17, 12)
  corners((sx, sz) => k.disc(RUBBER, 22, foot, sx * (w / 2 - 50), foot / 2, sz * (d / 2 - 70)))
  // Panel: soap drawer, dial and display.
  const py = h - panel / 2 - 6
  k.box(paint(tone(color, -0.05)), w - 14, 3, 3, 0, h - panel - 8, f + 1, 1)
  k.box(m, w * 0.27, panel * 0.62, 10, -w * 0.33, py, f + 2, 4)
  k.disc(CHROME, panel * 0.27, 20, 0, py, f + 9, 'z')
  k.disc(m, panel * 0.21, 24, 0, py, f + 11, 'z')
  k.box(DARK_GLASS, w * 0.28, panel * 0.48, 5, w * 0.29, py, f + 1, 2)
  for (let i = 0; i < 3; i++) k.box(glow('#cfe6ff'), w * 0.03, 5, 2, w * (0.22 + i * 0.05), py, f + 4, 0.5)
  // Porthole: chrome ring, dark seal and domed glass.
  const r = Math.min(w * 0.33, (h - panel - foot) * 0.42), y = foot + (h - panel - foot) / 2 + 10
  k.disc(paint(tone(color, -0.08)), r * 1.05, 6, 0, y, f + 2, 'z')
  k.ring(CHROME, r * 0.88, r * 0.12, 0, y, f + 8)
  k.disc(RUBBER, r * 0.82, 10, 0, y, f + 6, 'z')
  k.disc(DARK_GLASS, r * 0.77, 26, 0, y, f + 6, 'z')
  k.box(CHROME, r * 0.16, r * 0.5, 14, r * 0.93, y, f + 22, 5)
  k.box(paint(tone(color, -0.05)), w * 0.2, 60, 3, w * 0.33, foot + 50, f + 1, 1)
}

export const rack: Build = (k, { w, d, h }, color) => {
  const m = metal(color), r = 9, x = w / 2 - 12, z = d / 2 - 12, joint = paint('#eef0f1')
  // End frames cross like scissors, with a bar tier on top and another lower down.
  SIDES.forEach((sx) => {
    k.rod(m, [sx * x, 24, -z], [sx * x, h - 12, z], r)
    k.rod(m, [sx * (x - 20), 24, z], [sx * (x - 20), h - 12, -z], r)
    k.rod(m, [sx * x, h - 10, -z], [sx * x, h - 10, z], r)
    k.disc(joint, 24, 20, sx * (x - 10), h / 2, 0, 'z')
    SIDES.forEach((sz) => {
      k.disc(RUBBER, 22, 18, sx * (x - (sz > 0 ? 20 : 0)), 22, sz * z, 'z')
      k.soft(joint, 28, 24, 34, sx * x, h - 12, sz * (z - 5), { r: 9 })
    })
  })
  SIDES.forEach((sz) => k.rod(m, [-x, 60, sz * z * 0.92], [x, 60, sz * z * 0.92], 7))
  const bars = count(d, 85, 3, 14)
  for (let i = 0; i < bars; i++) {
    const q = -z + (i * 2 * z) / (bars - 1)
    k.rod(m, [-x, h - 10, q], [x, h - 10, q], 5)
  }
  for (let i = -1; i <= 1; i++) k.rod(m, [-x, h * 0.42, i * z * 0.2], [x, h * 0.42, i * z * 0.2], 5)
}

export const stool: Build = (k, { w, d, h }, color) => {
  const r = Math.min(w, d) / 2, sx = w / 2 / r, sz = d / 2 / r
  const pad = Math.min(70, h * 0.15)
  k.lathe(CHROME, [[0, 0], [r * 0.94, 0], [r * 0.96, 6], [r * 0.7, 16], [r * 0.2, 26], [30, 44], [0, 44]], 0, 0, 0, sx, sz)
  k.rod(CHROME, [0, 20, 0], [0, h * 0.55, 0], 26)
  k.rod(CHROME, [0, h * 0.5, 0], [0, h - pad, 0], 17)
  k.ring(CHROME, r * 0.62, 9, 0, h * 0.36, 0, 'y')
  k.rod(CHROME, [0, h * 0.36, -r * 0.62], [0, h * 0.36, r * 0.62], 8)
  k.lathe(fabric(color), [[0, h - pad], [r * 0.86, h - pad], [r * 0.98, h - pad * 0.75], [r, h - pad * 0.45], [r * 0.95, h - pad * 0.14], [r * 0.82, h - 1], [r * 0.4, h - 4], [0, h - 6]], 0, 0, 0, sx, sz)
}

/* ---------------- bathroom ---------------- */

export const shower: Build = (k, { w, d, h }) => {
  const pane = clear('#cfe6ec'), t = 8, x = w / 2 - t / 2 - 6, z = d / 2 - t / 2 - 6
  k.box(CERAMIC, w, 45, d, 0, 22.5, 0, 12)
  k.box(paint('#e4e8ea'), w - 110, 3, d - 110, 0, 46, 0, 1)
  k.disc(CHROME, 45, 5, 0, 48, -d * 0.25)
  // Fixed side pane, and a front with a hinged door.
  k.box(pane, t, h - 60, d - 30, x, 45 + (h - 60) / 2, 0, 1)
  const fixed = w * 0.34
  k.box(pane, fixed, h - 60, t, -w / 2 + fixed / 2 + 8, 45 + (h - 60) / 2, z, 1)
  k.box(pane, w - fixed - 34, h - 75, t, fixed / 2 - 2, 52 + (h - 75) / 2, z, 1)
  k.box(CHROME, w, 24, 20, 0, h - 12, d / 2 - 10, 3)
  k.box(CHROME, 20, 24, d, w / 2 - 10, h - 12, 0, 3)
  k.box(CHROME, 20, h - 45, 20, w / 2 - 10, 45 + (h - 45) / 2, d / 2 - 10, 3)
  k.box(CHROME, 14, h - 45, 20, -w / 2 + 7, 45 + (h - 45) / 2, d / 2 - 10, 3)
  bar(k, CHROME, -w / 2 + fixed + 60, h * 0.5, d / 2 - 7, Math.min(360, h * 0.2), true)
  // Riser with a rain head, hand shower and mixer on the back wall.
  const bz = -d / 2 + 45, top = h - 60
  k.rod(CHROME, [0, h * 0.48, bz], [0, top, bz], 11)
  k.rod(CHROME, [0, top, bz], [0, top, bz + d * 0.34], 11)
  k.rod(CHROME, [0, top, bz + d * 0.34], [0, top - 45, bz + d * 0.34], 10)
  k.disc(CHROME, Math.min(125, w * 0.15), 12, 0, top - 50, bz + d * 0.34)
  k.soft(CHROME, Math.min(300, w * 0.4), 42, 42, 0, h * 0.48, bz, { r: 18 })
  SIDES.forEach((q) => k.rod(CHROME, [0, h * (q > 0 ? 0.9 : 0.52), -d / 2 + 2], [0, h * (q > 0 ? 0.9 : 0.52), bz], 9))
  k.rod(CHROME, [70, h * 0.62, bz + 20], [70, h * 0.72, bz + 45], 11, 13)
  k.disc(CHROME, 42, 22, 70, h * 0.73, bz + 55, 'z')
  k.rod(CHROME, [0, h * 0.66, bz], [70, h * 0.66, bz + 28], 8)
  k.rod(STEEL, [70, h * 0.62, bz + 20], [40, h * 0.48, bz + 10], 6)
}

export const toilet: Build = (k, { w, d, h }, color) => {
  const m = gloss(color), seat = Math.min(410, h * 0.55), tank = Math.min(185, d * 0.28)
  const len = d - tank + 20, z = d / 2 - len / 2, r = w / 2, sz = len / 2 / r
  // Skirted pan that flares up to an oval rim, with a closed seat.
  k.lathe(m, [[0, 0], [r * 0.62, 0], [r * 0.64, seat * 0.12], [r * 0.66, seat * 0.4], [r * 0.8, seat * 0.68], [r * 0.95, seat * 0.86], [r * 0.97, seat * 0.93], [0, seat * 0.93]], 0, 0, z, 1, sz)
  k.soft(m, w * 0.66, seat * 0.9, d * 0.5, 0, seat * 0.45, -d / 2 + d * 0.25 + 4, { r: 40 })
  k.lathe(m, [[0, seat * 0.94], [r * 0.98, seat * 0.94], [r, seat * 0.965], [r * 0.98, seat * 0.99], [0, seat * 0.99]], 0, 0, z, 1, sz)
  k.lathe(m, [[0, seat], [r * 0.96, seat], [r * 0.98, seat * 1.02], [r * 0.92, seat * 1.045], [r * 0.5, seat * 1.06], [0, seat * 1.065]], 0, 0, z, 1, sz)
  const th = h - seat * 0.9
  k.soft(m, w, th - 26, tank, 0, seat * 0.9 + (th - 26) / 2, -d / 2 + tank / 2, { r: 30 })
  k.soft(m, w, 34, tank + 6, 0, h - 21, -d / 2 + tank / 2 + 3, { r: 14 })
  k.disc(CHROME, 24, 8, 0, h - 4, -d / 2 + tank / 2)
}

export const basin: Build = (k, { w, d, h }, color) => {
  const unit = wood('#c9ab86'), base = h * 0.32, bowl = Math.min(140, h * 0.17), top = h - bowl, f = d / 2 - 34
  // Wall-hung vanity with two drawers, and a ceramic basin on top.
  k.box(unit, w - 10, top - base, d - 40, 0, base + (top - base) / 2, -16, 5)
  const dh = (top - base - 12) / 2
  for (const i of [0, 1]) {
    const y = base + 4 + dh / 2 + i * (dh + 4)
    k.box(unit, w - 14, dh, 18, 0, y, f + 4, 4)
    k.box(BLACK, w * 0.36, 9, 14, 0, y + dh / 2 - 26, f + 18, 3)
  }
  k.box(RUBBER, 40, base - 20, 40, 0, base - (base - 20) / 2, -d / 2 + 50, 18)
  const m = gloss(color), deck = 90
  k.box(m, w, bowl * 0.4, d, 0, top + bowl * 0.2, 0, 10)
  tray(k, m, w, bowl, Math.max(20, d - deck + 16), 0, top, deck / 2 - 8, 26)
  k.box(m, w, bowl, deck, 0, top + bowl / 2, -d / 2 + deck / 2, 8)
  k.disc(CHROME, 24, 5, 0, top + bowl * 0.4 + 2, deck / 2 - 10)
  tap(k, 0, h, -d / 2 + 45, 170, 120)
}

const mirrorCabinet: Build = (k, { w, d, h }, color) => {
  const body = paint(color), f = d / 2 - 12
  k.box(body, w, h, d - 22, 0, h / 2, -11, 4)
  fronts(w, count(w, 320, 1, 4), 3, (x, fw) => {
    k.box(CHROME, fw, h, 14, x, h / 2, f - 3, 2)
    k.box(mirror('#eef4f6'), fw - 8, h - 8, 6, x, h / 2, f + 5, 1)
  })
  k.box(glow('#fff4dd'), w - 40, 4, 10, 0, 1, f - 20, 1)
}

/* ---------------- screens and cooling ---------------- */

export const tv: Build = (k, { w, d, h }, color) => {
  const f = d / 2
  k.box(paint(color), w, h, Math.min(26, d * 0.6), 0, h / 2, f - Math.min(26, d * 0.6) / 2 - 3, 4)
  k.box(paint('#24282c'), w * 0.6, h * 0.55, d * 0.6, 0, h * 0.42, -d / 2 + d * 0.3, 8)
  k.box(DARK_GLASS, w - 12, h - 22, 4, 0, h / 2 + 5, f - 2, 1)
  k.box(BLACK, w, 10, 6, 0, 5, f - 3, 2)
  k.box(glow('#ff5a4f'), 8, 3, 2, 0, 5, f, 0.5)
}

export const monitor: Build = (k, { w, d, h }, color) => {
  const low = h * 0.27, sh = h - low, z = d * 0.12
  k.box(paint(color), w, sh, 24, 0, low + sh / 2, z, 6)
  k.box(DARK_GLASS, w - 12, sh - 20, 4, 0, low + sh / 2 + 4, z + 12, 1)
  k.soft(paint(color), w * 0.4, sh * 0.5, 34, 0, low + sh * 0.5, z - 22, { r: 14 })
  k.rod(STEEL, [0, 6, -d * 0.18], [0, low + sh * 0.5, -d * 0.12], 17)
  k.board(STEEL, roundRect(Math.min(260, w * 0.45), d, 30), 10, 10, 'x', 3)
}

export const aircon: Build = (k, { w, d, h }, color) => {
  const m = gloss(color), trim = paint(tone(color, -0.12))
  k.soft(m, w, h, d - 6, 0, h / 2, -3, { r: 42 })
  k.box(m, w - 24, h * 0.62, 12, 0, h * 0.62, d / 2 - 6, 5)
  k.box(trim, w - 40, 3, 5, 0, h * 0.295, d / 2 - 3, 1)
  // Outlet along the bottom with its flap tilted open.
  k.box(RUBBER, w - 90, h * 0.13, 10, 0, h * 0.17, d / 2 - 7, 2)
  k.box(m, w - 96, 6, h * 0.17, 0, h * 0.13, d / 2 - h * 0.1, 2, [0.5, 0, 0])
  for (let i = 0; i < 3; i++) k.box(trim, w - 80, 3, 6, 0, h - 1, -d * 0.2 + i * d * 0.13, 1)
  k.box(glow('#a8f0c0'), 10, 4, 3, w * 0.4, h * 0.38, d / 2 - 0.5, 0.5)
}

export const ceilingfan: Build = (k, { w, d, h }, color) => {
  const m = paint(color), R = Math.min(w, d) / 2, y = Math.min(120, h * 0.35)
  k.lathe(m, [[0, h - 50], [30, h - 50], [62, h - 20], [66, h], [0, h]])
  k.rod(m, [0, y, 0], [0, h - 20, 0], 13)
  k.lathe(m, [[0, y * 0.45], [105, y * 0.45], [118, y * 0.6], [112, y * 0.95], [70, y * 1.3], [24, y * 1.5], [0, y * 1.5]])
  k.lathe(shade('#fff3da'), [[0, 0], [50, 3], [88, y * 0.18], [100, y * 0.45], [0, y * 0.45]])
  const blade = wood('#b98f63'), len = Math.max(20, R - 130)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, c = Math.cos(a), s = -Math.sin(a)
    k.rod(m, [c * 90, y * 0.75, s * 90], [c * 170, y * 0.75, s * 170], 12, 9)
    const mid = R - len / 2 - 2
    k.soft(blade, len, 9, Math.min(135, R * 0.24), c * mid, y * 0.75, s * mid, { r: 4, rot: [0.2, a, 0] })
  }
}

export const standfan: Build = (k, { w, d, h }, color) => {
  const m = gloss(color), grey = metal('#aeb4ba'), r = Math.max(10, Math.min(w / 2 - 4, 225, h * 0.3)), y = h - r - 4
  const b = Math.min(w, d) / 2 - 2, z = d * 0.12
  k.lathe(m, [[0, 0], [b, 0], [b, 12], [b * 0.9, 24], [b * 0.3, 36], [28, 60], [0, 60]])
  k.rod(m, [0, 30, 0], [0, h * 0.45, 0], 19)
  k.rod(CHROME, [0, h * 0.42, 0], [0, y - 40, 0], 12)
  k.soft(m, 90, 70, 60, 0, y - 60, -10, { r: 22 })
  for (let i = -1; i <= 1; i++) k.disc(paint('#8b9197'), 7, 8, i * 22, y - 60, 21, 'z')
  k.soft(m, 130, 130, Math.min(170, d * 0.42), 0, y, z - 75, { r: 58 })
  // Cage: rings that bulge front and back, joined by thin spokes.
  const cage = Math.min(62, d * 0.15)
  k.ring(m, r, 5, 0, y, z)
  for (const s of SIDES) {
    for (const q of [0.8, 0.55, 0.3]) k.ring(grey, r * q, 1.8, 0, y, z + s * cage * Math.sqrt(1 - q * q))
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2, c = Math.cos(a), e = Math.sin(a)
      k.rod(grey, [c * r, y + e * r, z], [c * r * 0.7, y + e * r * 0.7, z + s * cage * 0.72], 1.6)
      k.rod(grey, [c * r * 0.7, y + e * r * 0.7, z + s * cage * 0.72], [c * r * 0.2, y + e * r * 0.2, z + s * cage], 1.6)
    }
  }
  k.disc(m, r * 0.2, 8, 0, y, z + cage, 'z')
  k.disc(m, r * 0.17, cage * 0.9, 0, y, z, 'z')
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4
    k.soft(satin('#9fc3d6'), r * 0.68, r * 0.52, 5, Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, z, { r: 2.4, rot: [0.3, 0, a] })
  }
}

/* ---------------- storage and decor ---------------- */

const SPINES = ['#e4ddd0', '#7c8f86', '#b5654a', '#3f5468']

export const shelf: Build = (k, { w, d, h }, color) => {
  const m = wood(color), t = 20, n = count(h, 350, 2, 12), rand = rng(9)
  k.box(paint(tone(color, -0.06)), w - 20, h - 20, 8, 0, h / 2, -d / 2 + 5)
  SIDES.forEach((sx) => k.box(m, t, h, d, sx * (w / 2 - t / 2), h / 2, 0, 3))
  const step = (h - t) / n, inner = w - 2 * t
  for (let i = 0; i <= n; i++) k.box(m, inner, t, d - 6, 0, t / 2 + i * step, 0, 3)
  // A few books, boxes and a vase, leaving open space.
  for (let i = 0; i < n; i++) {
    const y = t + i * step, room = step - t, dir = i % 2 ? -1 : 1
    if (room < 120 || d < 120) continue
    if (i % 3 === 2) {
      const bw = Math.min(280, inner * 0.42), bh = Math.min(180, room * 0.62)
      k.soft(fabric('#cbbda6'), bw, bh, d - 70, dir * (inner / 2 - bw / 2 - 20), y + bh / 2, 5, { r: 12 })
    } else {
      let x = 8
      const end = inner * (0.4 + rand() * 0.2)
      while (x < end) {
        const bw = 18 + rand() * 24, bh = room * (0.62 + rand() * 0.24), bd = Math.min(d - 60, 150 + rand() * 50)
        k.box(paint(SPINES[Math.floor(rand() * SPINES.length)]), bw, bh, bd, dir * (x + bw / 2 - inner / 2), y + bh / 2, d / 2 - 25 - bd / 2, 2)
        x += bw + 1.5
      }
    }
    if (i % 3 === 1) {
      const vh = room * 0.6, r = Math.min(55, d * 0.2)
      k.lathe(paint(SPINES[0]), [[0, 0], [r * 0.6, 0], [r, vh * 0.35], [r * 0.85, vh * 0.65], [r * 0.35, vh * 0.85], [r * 0.45, vh], [0, vh * 0.98]], dir * (inner * 0.32), y, 10)
    }
  }
}

export const drawers: Build = (k, s, color) => {
  const { w, d, h } = s, m = wood(color), leg = Math.min(130, h * 0.14), bh = h - leg
  k.box(m, w, bh, d - 28, 0, leg + bh / 2, -14, 6)
  k.box(m, w, 22, d - 6, 0, h - 11, -3, 6)
  const rows = count(bh, 210, 1, 8), fh = (bh - 40) / rows
  for (let i = 0; i < rows; i++) {
    const y = leg + 12 + fh * i + fh / 2
    // Small pair on top, full-width drawers below.
    fronts(w - 30, i === rows - 1 && w > 600 ? 2 : 1, 6, (x, fw) => {
      k.box(paint(color), fw, fh - 6, 16, x, y, d / 2 - 22, 4)
      const knobs = fw > 500 ? [-fw * 0.27, fw * 0.27] : [0]
      knobs.forEach((q) => k.disc(BRASS, 12, 14, x + q, y, d / 2 - 7, 'z'))
    })
  }
  splayedLegs(k, m, s, leg + 3, 22, 25, 15)
}

export const wardrobe: Build = (k, { w, d, h }, color) => {
  const m = wood(color), front = paint(color), kick = Math.min(70, h * 0.05), f = d / 2 - 36
  k.box(m, w, h - kick, d - 40, 0, kick + (h - kick) / 2, -20, 4)
  k.box(RUBBER, w - 40, kick, d - 100, 0, kick / 2, -20)
  const doors = count(w, 550, 1, 8), dh = h - kick - 12, y = kick + 4 + dh / 2
  fronts(w - 6, doors, 4, (x, fw, i) => {
    k.box(front, fw, dh, 14, x, y, f + 3, 3)
    // Raised frame around a flat panel.
    const rail = Math.min(70, fw * 0.17)
    SIDES.forEach((q) => {
      k.box(front, rail, dh, 8, x + q * (fw / 2 - rail / 2), y, f + 12, 2)
      k.box(front, fw, rail, 8, x, y + q * (dh / 2 - rail / 2), f + 12, 2)
    })
    const inside = i % 2 ? -1 : 1
    bar(k, BRASS, x + inside * (fw / 2 - rail / 2), y, d / 2 - 8, Math.min(320, h * 0.16), true)
  })
}

export const rug: Build = (k, { w, d, h }, color) => {
  const border = Math.min(90, w * 0.06, d * 0.08), low = Math.max(2, h - 2)
  k.board(fabric(tone(color, -0.1)), roundRect(w, d, 12), low, low, 'x', 1)
  k.board(fabric(color), roundRect(w - 2 * border, d - 2 * border, 4), h, h, 'x', 1)
  // Thin stripes near each end.
  SIDES.forEach((sx) => [0.6, 1.1].forEach((q) => k.box(fabric(tone(color, 0.1)), 14, 2, d - 2 * border - 60, sx * (w / 2 - border - border * q), h, 0, 0.5)))
}

export const lamp: Build = (k, { w, d, h }, color) => {
  const m = metal(color), r = Math.min(w, d) / 2, sh = Math.min(300, h * 0.22), y = h - sh
  k.lathe(m, [[0, 0], [r * 0.72, 0], [r * 0.72, 14], [r * 0.66, 22], [16, 28], [0, 28]])
  k.rod(m, [0, 20, 0], [0, h - 30, 0], 10)
  k.lathe(shade('#f4e8d0'), [[r, y], [r * 0.78, h]])
  k.ring(m, r - 2, 2.5, 0, y + 2, 0, 'y')
  k.ring(m, r * 0.78, 2.5, 0, h - 3, 0, 'y')
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    k.rod(m, [0, h - 30, 0], [Math.cos(a) * r * 0.78, h - 4, Math.sin(a) * r * 0.78], 2.5)
  }
  k.lathe(glow('#ffe9bd'), [[0, y + sh * 0.2], [28, y + sh * 0.34], [24, y + sh * 0.5], [12, y + sh * 0.62], [0, y + sh * 0.62]])
}

export const plant: Build = (k, { w, d, h }, color) => {
  const R = Math.min(w, d) / 2, pot = Math.min(h * 0.3, R * 1.5), pr = R * 0.66, rand = rng(5)
  const clay = paint('#e7e1d6'), trunk = wood('#7b5f45'), greens = [leaf(color), leaf(tone(color, 0.06)), leaf(tone(color, -0.05))]
  k.lathe(clay, [[0, 0], [pr * 0.72, 0], [pr * 0.78, pot * 0.05], [pr, pot * 0.92], [pr, pot], [pr * 0.9, pot], [pr * 0.88, pot * 0.88], [0, pot * 0.88]])
  k.disc(paint('#4a3a2d'), pr * 0.88, 8, 0, pot * 0.9, 0)
  // Three stems with leaves spiralling up, smaller toward the tip.
  const grow = h - pot
  for (const [i, tall] of [0.86, 0.68, 0.5].entries()) {
    const a = i * 2.1 + 0.4, lean = R * 0.2, tipY = pot + grow * tall
    const foot: [number, number, number] = [Math.cos(a) * pr * 0.25, pot * 0.88, Math.sin(a) * pr * 0.25]
    const tip: [number, number, number] = [Math.cos(a) * lean, tipY, Math.sin(a) * lean]
    k.rod(trunk, foot, tip, Math.min(12, R * 0.06), 4)
    const leaves = Math.round(15 * tall) + 3
    for (let j = 0; j < leaves; j++) {
      const t = 0.22 + (0.78 * j) / (leaves - 1), turn = a + j * 2.4
      const at: [number, number, number] = [foot[0] + (tip[0] - foot[0]) * t, foot[1] + (tip[1] - foot[1]) * t, foot[2] + (tip[2] - foot[2]) * t]
      // Long enough to reach the plant's width, but never past it.
      const reach = R - Math.hypot(at[0], at[2]) - 2
      const len = Math.min(reach * (1.02 - 0.3 * t), grow * 0.36)
      k.leaf(greens[(i + j) % 3], at, len, len * 0.62, turn, 0.55 + t * 0.35 + rand() * 0.15, 0.75)
    }
    if (i === 0) k.leaf(greens[1], tip, h - tipY, (h - tipY) * 0.5, a, Math.PI / 2, 0)
  }
}

export { mirrorCabinet as mirror }
