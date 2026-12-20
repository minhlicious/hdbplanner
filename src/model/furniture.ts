import { footprint, frontDir, widthDir } from './placement'
import { newId, type PlacedItem, type Vec2 } from './types'

/** Procedural shapes used until a GLB model is attached. */
export type Shape =
  | 'box' | 'bed' | 'sofa' | 'table' | 'chair' | 'shower' | 'toilet' | 'hob' | 'washer'
  | 'fridge' | 'tv' | 'monitor' | 'sink' | 'aircon' | 'basin'
  | 'lsofa' | 'bunk' | 'shelf' | 'rug' | 'lamp' | 'plant'
  | 'ldesk' | 'roundtable' | 'stool' | 'rack' | 'ceilingfan' | 'standfan' | 'drawers' | 'wardrobe' | 'mirror'

/** Arm depth of the L-shaped pieces, in mm. */
export const L_ARM: Partial<Record<Shape, number>> = { lsofa: 900, ldesk: 600 }
/** Shapes that are not left-right symmetric, so they can be mirrored. */
export const isHanded = (shape: Shape) => shape in L_ARM

export interface FurnitureDef {
  type: string
  name: string
  group: string
  size: { w: number; d: number; h: number }
  elevation?: number
  color: string
  shape: Shape
  /** Back snaps against walls while dragging. */
  wallSnap?: boolean
  /** Sits on top of a base cabinet's worktop when dropped onto one. */
  onCounter?: boolean
  /** Hangs on a wall at a fixed height: never stacks, and nothing stacks on it. */
  wallMount?: boolean
  /** Things can sit on it, but they stay put when it moves (rugs). */
  flat?: boolean
}

