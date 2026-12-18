import { newId, type PlacedItem, type Vec2 } from './types'

/**
 * Cabinet frames sized to IKEA SG modular systems so their internal organisers fit:
 * METOD kitchen, PAX wardrobes and BESTÅ living-room storage. All sizes in mm.
 * Internal width/depth for METOD per IKEA: width − 36, depth 600→580 / 370→350.
 */
export type CabinetCategory =
  | 'base' | 'corner' | 'wall' | 'wallcorner' | 'high' | 'gap' | 'panel' | 'wardrobe' | 'besta'

export type FrontStyle =
  | 'doors' | 'glass' | 'open' | 'drawer' | 'drawers2' | 'drawers3' | 'drawers4' | 'drawer-door' | 'oven'

export type HandleStyle = 'bar' | 'knob' | 'none'
export type FittingType = 'shelf' | 'drawer' | 'rail' | 'shoe' | 'basket'

/** An organiser inside a cabinet. `y` is its height above the inside floor of the cabinet. */
export interface Fitting {
  id: string
  type: FittingType
  y: number
}

export type ApplianceKind = 'washer' | 'dishwasher' | 'fridge' | 'other'

export interface CabinetProps {
  category: CabinetCategory
  front: FrontStyle
  color: string
  frontColor: string
  worktop: boolean
  /** Single doors: which side the hinges are. Corner cabinets: which side the second arm is. */
  hinge: 'left' | 'right'
  handle: HandleStyle
  worktopColor: string
  /** How far the worktop sticks out past the fronts. */
  overhang: number
  fittings: Fitting[]
  /** Appliance spaces only: what the space is for. */
  appliance?: ApplianceKind
}

export type Cabinet = PlacedItem & { kind: 'cabinet'; props: CabinetProps }

export type CabinetGroup = 'Kitchen' | 'Living room' | 'Wardrobe'

export interface CategoryDef {
  label: string
  group: CabinetGroup
  system: 'METOD' | 'PAX' | 'BESTÅ' | '—'
  widths: number[]
  heights: number[]
  depths: number[]
  /** Default height of the cabinet bottom above the floor. */
  elevation: number
  front: FrontStyle
  fronts: FrontStyle[]
  /** Sizes are typed in freely instead of picked from IKEA sizes. */
  free?: boolean
  /** L-shaped corner unit; `arm` is the depth of each arm. */
  arm?: number
  /** Stands on legs behind a plinth. */
  plinth?: boolean
  hasInterior: boolean
  worktop?: boolean
}

const KITCHEN_DOORS: FrontStyle[] = ['doors', 'glass', 'open']
const BASE_FRONTS: FrontStyle[] = ['doors', 'drawer-door', 'drawers2', 'drawers3', 'drawers4', 'oven', 'open']

