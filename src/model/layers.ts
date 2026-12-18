import type { LayerFlags, Project } from './types'
import { CATEGORIES, isCabinet } from './catalog'
import { isFurniture } from './furniture'
import { DOOR_TYPES, WINDOW_TYPES } from './openings'

/** Every kind of thing the layers panel lists. */
export type LayerKind = 'line' | 'room' | 'opening' | 'cabinet' | 'item'
export type LayerRef = { kind: LayerKind; id: string }

/** Which view can select (and edit) each kind. */
export const LAYER_VIEW: Record<LayerKind, '2d' | '3d'> = { line: '2d', room: '2d', opening: '2d', cabinet: '3d', item: '3d' }

export interface Layer extends LayerRef {
  label: string
  /** Name typed by the user, or '' when the label is generated. */
  name: string
  hidden: boolean
  locked: boolean
}

export interface LayerGroup {
  kind: LayerKind
  title: string
  layers: Layer[]
}

const GROUP_TITLES: Record<LayerKind, string> = {
  line: 'Walls',
  room: 'Rooms',
  opening: 'Doors & windows',
  cabinet: 'Cabinets',
  item: 'Furniture',
}

const openingLabel = (kind: 'door' | 'window', type: string) => {
  const t = [...DOOR_TYPES, ...WINDOW_TYPES].find((x) => x.type === type)?.label ?? ''
  return `${t} ${kind}`.trim()
}

type Named = LayerFlags & { id: string; name?: string }

function listOf(p: Project, kind: LayerKind): Named[] {
  switch (kind) {
    case 'line': return p.lines
    case 'room': return p.rooms
    case 'opening': return p.openings
    case 'cabinet': return p.cabinets
    case 'item': return p.items
  }
}

/** Finds the object a layer row points at. */
export function findLayer(p: Project, ref: LayerRef): Named | undefined {
  return listOf(p, ref.kind).find((x) => x.id === ref.id)
}

/** Groups in panel order, each listing its objects oldest first. */
export function layerGroups(p: Project): LayerGroup[] {
  const row = (kind: LayerKind, o: Named, label: string, name = o.name ?? ''): Layer => ({
    kind,
    id: o.id,
    label: name || label,
    name,
    hidden: !!o.hidden,
    locked: !!o.locked,
  })
  // Furniture and cabinets first: they are what the list is mostly for.
  const groups: LayerGroup[] = [
    {
      kind: 'item',
      title: GROUP_TITLES.item,
      layers: p.items.map((f) => row('item', f, 'Item', isFurniture(f) ? f.props.name : f.name)),
    },
    {
      kind: 'cabinet',
      title: GROUP_TITLES.cabinet,
      layers: p.cabinets.map((c) => row('cabinet', c, `${isCabinet(c) ? CATEGORIES[c.props.category]?.label ?? 'Cabinet' : 'Cabinet'} ${c.size.w}`)),
    },
    { kind: 'opening', title: GROUP_TITLES.opening, layers: p.openings.map((o) => row('opening', o, openingLabel(o.kind, o.type))) },
    { kind: 'line', title: GROUP_TITLES.line, layers: p.lines.map((l, i) => row('line', l, `Wall line ${i + 1}`)) },
    { kind: 'room', title: GROUP_TITLES.room, layers: p.rooms.map((r) => row('room', r, r.type, r.name)) },
  ]
  return groups
}

/** Renames a layer. An empty name falls back to the generated label (rooms keep their type). */
export function renameLayer(p: Project, ref: LayerRef, name: string) {
  const o = findLayer(p, ref)
  if (!o) return
  const n = name.trim()
  if (ref.kind === 'room') {
    const r = p.rooms.find((x) => x.id === ref.id)!
    r.name = n || r.type
  } else if (ref.kind === 'item') {
    const f = p.items.find((x) => x.id === ref.id)!
    if (isFurniture(f)) f.props.name = n || f.props.name
    else if (n) f.name = n
    else delete f.name
  } else if (n) o.name = n
  else delete o.name
}

export function setLayerFlag(p: Project, ref: LayerRef, flag: 'hidden' | 'locked', on: boolean) {
  const o = findLayer(p, ref)
  if (!o) return
  if (on) o[flag] = true
  else delete o[flag]
}

/** Removes a layer unless it is locked. Returns whether it was removed. */
export function removeLayer(p: Project, ref: LayerRef): boolean {
  const o = findLayer(p, ref)
  if (!o || o.locked) return false
  const keep = <T extends { id: string }>(xs: T[]) => xs.filter((x) => x.id !== ref.id)
  if (ref.kind === 'line') p.lines = keep(p.lines)
  else if (ref.kind === 'room') p.rooms = keep(p.rooms)
  else if (ref.kind === 'opening') p.openings = keep(p.openings)
  else if (ref.kind === 'cabinet') p.cabinets = keep(p.cabinets)
  else p.items = keep(p.items)
  return true
}

/** Hidden things are not drawn; locked things can't be picked or moved on the canvas. */
export const visible = <T extends LayerFlags>(x: T) => !x.hidden
export const pickable = <T extends LayerFlags>(x: T) => !x.hidden && !x.locked