/** Typical Singapore sizes in mm (W × D × H). */
export const FURNITURE: FurnitureDef[] = [
  // Kitchen
  { type: 'hob', name: 'Hob (2-burner)', group: 'Kitchen', size: { w: 700, d: 400, h: 60 }, color: '#1f2328', shape: 'hob', onCounter: true },
  { type: 'sink', name: 'Sink', group: 'Kitchen', size: { w: 800, d: 450, h: 40 }, color: '#c9ced4', shape: 'sink', onCounter: true },
  { type: 'hood', wallMount: true, name: 'Cooker hood', group: 'Kitchen', size: { w: 900, d: 500, h: 400 }, elevation: 1650, color: '#9aa0a6', shape: 'box', wallSnap: true },
  { type: 'fridge', name: 'Fridge', group: 'Kitchen', size: { w: 700, d: 700, h: 1800 }, color: '#d7dbe0', shape: 'fridge', wallSnap: true },
  { type: 'oven', name: 'Built-in oven', group: 'Kitchen', size: { w: 600, d: 560, h: 600 }, color: '#2d3136', shape: 'washer' },
  { type: 'microwave', name: 'Microwave', group: 'Kitchen', size: { w: 500, d: 400, h: 300 }, color: '#2d3136', shape: 'box', onCounter: true },
  { type: 'dishwasher', name: 'Dishwasher', group: 'Kitchen', size: { w: 600, d: 600, h: 820 }, color: '#d7dbe0', shape: 'box', wallSnap: true },
  { type: 'ricecooker', name: 'Rice cooker', group: 'Kitchen', size: { w: 300, d: 300, h: 250 }, color: '#f1f3f5', shape: 'box', onCounter: true },
  { type: 'kettle', name: 'Kettle', group: 'Kitchen', size: { w: 220, d: 160, h: 250 }, color: '#c0c5ca', shape: 'box', onCounter: true },
  { type: 'island', name: 'Kitchen island', group: 'Kitchen', size: { w: 1500, d: 900, h: 900 }, color: '#e8e2d8', shape: 'box' },
  { type: 'barstool', name: 'Bar stool', group: 'Kitchen', size: { w: 400, d: 400, h: 750 }, color: '#2b2f33', shape: 'stool' },
  // Laundry
  { type: 'washer', name: 'Washing machine', group: 'Laundry', size: { w: 600, d: 600, h: 850 }, color: '#f1f3f5', shape: 'washer', wallSnap: true },
  { type: 'washerdryer', name: 'Washer dryer (Xiaomi 9 kg)', group: 'Laundry', size: { w: 598, d: 535, h: 850 }, color: '#f1f3f5', shape: 'washer', wallSnap: true },
  { type: 'dryer', name: 'Dryer', group: 'Laundry', size: { w: 600, d: 600, h: 850 }, color: '#f1f3f5', shape: 'washer', wallSnap: true },
  { type: 'dryrack', name: 'Clothes drying rack', group: 'Laundry', size: { w: 1500, d: 600, h: 1000 }, color: '#c0c5ca', shape: 'rack' },
  { type: 'ironing', name: 'Ironing board', group: 'Laundry', size: { w: 1200, d: 350, h: 900 }, color: '#7d8fa3', shape: 'table' },
  // Bathroom
  { type: 'shower', name: 'Shower area', group: 'Bathroom', size: { w: 900, d: 900, h: 2000 }, color: '#e8eef2', shape: 'shower', wallSnap: true },
  { type: 'toilet', name: 'Toilet', group: 'Bathroom', size: { w: 380, d: 680, h: 780 }, color: '#ffffff', shape: 'toilet', wallSnap: true },
  { type: 'basin', name: 'Basin + vanity', group: 'Bathroom', size: { w: 600, d: 450, h: 850 }, color: '#f5f5f5', shape: 'basin', wallSnap: true },
  { type: 'mirrorcab', wallMount: true, name: 'Mirror cabinet', group: 'Bathroom', size: { w: 600, d: 150, h: 700 }, elevation: 1100, color: '#f5f5f5', shape: 'mirror', wallSnap: true },
  { type: 'towelrack', wallMount: true, name: 'Towel rack', group: 'Bathroom', size: { w: 600, d: 120, h: 60 }, elevation: 1200, color: '#c0c5ca', shape: 'box', wallSnap: true },
  { type: 'heater', wallMount: true, name: 'Water heater', group: 'Bathroom', size: { w: 450, d: 450, h: 600 }, elevation: 1900, color: '#f5f5f5', shape: 'box', wallSnap: true },
  // Living / dining
  { type: 'sofa3', name: 'Sofa (3-seat)', group: 'Living & dining', size: { w: 2100, d: 900, h: 850 }, color: '#7d8590', shape: 'sofa', wallSnap: true },
  { type: 'sofa2', name: 'Sofa (2-seat)', group: 'Living & dining', size: { w: 1600, d: 900, h: 850 }, color: '#7d8590', shape: 'sofa', wallSnap: true },
  { type: 'armchair', name: 'Armchair', group: 'Living & dining', size: { w: 850, d: 850, h: 850 }, color: '#7d8590', shape: 'sofa' },
  { type: 'lsofa', name: 'L-shaped sofa', group: 'Living & dining', size: { w: 2600, d: 1600, h: 850 }, color: '#7d8590', shape: 'lsofa', wallSnap: true },
  { type: 'coffee', name: 'Coffee table', group: 'Living & dining', size: { w: 1200, d: 600, h: 420 }, color: '#a47b56', shape: 'table' },
  { type: 'sidetable', name: 'Side table', group: 'Living & dining', size: { w: 500, d: 500, h: 550 }, color: '#a47b56', shape: 'table' },
  { type: 'tvconsole', name: 'TV console', group: 'Living & dining', size: { w: 1800, d: 400, h: 450 }, color: '#e8e2d8', shape: 'box', wallSnap: true },
  { type: 'tv', name: 'TV 65"', group: 'Living & dining', size: { w: 1450, d: 60, h: 840 }, elevation: 700, color: '#111418', shape: 'tv', wallSnap: true },
  { type: 'shelf', name: 'Bookshelf', group: 'Living & dining', size: { w: 800, d: 300, h: 1800 }, color: '#e8e2d8', shape: 'shelf', wallSnap: true },
  { type: 'shoe', name: 'Shoe cabinet', group: 'Living & dining', size: { w: 800, d: 350, h: 1000 }, color: '#e8e2d8', shape: 'box', wallSnap: true },
  { type: 'rug', name: 'Rug', group: 'Living & dining', size: { w: 2000, d: 1400, h: 10 }, color: '#b9a88f', shape: 'rug', flat: true },
  { type: 'lamp', name: 'Floor lamp', group: 'Living & dining', size: { w: 400, d: 400, h: 1600 }, color: '#2b2f33', shape: 'lamp' },
  { type: 'plant', name: 'Potted plant', group: 'Living & dining', size: { w: 450, d: 450, h: 1100 }, color: '#4f7a45', shape: 'plant' },
  { type: 'dining', name: 'Dining table', group: 'Living & dining', size: { w: 1400, d: 800, h: 750 }, color: '#a47b56', shape: 'table' },
  { type: 'rounddining', name: 'Round dining table (4 seats)', group: 'Living & dining', size: { w: 1000, d: 1000, h: 750 }, color: '#a47b56', shape: 'roundtable' },
  { type: 'bench', name: 'Dining bench', group: 'Living & dining', size: { w: 1200, d: 350, h: 450 }, color: '#a47b56', shape: 'table' },
  { type: 'chair', name: 'Dining chair', group: 'Living & dining', size: { w: 450, d: 500, h: 880 }, color: '#5b4636', shape: 'chair' },
  { type: 'aircon', wallMount: true, name: 'Aircon (wall unit)', group: 'Living & dining', size: { w: 900, d: 230, h: 300 }, elevation: 2150, color: '#fafafa', shape: 'aircon', wallSnap: true },
  { type: 'altar', name: 'Altar cabinet', group: 'Living & dining', size: { w: 1200, d: 500, h: 1000 }, color: '#7a3b2a', shape: 'box', wallSnap: true },
  { type: 'ceilingfan', wallMount: true, name: 'Ceiling fan', group: 'Living & dining', size: { w: 1300, d: 1300, h: 400 }, elevation: 2200, color: '#f5f5f2', shape: 'ceilingfan' },
  { type: 'standfan', name: 'Standing fan', group: 'Living & dining', size: { w: 450, d: 400, h: 1200 }, color: '#f5f5f2', shape: 'standfan' },
  { type: 'robovac', name: 'Robot vacuum dock', group: 'Living & dining', size: { w: 400, d: 450, h: 450 }, color: '#f5f5f2', shape: 'box', wallSnap: true },
  // Bedroom / study
  { type: 'bedq', name: 'Queen bed', group: 'Bedroom & study', size: { w: 1600, d: 2100, h: 1000 }, color: '#cfc6b8', shape: 'bed', wallSnap: true },
  { type: 'bedk', name: 'King bed', group: 'Bedroom & study', size: { w: 1900, d: 2100, h: 1000 }, color: '#cfc6b8', shape: 'bed', wallSnap: true },
  { type: 'bedss', name: 'Super single bed', group: 'Bedroom & study', size: { w: 1070, d: 1900, h: 900 }, color: '#cfc6b8', shape: 'bed', wallSnap: true },
  { type: 'beds', name: 'Single bed', group: 'Bedroom & study', size: { w: 1000, d: 2000, h: 900 }, color: '#cfc6b8', shape: 'bed', wallSnap: true },
  { type: 'bedstorage', name: 'Storage bed (queen)', group: 'Bedroom & study', size: { w: 1600, d: 2100, h: 1000 }, color: '#cfc6b8', shape: 'bed', wallSnap: true },
  { type: 'bunk', name: 'Bunk bed (single)', group: 'Bedroom & study', size: { w: 1000, d: 2000, h: 1600 }, color: '#cfc6b8', shape: 'bunk', wallSnap: true },
  { type: 'bedside', name: 'Bedside table', group: 'Bedroom & study', size: { w: 450, d: 400, h: 550 }, color: '#e8e2d8', shape: 'box', wallSnap: true },
  { type: 'desk', name: 'Desk', group: 'Bedroom & study', size: { w: 1200, d: 600, h: 750 }, color: '#e8e2d8', shape: 'table', wallSnap: true },
  { type: 'ldesk', name: 'L-shaped desk', group: 'Bedroom & study', size: { w: 1500, d: 1500, h: 750 }, color: '#e8e2d8', shape: 'ldesk', wallSnap: true },
  { type: 'dressing', name: 'Dressing table', group: 'Bedroom & study', size: { w: 1000, d: 450, h: 750 }, color: '#e8e2d8', shape: 'table', wallSnap: true },
  { type: 'drawers', name: 'Chest of drawers', group: 'Bedroom & study', size: { w: 800, d: 450, h: 1000 }, color: '#e8e2d8', shape: 'drawers', wallSnap: true },
  { type: 'freewardrobe', name: 'Wardrobe (freestanding)', group: 'Bedroom & study', size: { w: 1200, d: 600, h: 2000 }, color: '#e8e2d8', shape: 'wardrobe', wallSnap: true },
  { type: 'officechair', name: 'Office chair', group: 'Bedroom & study', size: { w: 600, d: 600, h: 1100 }, color: '#2b2f33', shape: 'chair' },
  { type: 'monitor', name: 'Computer monitor', group: 'Bedroom & study', size: { w: 620, d: 200, h: 450 }, elevation: 750, color: '#111418', shape: 'monitor' },
  { type: 'pc', name: 'PC tower', group: 'Bedroom & study', size: { w: 220, d: 450, h: 460 }, color: '#24282c', shape: 'box' },
]