export const CATEGORIES: Record<CabinetCategory, CategoryDef> = {
  base: { label: 'Base cabinet', group: 'Kitchen', system: 'METOD', widths: [200, 300, 400, 600, 800], heights: [800], depths: [600], elevation: 80, front: 'doors', fronts: BASE_FRONTS, plinth: true, hasInterior: true, worktop: true },
  corner: { label: 'Corner base cabinet', group: 'Kitchen', system: 'METOD', widths: [880], heights: [800], depths: [880], elevation: 80, front: 'doors', fronts: ['doors'], arm: 600, plinth: true, hasInterior: true, worktop: true },
  wall: { label: 'Wall cabinet', group: 'Kitchen', system: 'METOD', widths: [200, 300, 400, 600, 800], heights: [400, 600, 800, 1000], depths: [370], elevation: 1450, front: 'doors', fronts: KITCHEN_DOORS, hasInterior: true },
  wallcorner: { label: 'Corner wall cabinet', group: 'Kitchen', system: 'METOD', widths: [680], heights: [600, 800, 1000], depths: [680], elevation: 1450, front: 'doors', fronts: ['doors', 'glass'], arm: 370, hasInterior: true },
  high: { label: 'High cabinet', group: 'Kitchen', system: 'METOD', widths: [400, 600], heights: [1400, 2000, 2200, 2400], depths: [600], elevation: 80, front: 'doors', fronts: ['doors', 'glass', 'oven', 'open'], plinth: true, hasInterior: true },
  gap: { label: 'Appliance space', group: 'Kitchen', system: '—', widths: [450, 600, 700, 900], heights: [880, 2000], depths: [600, 700], elevation: 0, front: 'open', fronts: ['open'], free: true, hasInterior: false, worktop: true },
  panel: { label: 'Cover panel / filler', group: 'Kitchen', system: '—', widths: [18, 50], heights: [880], depths: [620], elevation: 0, front: 'open', fronts: ['open'], free: true, hasInterior: false },
  besta: { label: 'BESTÅ frame', group: 'Living room', system: 'BESTÅ', widths: [600, 1200, 1800], heights: [380, 640, 1280, 1920], depths: [200, 400], elevation: 100, front: 'doors', fronts: ['doors', 'glass', 'drawer', 'drawers2', 'drawer-door', 'open'], hasInterior: true },
  wardrobe: { label: 'Wardrobe', group: 'Wardrobe', system: 'PAX', widths: [500, 750, 1000], heights: [2010, 2360], depths: [350, 580], elevation: 0, front: 'doors', fronts: ['doors', 'glass', 'open'], hasInterior: true },
}

export const FRONT_LABELS: Record<FrontStyle, string> = {
  doors: 'Doors',
  glass: 'Glass doors',
  open: 'Open (no front)',
  drawer: '1 drawer',
  drawers2: '2 drawers',
  drawers3: '3 drawers',
  drawers4: '4 drawers',
  'drawer-door': 'Drawer + door',
  oven: 'Built-in oven + drawer',
}

export const FITTINGS: Record<FittingType, { label: string; h: number }> = {
  shelf: { label: 'Shelf', h: 18 },
  drawer: { label: 'Inner drawer', h: 150 },
  rail: { label: 'Clothes rail', h: 30 },
  shoe: { label: 'Shoe shelf', h: 120 },
  basket: { label: 'Wire basket', h: 160 },
}

/** Named finishes, close to common IKEA SG front and worktop colours. */
export const FRONT_FINISHES = [
  { name: 'White', color: '#f5f5f2' },
  { name: 'Off-white', color: '#ece6da' },
  { name: 'Beige', color: '#d9cbb3' },
  { name: 'Light grey', color: '#c9cbcc' },
  { name: 'Sage green', color: '#9aa892' },
  { name: 'Dark grey', color: '#4a4d50' },
  { name: 'Black', color: '#232425' },
  { name: 'Light oak', color: '#c8a675' },
  { name: 'Walnut', color: '#6b4a33' },
]
export const WORKTOP_FINISHES = [
  { name: 'Oak', color: '#b98c5a' },
  { name: 'Walnut', color: '#6e4b32' },
  { name: 'White', color: '#ecebe7' },
  { name: 'Marble look', color: '#e2e0db' },
  { name: 'Grey stone', color: '#9a9b98' },
  { name: 'Black', color: '#2a2a2b' },
]

export const LEG_HEIGHT = 80
export const WORKTOP_THICKNESS = 28
export const PANEL = 18
/** IKEA holes for shelf pins are 32 mm apart. */
export const PIN_STEP = 32

export const isCabinet = (i: PlacedItem): i is Cabinet => i.kind === 'cabinet'
export const isCorner = (c: Cabinet) => !!CATEGORIES[c.props.category].arm

export type Preset = 'tvbench' | 'washer' | 'dishwasher' | 'fridge'

function defaultFittings(category: CabinetCategory, h: number): Fitting[] {
  const inner = h - 2 * PANEL
  const at = (...ys: number[]) => ys.map((y) => ({ id: newId(), type: 'shelf' as FittingType, y: snapPin(y) }))
  switch (category) {
    case 'base': case 'corner': case 'besta':
      return inner > 500 ? at(inner / 2) : []
    case 'wall': case 'wallcorner':
      return inner > 500 ? at(inner / 3, (2 * inner) / 3) : at(inner / 2)
    case 'high':
      return at(inner * 0.2, inner * 0.4, inner * 0.6, inner * 0.8)
    case 'wardrobe':
      return [
        { id: newId(), type: 'shelf', y: snapPin(inner - 330) },
        { id: newId(), type: 'rail', y: snapPin(inner - 400) },
      ]
    default:
      return []
  }
}

