import { newId, type PlacedItem, type Vec2 } from './types'

/** Procedural shapes used until a GLB model is attached. */
export type Shape =
  | 'box' | 'bed' | 'sofa' | 'table' | 'chair' | 'shower' | 'toilet' | 'hob' | 'washer'
  | 'fridge' | 'tv' | 'monitor' | 'sink' | 'aircon' | 'basin'
  | 'lsofa' | 'bunk' | 'shelf' | 'rug' | 'lamp' | 'plant'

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
  // Laundry
  { type: 'washer', name: 'Washing machine', group: 'Laundry', size: { w: 600, d: 600, h: 850 }, color: '#f1f3f5', shape: 'washer', wallSnap: true },
  { type: 'washerdryer', name: 'Washer dryer (Xiaomi 9 kg)', group: 'Laundry', size: { w: 598, d: 535, h: 850 }, color: '#f1f3f5', shape: 'washer', wallSnap: true },
  { type: 'dryer', name: 'Dryer', group: 'Laundry', size: { w: 600, d: 600, h: 850 }, color: '#f1f3f5', shape: 'washer', wallSnap: true },
  // Bathroom
  { type: 'shower', name: 'Shower area', group: 'Bathroom', size: { w: 900, d: 900, h: 2000 }, color: '#e8eef2', shape: 'shower', wallSnap: true },
  { type: 'toilet', name: 'Toilet', group: 'Bathroom', size: { w: 380, d: 680, h: 780 }, color: '#ffffff', shape: 'toilet', wallSnap: true },
  { type: 'basin', name: 'Basin + vanity', group: 'Bathroom', size: { w: 600, d: 450, h: 850 }, color: '#f5f5f5', shape: 'basin', wallSnap: true },
  { type: 'heater', wallMount: true, name: 'Water heater', group: 'Bathroom', size: { w: 450, d: 450, h: 600 }, elevation: 1900, color: '#f5f5f5', shape: 'box', wallSnap: true },
  // Living / dining
  { type: 'sofa3', name: 'Sofa (3-seat)', group: 'Living & dining', size: { w: 2100, d: 900, h: 850 }, color: '#7d8590', shape: 'sofa', wallSnap: true },
  { type: 'lsofa', name: 'L-shaped sofa', group: 'Living & dining', size: { w: 2600, d: 1600, h: 850 }, color: '#7d8590', shape: 'lsofa', wallSnap: true },
  { type: 'coffee', name: 'Coffee table', group: 'Living & dining', size: { w: 1200, d: 600, h: 420 }, color: '#a47b56', shape: 'table' },
  { type: 'tvconsole', name: 'TV console', group: 'Living & dining', size: { w: 1800, d: 400, h: 450 }, color: '#e8e2d8', shape: 'box', wallSnap: true },
  { type: 'tv', name: 'TV 65"', group: 'Living & dining', size: { w: 1450, d: 60, h: 840 }, elevation: 700, color: '#111418', shape: 'tv', wallSnap: true },
  { type: 'shelf', name: 'Bookshelf', group: 'Living & dining', size: { w: 800, d: 300, h: 1800 }, color: '#e8e2d8', shape: 'shelf', wallSnap: true },
  { type: 'shoe', name: 'Shoe cabinet', group: 'Living & dining', size: { w: 800, d: 350, h: 1000 }, color: '#e8e2d8', shape: 'box', wallSnap: true },
  { type: 'rug', name: 'Rug', group: 'Living & dining', size: { w: 2000, d: 1400, h: 10 }, color: '#b9a88f', shape: 'rug', flat: true },
  { type: 'lamp', name: 'Floor lamp', group: 'Living & dining', size: { w: 400, d: 400, h: 1600 }, color: '#2b2f33', shape: 'lamp' },
  { type: 'plant', name: 'Potted plant', group: 'Living & dining', size: { w: 450, d: 450, h: 1100 }, color: '#4f7a45', shape: 'plant' },
  { type: 'dining', name: 'Dining table', group: 'Living & dining', size: { w: 1400, d: 800, h: 750 }, color: '#a47b56', shape: 'table' },
  { type: 'chair', name: 'Dining chair', group: 'Living & dining', size: { w: 450, d: 500, h: 880 }, color: '#5b4636', shape: 'chair' },
  { type: 'aircon', wallMount: true, name: 'Aircon (wall unit)', group: 'Living & dining', size: { w: 900, d: 230, h: 300 }, elevation: 2150, color: '#fafafa', shape: 'aircon', wallSnap: true },
  // Bedroom / study
  { type: 'bedq', name: 'Queen bed', group: 'Bedroom & study', size: { w: 1600, d: 2100, h: 1000 }, color: '#cfc6b8', shape: 'bed', wallSnap: true },
  { type: 'bedk', name: 'King bed', group: 'Bedroom & study', size: { w: 1900, d: 2100, h: 1000 }, color: '#cfc6b8', shape: 'bed', wallSnap: true },
  { type: 'bedss', name: 'Super single bed', group: 'Bedroom & study', size: { w: 1070, d: 1900, h: 900 }, color: '#cfc6b8', shape: 'bed', wallSnap: true },
  { type: 'beds', name: 'Single bed', group: 'Bedroom & study', size: { w: 1000, d: 2000, h: 900 }, color: '#cfc6b8', shape: 'bed', wallSnap: true },
  { type: 'bunk', name: 'Bunk bed (single)', group: 'Bedroom & study', size: { w: 1000, d: 2000, h: 1600 }, color: '#cfc6b8', shape: 'bunk', wallSnap: true },
  { type: 'bedside', name: 'Bedside table', group: 'Bedroom & study', size: { w: 450, d: 400, h: 550 }, color: '#e8e2d8', shape: 'box', wallSnap: true },
  { type: 'desk', name: 'Desk', group: 'Bedroom & study', size: { w: 1200, d: 600, h: 750 }, color: '#e8e2d8', shape: 'table', wallSnap: true },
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