export interface FurnitureProps {
  type: string
  name: string
  color: string
  shape: Shape
  wallSnap: boolean
  onCounter: boolean
  /** Flipped left to right (L-shaped pieces). */
  mirrored?: boolean
  /** IndexedDB key of an attached GLB model. */
  modelId?: string
}

export type Furniture = PlacedItem & { kind: 'furniture'; props: FurnitureProps }
export const isFurniture = (i: PlacedItem): i is Furniture => i.kind === 'furniture'

export function createFurniture(def: FurnitureDef, position: Vec2): Furniture {
  return {
    id: newId(),
    kind: 'furniture',
    position,
    elevation: def.elevation ?? 0,
    rotation: 0,
    size: { ...def.size },
    props: {
      type: def.type,
      name: def.name,
      color: def.color,
      shape: def.shape,
      wallSnap: !!def.wallSnap,
      onCounter: !!def.onCounter,
    },
  }
}

export function customModelItem(name: string, modelId: string, position: Vec2): Furniture {
  return {
    id: newId(),
    kind: 'furniture',
    position,
    elevation: 0,
    rotation: 0,
    size: { w: 1000, d: 1000, h: 1000 },
    props: { type: 'custom', name, color: '#cccccc', shape: 'box', wallSnap: false, onCounter: false, modelId },
  }
}