export const snapPin = (y: number) => Math.max(0, Math.round(y / PIN_STEP) * PIN_STEP)

/** Highest pin position where a fitting still fits inside a cabinet of height `h`. */
export const maxPin = (h: number, type: FittingType) => Math.max(0, Math.floor((h - 2 * PANEL - FITTINGS[type].h) / PIN_STEP) * PIN_STEP)

/** A new organiser, put in the biggest empty gap between the ones already there. */
export function newFitting(c: Cabinet, type: FittingType): Fitting {
  const top = maxPin(c.size.h, type)
  const ys = [...(c.props.fittings ?? []).map((f) => f.y), 0, top + FITTINGS[type].h].sort((a, b) => a - b)
  let best = { gap: -1, y: 0 }
  for (let i = 1; i < ys.length; i++) if (ys[i] - ys[i - 1] > best.gap) best = { gap: ys[i] - ys[i - 1], y: (ys[i] + ys[i - 1]) / 2 }
  return { id: newId(), type, y: Math.min(snapPin(best.y), top) }
}

export const defaultWidth = (category: CabinetCategory) => {
  const ws = CATEGORIES[category].widths
  return category === 'wardrobe' ? 1000 : ws.includes(600) ? 600 : ws[0]
}

export function createCabinet(category: CabinetCategory, position: Vec2, width?: number, preset?: Preset): Cabinet {
  const def = CATEGORIES[category]
  const size = { w: width ?? defaultWidth(category), d: def.depths.at(-1)!, h: def.heights[0] }
  const c: Cabinet = {
    id: newId(),
    kind: 'cabinet',
    position,
    elevation: def.elevation,
    rotation: 0,
    size,
    props: {
      category,
      front: def.front,
      color: '#f4f4f2',
      frontColor: '#f5f5f2',
      worktop: !!def.worktop,
      hinge: 'right',
      handle: 'bar',
      worktopColor: WORKTOP_FINISHES[0].color,
      overhang: 20,
      fittings: defaultFittings(category, size.h),
    },
  }
  if (category === 'besta') c.size.d = 400
  if (category === 'gap') c.props.appliance = 'other'
  switch (preset) {
    case 'tvbench':
      Object.assign(c.size, { w: 1800, d: 400, h: 380 })
      c.props.front = 'drawer'
      c.props.fittings = []
      break
    case 'washer':
    case 'dishwasher':
      Object.assign(c.size, { w: 600, d: 600, h: 880 })
      c.props.appliance = preset
      break
    case 'fridge':
      Object.assign(c.size, { w: 700, d: 700, h: 2000 })
      c.props.appliance = 'fridge'
      c.props.worktop = false
      break
  }
  return c
}

/** Fills in fields added after a cabinet was saved. */
export function normalizeCabinet(i: PlacedItem): PlacedItem {
  if (!isCabinet(i)) return i
  const p = i.props
  const def = CATEGORIES[p.category]
  if ((p.front as string) === 'drawers') p.front = i.size.h >= 700 ? 'drawers3' : 'drawers2'
  p.hinge ??= 'right'
  p.handle ??= 'bar'
  p.worktopColor ??= WORKTOP_FINISHES[0].color
  p.overhang ??= 20
  p.fittings ??= def ? defaultFittings(p.category, i.size.h) : []
  return i
}

/** Usable inside space for organisers. Height is approximate (top and bottom panels). */
export function interiorOf(c: Cabinet) {
  const def = CATEGORIES[c.props.category]
  const cols = columns(c).length
  return {
    w: Math.round(c.size.w / cols - 2 * PANEL),
    d: def.system === 'METOD' ? (c.size.d >= 600 ? 580 : c.size.d >= 370 ? 350 : c.size.d - 20) : c.size.d - 20,
    h: c.size.h - 2 * PANEL,
    exactWD: def.system === 'METOD',
  }
}

