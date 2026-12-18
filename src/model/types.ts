import type { Opening } from './openings'

/** All lengths are in millimetres in plan (world) space unless noted. */
export type Vec2 = { x: number; y: number }

export const ROOM_TYPES = [
  'Living',
  'Dining',
  'Kitchen',
  'Master Bedroom',
  'Bedroom',
  'Bathroom/WC',
  'Household Shelter',
  'Service Yard',
  'Utility',
  'Store',
  'Balcony/Corridor',
] as const
export type RoomType = (typeof ROOM_TYPES)[number]

/** A traced line on the plan (e.g. one face of a wall). Walls of any thickness are drawn as two lines. */
export interface Line extends LayerFlags {
  id: string
  a: Vec2
  b: Vec2
  /** Optional name shown in the layers panel. */
  name?: string
}

/** Shown or hidden, locked or free: set from the layers panel. */
export interface LayerFlags {
  hidden?: boolean
  /** Locked things can't be clicked, moved or deleted on the canvas. */
  locked?: boolean
}

export interface Room extends LayerFlags {
  id: string
  type: RoomType
  name: string
  polygon: Vec2[]
  /** Overrides the flat's wall colour for this room's walls. */
  wallColor?: string
  /** Overrides the flat's floor finish for this room. */
  floor?: FloorFinish
}

export type FloorPattern = 'plain' | 'planks' | 'tiles' | 'marble'
export interface FloorFinish {
  pattern: FloorPattern
  color: string
}

/** Flat-wide look: default colours and the outdoor scene. */
export interface Finishes {
  wallColor: string
  floor: FloorFinish
  backdrop: boolean
  /** Storey the flat is on; sets how far below the ground is. */
  storey: number
}

export const defaultFinishes = (): Finishes => ({
  wallColor: '#ece8e1',
  floor: { pattern: 'planks', color: '#c8a27a' },
  backdrop: true,
  storey: 10,
})

/** Placed objects (cabinets, furniture) — filled in by later steps. */
export interface PlacedItem extends LayerFlags {
  id: string
  /** Optional name shown in the layers panel (furniture keeps its name in props.name). */
  name?: string
  kind: string
  position: Vec2
  elevation: number
  rotation: number
  size: { w: number; d: number; h: number }
  props?: Record<string, unknown>
}

export interface BackgroundImage {
  /** Key of the image blob in IndexedDB. */
  imageId: string
  /** Image pixels per millimetre, set by calibration. null = not calibrated. */
  pxPerMm: number | null
  offset: Vec2
  opacity: number
}

export interface Project {
  schemaVersion: 1
  id: string
  name: string
  createdAt: number
  updatedAt: number
  ceilingHeight: number
  background: BackgroundImage | null
  lines: Line[]
  rooms: Room[]
  cabinets: PlacedItem[]
  items: PlacedItem[]
  openings: Opening[]
  finishes: Finishes
}

export interface ProjectMeta {
  id: string
  name: string
  updatedAt: number
}

export const newId = () => crypto.randomUUID()

export function createProject(name: string): Project {
  const now = Date.now()
  return {
    schemaVersion: 1,
    id: newId(),
    name,
    createdAt: now,
    updatedAt: now,
    ceilingHeight: 2600,
    background: null,
    lines: [],
    rooms: [],
    cabinets: [],
    items: [],
    openings: [],
    finishes: defaultFinishes(),
  }
}

/** Fills in fields added after a project was saved. */
export function normalizeProject(p: Project): Project {
  return { ...p, openings: p.openings ?? [], items: p.items ?? [], cabinets: p.cabinets ?? [], lines: p.lines ?? [], rooms: p.rooms ?? [], finishes: { ...defaultFinishes(), ...p.finishes } }
}
