import { newId, type PlacedItem, type Vec2 } from './types'

/**
 * Cabinet frames sized to IKEA SG modular systems so their internal organisers fit:
 * METOD kitchen (base/wall/high) and PAX wardrobes. All sizes in mm.
 * Internal width/depth for METOD per IKEA: width − 36, depth 600→580 / 370→350.
 */
export type CabinetCategory = 'base' | 'wall' | 'high' | 'wardrobe'
export type FrontStyle = 'doors' | 'drawers' | 'open'

export interface CabinetProps {
  category: CabinetCategory
  front: FrontStyle
  color: string
  frontColor: string
  worktop: boolean
}

export type Cabinet = PlacedItem & { kind: 'cabinet'; props: CabinetProps }

export interface CategoryDef {
  label: string
  system: 'METOD' | 'PAX'
  widths: number[]
  heights: number[]
  depths: number[]
  /** Default height of the cabinet bottom above the floor. */
  elevation: number
  front: FrontStyle
}

export const CATEGORIES: Record<CabinetCategory, CategoryDef> = {
  base: { label: 'Base cabinet', system: 'METOD', widths: [200, 300, 400, 600, 800], heights: [800], depths: [600], elevation: 80, front: 'doors' },
  wall: { label: 'Wall cabinet', system: 'METOD', widths: [200, 300, 400, 600, 800], heights: [400, 600, 800, 1000], depths: [370], elevation: 1450, front: 'doors' },
  high: { label: 'High cabinet', system: 'METOD', widths: [400, 600], heights: [1400, 2000, 2200, 2400], depths: [600], elevation: 80, front: 'doors' },
  wardrobe: { label: 'Wardrobe', system: 'PAX', widths: [500, 750, 1000], heights: [2010, 2360], depths: [350, 580], elevation: 0, front: 'doors' },
}

export const LEG_HEIGHT = 80
export const WORKTOP_THICKNESS = 28
export const WORKTOP_DEPTH = 635
export const PANEL = 18

export const isCabinet = (i: PlacedItem): i is Cabinet => i.kind === 'cabinet'

export function createCabinet(category: CabinetCategory, position: Vec2, width?: number): Cabinet {
  const def = CATEGORIES[category]
  return {
    id: newId(),
    kind: 'cabinet',
    position,
    elevation: def.elevation,
    rotation: 0,
    size: { w: width ?? (def.widths.includes(600) ? 600 : def.widths[0]), d: def.depths.at(-1)!, h: def.heights[0] },
    props: { category, front: def.front, color: '#f4f4f2', frontColor: '#ffffff', worktop: category === 'base' },
  }
}

/** Usable inside space for organisers. Height is approximate (top and bottom panels). */
export function interiorOf(c: Cabinet) {
  const def = CATEGORIES[c.props.category]
  return {
    w: c.size.w - 2 * PANEL,
    d: def.system === 'METOD' ? (c.size.d >= 600 ? 580 : c.size.d >= 370 ? 350 : c.size.d - 20) : c.size.d - 20,
    h: c.size.h - 2 * PANEL,
    exactWD: def.system === 'METOD',
  }
}

/** Number of door leaves for a front of this width. */
export const doorCount = (w: number, category: CabinetCategory) =>
  category === 'wardrobe' ? (w >= 750 ? 2 : 1) : w > 600 ? 2 : 1