/** Number of door leaves for a front of this width. */
export const doorCount = (w: number, category: CabinetCategory) =>
  category === 'wardrobe' ? (w >= 750 ? 2 : 1) : category === 'besta' ? 1 : w > 600 ? 2 : 1

/** BESTÅ wider than 60 cm is built from 60 cm sections, each with its own front. */
export function columns(c: Pick<Cabinet, 'size' | 'props'>): { x: number; w: number }[] {
  const n = c.props.category === 'besta' ? Math.max(1, Math.round(c.size.w / 600)) : 1
  const cw = c.size.w / n
  return Array.from({ length: n }, (_, i) => ({ x: -c.size.w / 2 + cw * (i + 0.5), w: cw }))
}

export type FrontKind = 'door' | 'glass' | 'drawer' | 'oven'

/** A door or drawer front in the cabinet's local space: x is the centre (0 = middle), y the bottom edge. */
export interface FrontPanel {
  kind: FrontKind
  x: number
  y: number
  w: number
  h: number
  hinge?: 'left' | 'right'
}

/** Stacks of [kind, share of height] from bottom to top for each layout. */
const ROWS: Record<Exclude<FrontStyle, 'open' | 'oven'>, [FrontKind | 'leaves', number][]> = {
  doors: [['leaves', 1]],
  glass: [['leaves', 1]],
  drawer: [['drawer', 1]],
  drawers2: [['drawer', 0.5], ['drawer', 0.5]],
  drawers3: [['drawer', 0.5], ['drawer', 0.25], ['drawer', 0.25]],
  drawers4: [['drawer', 0.25], ['drawer', 0.25], ['drawer', 0.25], ['drawer', 0.25]],
  'drawer-door': [['leaves', 0.75], ['drawer', 0.25]],
}

/** Nominal front sizes (no gaps) for a straight cabinet. Corner units return their two doors separately. */
export function frontPanels(c: Pick<Cabinet, 'size' | 'props'>): FrontPanel[] {
  const { front, category, hinge } = c.props
  const { w, h } = c.size
  if (front === 'open' || !CATEGORIES[category].hasInterior) return []
  const out: FrontPanel[] = []
  const leaves = (x: number, cw: number, y: number, rh: number) => {
    const n = doorCount(cw, category)
    const kind: FrontKind = front === 'glass' ? 'glass' : 'door'
    for (let i = 0; i < n; i++) {
      const lw = cw / n
      out.push({ kind, x: x - cw / 2 + lw * (i + 0.5), y, w: lw, h: rh, hinge: n === 1 ? hinge : i === 0 ? 'left' : 'right' })
    }
  }
  if (front === 'oven') {
    const oven = Math.min(600, h - 100)
    if (category === 'high') {
      const below = Math.min(720, h - oven - 100)
      leaves(0, w, 0, below)
      out.push({ kind: 'oven', x: 0, y: below, w, h: oven })
      if (h - below - oven > 0) leaves(0, w, below + oven, h - below - oven)
    } else {
      out.push({ kind: 'drawer', x: 0, y: 0, w, h: h - oven })
      out.push({ kind: 'oven', x: 0, y: h - oven, w, h: oven })
    }
    return out
  }
  for (const col of columns(c)) {
    let y = 0
    for (const [kind, share] of ROWS[front]) {
      const rh = h * share
      if (kind === 'leaves') leaves(col.x, col.w, y, rh)
      else out.push({ kind, x: col.x, y, w: col.w, h: rh })
      y += rh
    }
  }
  return out
}

/* ---------------- worktops ---------------- */

export interface WorktopRun {
  key: string
  ids: string[]
  /** Centre of the slab in plan. */
  position: Vec2
  rotation: number
  length: number
  depth: number
  /** Height of the slab's underside above the floor. */
  bottom: number
  color: string
}

const angleDiff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/**
 * Joins side-by-side cabinets that carry a worktop (same wall line, same height, touching) into one slab each,
 * the way a real kitchen worktop is cut in one length. Corner units carry their own L-shaped top.
 */
