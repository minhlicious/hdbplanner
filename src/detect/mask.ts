/** Binary image helpers. A Mask is width*height bytes, 1 = foreground. */
export interface Mask {
  w: number
  h: number
  data: Uint8Array
}

export const createMask = (w: number, h: number): Mask => ({ w, h, data: new Uint8Array(w * h) })

/** Luminance from RGBA bytes. */
export function toGray(rgba: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const g = new Uint8Array(w * h)
  for (let i = 0, j = 0; i < g.length; i++, j += 4) {
    // Treat transparent pixels as white.
    const a = rgba[j + 3] / 255
    const l = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2]
    g[i] = Math.round(l * a + 255 * (1 - a))
  }
  return g
}

/** Otsu's threshold over a grayscale histogram. */
export function otsu(gray: Uint8Array): number {
  const hist = new Array(256).fill(0)
  for (const v of gray) hist[v]++
  const total = gray.length
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * hist[i]
  let sumB = 0, wB = 0, best = 0, threshold = 128
  for (let t = 0; t < 256; t++) {
    wB += hist[t]
    if (!wB) continue
    const wF = total - wB
    if (!wF) break
    sumB += t * hist[t]
    const mB = sumB / wB, mF = (sum - sumB) / wF
    const between = wB * wF * (mB - mF) ** 2
    if (between > best) { best = between; threshold = t }
  }
  return threshold
}

/** Dark pixels (ink) become foreground. */
export function threshold(gray: Uint8Array, w: number, h: number, t = otsu(gray)): Mask {
  const m = createMask(w, h)
  for (let i = 0; i < gray.length; i++) m.data[i] = gray[i] <= t ? 1 : 0
  return m
}

/** 1-D pass: out[i] = 1 if all (erode) / any (dilate) of src within ±r along the axis. */
function pass(src: Mask, r: number, horizontal: boolean, erode: boolean): Mask {
  const { w, h } = src
  const out = createMask(w, h)
  const [lines, len] = horizontal ? [h, w] : [w, h]
  const idx = horizontal ? (line: number, k: number) => line * w + k : (line: number, k: number) => k * w + line
  const prefix = new Int32Array(len + 1)
  for (let line = 0; line < lines; line++) {
    for (let k = 0; k < len; k++) prefix[k + 1] = prefix[k] + src.data[idx(line, k)]
    for (let k = 0; k < len; k++) {
      const lo = Math.max(0, k - r), hi = Math.min(len - 1, k + r)
      const count = prefix[hi + 1] - prefix[lo]
      // Outside the image counts as background for erosion.
      const v = erode ? (count === 2 * r + 1 ? 1 : 0) : count > 0 ? 1 : 0
      out.data[idx(line, k)] = v
    }
  }
  return out
}

/** Square-kernel morphology with radius r (kernel size 2r+1). */
export const erode = (m: Mask, r: number) => (r <= 0 ? m : pass(pass(m, r, true, true), r, false, true))
export const dilate = (m: Mask, r: number) => (r <= 0 ? m : pass(pass(m, r, true, false), r, false, false))
/** Removes features thinner than 2r+1 px (text, thin lines), keeps thick walls. */
export const open = (m: Mask, r: number) => dilate(erode(m, r), r)

export function invert(m: Mask): Mask {
  const out = createMask(m.w, m.h)
  for (let i = 0; i < m.data.length; i++) out.data[i] = m.data[i] ? 0 : 1
  return out
}

export function and(a: Mask, b: Mask): Mask {
  const out = createMask(a.w, a.h)
  for (let i = 0; i < a.data.length; i++) out.data[i] = a.data[i] & b.data[i]
  return out
}

/** 4-connected flood fill over foreground of `m` from (x, y). */
export function flood(m: Mask, x: number, y: number): Mask {
  const { w, h } = m
  const out = createMask(w, h)
  const start = y * w + x
  if (x < 0 || y < 0 || x >= w || y >= h || !m.data[start]) return out
  const stack = [start]
  out.data[start] = 1
  while (stack.length) {
    const i = stack.pop()!
    const px = i % w
    const n = [px > 0 ? i - 1 : -1, px < w - 1 ? i + 1 : -1, i - w, i + w]
    for (const j of n) {
      if (j < 0 || j >= w * h || out.data[j] || !m.data[j]) continue
      out.data[j] = 1
      stack.push(j)
    }
  }
  return out
}

export function count(m: Mask) {
  let c = 0
  for (const v of m.data) c += v
  return c
}

export function touchesBorder(m: Mask) {
  const { w, h, data } = m
  for (let x = 0; x < w; x++) if (data[x] || data[(h - 1) * w + x]) return true
  for (let y = 0; y < h; y++) if (data[y * w] || data[y * w + w - 1]) return true
  return false
}
