import { isCabinet, WORKTOP_THICKNESS } from './catalog'
import { FURNITURE, isFurniture, planParts } from './furniture'
import { pointInPolygon } from './geometry'
import { frontDir, widthDir } from './placement'
import type { PlacedItem, Vec2 } from './types'

/** Height of an item's top surface above the floor (worktop included). */
export function topOf(i: PlacedItem) {
  return i.elevation + i.size.h + (isCabinet(i) && i.props.worktop ? WORKTOP_THICKNESS : 0)
}

const defOf = (i: PlacedItem) => (isFurniture(i) ? FURNITURE.find((d) => d.type === i.props.type) : undefined)

/** Hangs on a wall at a fixed height (hood, aircon, water heater): never stacks and nothing stacks on it. */
export const isWallMounted = (i: PlacedItem) => !!defOf(i)?.wallMount

/** Height a stackable item returns to when it is not on top of anything. */
export const restHeight = (i: PlacedItem) => defOf(i)?.elevation ?? 0

/** Can other items sit on this one? Wall cabinets and wall-mounted furniture hang, so no. */
export const canHold = (i: PlacedItem) => {
  if (!isCabinet(i)) return !isWallMounted(i)
  const cat = i.props.category
  if (cat === 'gap') return i.props.worktop
  return cat !== 'wall' && cat !== 'wallcorner' && cat !== 'panel'
}

/** An appliance space is empty under its worktop: tall items (a washer) slide underneath, small ones sit on top. */
const fitsUnder = (space: PlacedItem, item?: PlacedItem) =>
  !!item && isCabinet(space) && space.props.category === 'gap' && item.size.h > space.size.h * 0.6

/** The highest item under point `p` that can hold things, or undefined. Pass `item` to let it slide under worktops over appliance spaces. */
export function surfaceUnder(p: Vec2, candidates: PlacedItem[], item?: PlacedItem): PlacedItem | undefined {
  let best: PlacedItem | undefined
  for (const c of candidates) {
    if (!canHold(c) || fitsUnder(c, item) || !planParts(c).some((fp) => pointInPolygon(p, fp))) continue
    if (!best || topOf(c) > topOf(best)) best = c
  }
  return best
}

/** Ids of every item resting on `root`, directly or on something that rests on it. */
export function stackedOn(root: PlacedItem, all: PlacedItem[]): PlacedItem[] {
  const out: PlacedItem[] = []
  const queue = [root]
  const seen = new Set([root.id])
  while (queue.length) {
    const base = queue.shift()!
    if (!canHold(base) || defOf(base)?.flat) continue
    const top = topOf(base), fps = planParts(base)
    for (const i of all) {
      if (seen.has(i.id) || isWallMounted(i) || Math.abs(i.elevation - top) > 2 || !fps.some((fp) => pointInPolygon(i.position, fp))) continue
      seen.add(i.id)
      out.push(i)
      queue.push(i)
    }
  }
  return out
}

/** Where an item sits relative to a base, so it can be carried along when the base moves or turns. */
export interface Carried {
  id: string
  local: Vec2
  dRot: number
  dElev: number
}

export function carriedBy(base: PlacedItem, kids: PlacedItem[]): Carried[] {
  const u = widthDir(base.rotation), f = frontDir(base.rotation)
  return kids.map((k) => {
    const r = { x: k.position.x - base.position.x, y: k.position.y - base.position.y }
    return { id: k.id, local: { x: r.x * u.x + r.y * u.y, y: r.x * f.x + r.y * f.y }, dRot: k.rotation - base.rotation, dElev: k.elevation - base.elevation }
  })
}

/** Puts carried items back on `base` after it moved. */
export function applyCarried(base: PlacedItem, carried: Carried[], find: (id: string) => PlacedItem | undefined) {
  const u = widthDir(base.rotation), f = frontDir(base.rotation)
  for (const c of carried) {
    const k = find(c.id)
    if (!k) continue
    k.position = { x: base.position.x + u.x * c.local.x + f.x * c.local.y, y: base.position.y + u.y * c.local.x + f.y * c.local.y }
    k.rotation = base.rotation + c.dRot
    k.elevation = base.elevation + c.dElev
  }
}

const SLACK = 5

/** Heights an item fills. An appliance space only fills its worktop; the space under it is meant to be filled. */
export function solidSpan(i: PlacedItem): [number, number] {
  if (isCabinet(i) && i.props.category === 'gap') {
    const top = i.elevation + i.size.h
    return i.props.worktop ? [top, top + WORKTOP_THICKNESS] : [top, top]
  }
  return [i.elevation, i.elevation + i.size.h]
}

/** Do two items occupy the same space? Touching (flush sides, one sitting on another) does not count. */
export function overlaps(a: PlacedItem, b: PlacedItem) {
  if (defOf(a)?.flat || defOf(b)?.flat) return false // furniture stands on rugs
  const [a0, a1] = solidSpan(a), [b0, b1] = solidSpan(b)
  if (a1 <= b0 + 1 || b1 <= a0 + 1) return false
  return planParts(a).some((pa) => planParts(b).some((pb) => convexOverlap(pa, pb)))
}

function convexOverlap(pa: Vec2[], pb: Vec2[]) {
  for (const poly of [pa, pb]) {
    for (let i = 0; i < 4; i++) {
      const e = { x: poly[(i + 1) % 4].x - poly[i].x, y: poly[(i + 1) % 4].y - poly[i].y }
      const len = Math.hypot(e.x, e.y) || 1
      const n = { x: -e.y / len, y: e.x / len }
      const proj = (ps: Vec2[]) => ps.map((p) => p.x * n.x + p.y * n.y)
      const A = proj(pa), B = proj(pb)
      if (Math.max(...A) - SLACK <= Math.min(...B) || Math.max(...B) - SLACK <= Math.min(...A)) return false
    }
  }
  return true
}

/** Ids of all items that overlap at least one other. */
export function overlapping(items: PlacedItem[]): Set<string> {
  const out = new Set<string>()
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++)
      if (overlaps(items[i], items[j])) out.add(items[i].id).add(items[j].id)
  return out
}