export function worktopRuns(items: PlacedItem[]): WorktopRun[] {
  const cabs = items.filter((i): i is Cabinet => isCabinet(i) && i.props.worktop && !isCorner(i) && !!CATEGORIES[i.props.category]?.worktop)
  const parent = cabs.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const geo = cabs.map((c) => {
    const u = { x: Math.cos(c.rotation), y: Math.sin(c.rotation) }
    const f = { x: -Math.sin(c.rotation), y: Math.cos(c.rotation) }
    const back = { x: c.position.x - f.x * (c.size.d / 2), y: c.position.y - f.y * (c.size.d / 2) }
    return { u, f, back, top: c.elevation + c.size.h }
  })
  for (let i = 0; i < cabs.length; i++) {
    for (let j = i + 1; j < cabs.length; j++) {
      const a = geo[i], b = geo[j]
      if (angleDiff(cabs[i].rotation, cabs[j].rotation) > 0.01 || Math.abs(a.top - b.top) > 2) continue
      const r = { x: b.back.x - a.back.x, y: b.back.y - a.back.y }
      if (Math.abs(r.x * a.f.x + r.y * a.f.y) > 5) continue
      const t = r.x * a.u.x + r.y * a.u.y
      if (Math.abs(t) - (cabs[i].size.w + cabs[j].size.w) / 2 > 5) continue
      parent[find(i)] = find(j)
    }
  }
  const groups = new Map<number, number[]>()
  cabs.forEach((_, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), i]))
  return [...groups.values()].map((idx) => {
    const first = cabs[idx[0]], g = geo[idx[0]]
    let lo = Infinity, hi = -Infinity, deep = 0
    for (const k of idx) {
      const r = { x: geo[k].back.x - g.back.x, y: geo[k].back.y - g.back.y }
      const t = r.x * g.u.x + r.y * g.u.y
      lo = Math.min(lo, t - cabs[k].size.w / 2)
      hi = Math.max(hi, t + cabs[k].size.w / 2)
      deep = Math.max(deep, cabs[k].size.d)
    }
    const depth = deep + PANEL + first.props.overhang
    const mid = (lo + hi) / 2
    return {
      key: idx.map((k) => cabs[k].id).sort().join('|'),
      ids: idx.map((k) => cabs[k].id),
      position: { x: g.back.x + g.u.x * mid + g.f.x * (depth / 2), y: g.back.y + g.u.y * mid + g.f.y * (depth / 2) },
      rotation: first.rotation,
      length: hi - lo,
      depth,
      bottom: g.top,
      color: first.props.worktopColor,
    }
  })
}

/* ---------------- appliance guidance ---------------- */

export interface ApplianceRef {
  name: string
  kind: ApplianceKind
  w: number
  d: number
  h: number
  note?: string
}

/** Reference sizes (mm, W × D × H). Xiaomi sizes from mi.com/sg spec pages. */
export const APPLIANCES: ApplianceRef[] = [
  { name: 'Xiaomi Mijia washer dryer 9 kg (dries 6 kg)', kind: 'washer', w: 598, d: 535, h: 850, note: 'Good size for one person.' },
  { name: 'Xiaomi Mijia washer dryer 10.5 kg', kind: 'washer', w: 598, d: 570, h: 850 },
  { name: 'Typical front-load washer', kind: 'washer', w: 600, d: 600, h: 850 },
  { name: 'Free-standing dishwasher 60 cm', kind: 'dishwasher', w: 600, d: 600, h: 850 },
  { name: 'Built-in dishwasher 60 cm', kind: 'dishwasher', w: 598, d: 550, h: 815 },
  { name: '2-door fridge (~400 L)', kind: 'fridge', w: 600, d: 680, h: 1780 },
  { name: 'Large 2-door fridge (~500 L)', kind: 'fridge', w: 700, d: 700, h: 1850 },
  { name: 'French-door fridge (~600 L)', kind: 'fridge', w: 830, d: 700, h: 1800 },
]