/**
 * Outline in item space (x across the width, y toward the front, centred), so
 * L-shaped pieces draw as an L in the 2D plan. The short leg sits on the right
 * (+x) and comes forward, or on the left when mirrored.
 */
export function localOutline(f: Pick<Furniture, 'size' | 'props'>): Vec2[] {
  const hw = f.size.w / 2, hd = f.size.d / 2
  const arm = L_ARM[f.props.shape]
  if (!arm || arm >= f.size.w || arm >= f.size.d) return [{ x: -hw, y: -hd }, { x: hw, y: -hd }, { x: hw, y: hd }, { x: -hw, y: hd }]
  const s = f.props.mirrored ? -1 : 1
  const pts = [
    { x: -hw, y: -hd }, { x: hw, y: -hd }, { x: hw, y: hd },
    { x: hw - arm, y: hd }, { x: hw - arm, y: -hd + arm }, { x: -hw, y: -hd + arm },
  ]
  return pts.map((p) => ({ x: s * p.x, y: p.y }))
}

/** The outline in plan coordinates. */
export function planOutline(f: Furniture): Vec2[] {
  const u = widthDir(f.rotation), n = frontDir(f.rotation)
  return localOutline(f).map((p) => ({ x: f.position.x + u.x * p.x + n.x * p.y, y: f.position.y + u.y * p.x + n.y * p.y }))
}

/** Convex pieces of an item's plan shape: two rectangles for an L, else its footprint. */
export function planParts(i: PlacedItem): Vec2[][] {
  if (!isFurniture(i)) return [footprint(i)]
  const arm = L_ARM[i.props.shape]
  const { w, d } = i.size
  if (!arm || arm >= w || arm >= d) return [footprint(i)]
  const s = i.props.mirrored ? -1 : 1
  const u = widthDir(i.rotation), n = frontDir(i.rotation)
  const rect = (cx: number, cy: number, rw: number, rd: number) => {
    const at = (a: number, b: number) => {
      const x = s * (cx + a), y = cy + b
      return { x: i.position.x + u.x * x + n.x * y, y: i.position.y + u.y * x + n.y * y }
    }
    return [at(-rw / 2, -rd / 2), at(rw / 2, -rd / 2), at(rw / 2, rd / 2), at(-rw / 2, rd / 2)]
  }
  return [rect(0, -d / 2 + arm / 2, w, arm), rect(w / 2 - arm / 2, arm / 2, arm, d - arm)]
}