/** Clearances to leave around an appliance in a space. */
export const CLEARANCE: Record<ApplianceKind, { side: number; back: number; top: number; why: string }> = {
  washer: { side: 0, back: 30, top: 10, why: 'Leave about 30 mm behind for the hoses.' },
  dishwasher: { side: 0, back: 30, top: 10, why: 'Leave about 30 mm behind for the hoses.' },
  fridge: { side: 20, back: 50, top: 50, why: 'Fridges need about 50 mm above and behind and 20 mm each side to breathe.' },
  other: { side: 0, back: 0, top: 0, why: '' },
}

export interface Fit {
  ref: ApplianceRef
  ok: boolean
  /** Why it doesn't fit, e.g. "38 mm too tall". */
  reason?: string
}

/** Clear space inside an appliance space or under a run, and which reference appliances fit. */
export function applianceFits(space: { w: number; d: number; h: number }, kind: ApplianceKind): Fit[] {
  const cl = CLEARANCE[kind]
  return APPLIANCES.filter((a) => kind === 'other' || a.kind === kind).map((ref) => {
    const over = [
      ['wide', ref.w + 2 * cl.side - space.w],
      ['deep', ref.d + cl.back - space.d],
      ['tall', ref.h + cl.top - space.h],
    ].filter(([, v]) => (v as number) > 0) as [string, number][]
    return { ref, ok: !over.length, reason: over.map(([k, v]) => `${v} mm too ${k}`).join(', ') || undefined }
  })
}

/** Plain-language tips for the selected cabinet. */
export function guidance(c: Cabinet): string[] {
  const { category } = c.props
  const top = c.elevation + c.size.h
  switch (category) {
    case 'base':
    case 'corner':
      return [
        `Worktop height: ${top + (c.props.worktop ? WORKTOP_THICKNESS : 0)} mm. Under-counter appliances can be up to ${top - 10} mm tall.`,
        'Sink: 60 cm cabinet for a single bowl, 80 cm for a double bowl. Pick Doors (no drawers under a sink).',
        'Hob: 60 cm or wider; drawers or an oven below.',
        'Built-in oven: 60 cm base with the "Built-in oven + drawer" front. The oven needs a gap of about 560 W × 550 D × 590 H mm.',
      ]
    case 'wall':
    case 'wallcorner': {
      const gap = c.elevation - (LEG_HEIGHT + 800 + WORKTOP_THICKNESS)
      return [
        `${gap} mm above a standard worktop (908 mm). IKEA suggests 500 to 600 mm.`,
        'Over a hob, keep wall cabinets at least 650 mm above it, or fit a hood there instead.',
      ]
    }
    case 'high':
      return [
        'Oven housing: pick the "Built-in oven + drawer" front. The oven sits at a comfortable height, about 800 mm up.',
        'Free-standing fridges go beside the run, in an appliance space. Leave 20 mm each side.',
      ]
    case 'besta':
      return [
        'A 55" TV is about 1230 mm wide and a 65" TV about 1450 mm. A 1800 mm bench suits both.',
        'Set the middle of the screen about 1000 to 1100 mm above the floor for sofa viewing.',
        'Wall-hung BESTÅ needs one rail per 60 cm. Leave at least 50 mm below the ceiling.',
        'BESTÅ 40 cm deep fits most consoles and routers. 20 cm deep is for books and decor.',
      ]
    case 'wardrobe':
      return [
        'Long dresses and coats need about 1500 mm below the rail. Shirts need about 1000 mm, and a second rail can go below.',
        'A 580 mm deep PAX fits hangers. 350 mm is for folded items only.',
      ]
    case 'gap':
      return c.props.appliance && CLEARANCE[c.props.appliance].why ? [CLEARANCE[c.props.appliance].why] : []
    default:
      return []
  }
}

/* ---------------- parts list ---------------- */

export interface PartRow {
  section: string
  name: string
  qty: number
}

const cm = (mm: number) => `${Math.round(mm / 10)}`

/** Everything needed to build the cabinets, grouped like a shopping list. */
export function partsList(items: PlacedItem[]): PartRow[] {
  const rows = new Map<string, PartRow>()
  const add = (section: string, name: string, qty = 1) => {
    const k = `${section}|${name}`
    const r = rows.get(k)
    if (r) r.qty += qty
    else rows.set(k, { section, name, qty })
  }
  const cabs = items.filter(isCabinet)
  for (const c of cabs) {
    const def = CATEGORIES[c.props.category]
    if (!def) continue
    const { w, d, h } = c.size
    if (c.props.category === 'gap') {
      const what = { washer: 'washer', dishwasher: 'dishwasher', fridge: 'fridge', other: 'appliance' }[c.props.appliance ?? 'other']
      add('Appliances to buy', `Space for a ${what}: up to ${w} W × ${d} D × ${h} H mm`)
      continue
    }
    if (c.props.category === 'panel') {
      add('Panels and fillers', w > 25 ? `Filler strip ${cm(w)}×${cm(h)} cm` : `Cover panel ${cm(d)}×${cm(h)} cm`)
      continue
    }
    add(`${def.system} frames`, `${def.label} frame ${cm(w)}×${cm(d)}×${cm(h)} cm`)
    const fronts = isCorner(c)
      ? [{ kind: c.props.front === 'glass' ? 'glass' : 'door', w: w - def.arm!, h }, { kind: c.props.front === 'glass' ? 'glass' : 'door', w: w - def.arm!, h }]
      : frontPanels(c)
    for (const f of fronts) {
      const label = { door: 'Door', glass: 'Glass door', drawer: 'Drawer front', oven: 'Built-in oven' }[f.kind as FrontKind]
      add('Fronts', f.kind === 'oven' ? 'Built-in oven (60 cm)' : `${label} ${cm(f.w)}×${cm(f.h)} cm`)
      if (f.kind === 'drawer') add('Fittings', `Drawer box for ${cm(f.w)} cm wide`)
      if (f.kind !== 'oven' && c.props.handle !== 'none') add('Handles', c.props.handle === 'knob' ? 'Knob' : 'Bar handle')
    }
    const iw = interiorOf(c).w
    for (const fit of c.props.fittings ?? []) add('Fittings', `${FITTINGS[fit.type].label} for ${cm(iw)} cm wide`)
    if (def.plinth) add('Legs and plinth', `Legs (${LEG_HEIGHT} mm)`, w > 600 ? 6 : 4)
    if (c.props.category === 'besta' && c.elevation > 0 && c.elevation <= 200) add('Legs and plinth', `BESTÅ legs (${c.elevation} mm)`, columns(c).length + 1)
    if (c.props.category === 'besta' && c.elevation > 200) add('Legs and plinth', 'BESTÅ suspension rail (60 cm)', columns(c).length)
    if (isCorner(c) && c.props.worktop) add('Worktops', `Corner worktop for ${cm(w)}×${cm(w)} cm corner`)
  }
  for (const r of worktopRuns(items)) add('Worktops', `Worktop ${cm(r.length)}×${cm(r.depth)} cm`)
  // Plinth: one strip per straight run of plinth cabinets, rounded up to the next 10 cm.
  const plinthLen = cabs.filter((c) => CATEGORIES[c.props.category]?.plinth).reduce((s, c) => s + c.size.w, 0)
  if (plinthLen) add('Legs and plinth', `Plinth, total ${cm(Math.ceil(plinthLen / 100) * 100)} cm`)
  const order = ['METOD frames', 'PAX frames', 'BESTÅ frames', 'Fronts', 'Handles', 'Fittings', 'Worktops', 'Panels and fillers', 'Legs and plinth', 'Appliances to buy']
  return [...rows.values()].sort((a, b) => order.indexOf(a.section) - order.indexOf(b.section) || a.name.localeCompare(b.name))
}

export function partsText(rows: PartRow[]): string {
  let out = ''
  let section = ''
  for (const r of rows) {
    if (r.section !== section) out += `${out ? '\n' : ''}${(section = r.section)}\n`
    out += `  ${r.qty} × ${r.name}\n`
  }
  return out
}
