import { del, get, set } from 'idb-keyval'
import { newId, normalizeProject as normalizeBase, type Project, type ProjectMeta } from '../model/types'
import { normalizeCabinet } from '../model/catalog'

const normalizeProject = (p: Project): Project => {
  const n = normalizeBase(p)
  return { ...n, cabinets: n.cabinets.map(normalizeCabinet) }
}

/**
 * Project data lives in localStorage (small JSON).
 * Images (floor plan scans) live in IndexedDB to avoid the ~5MB localStorage cap.
 */
const INDEX_KEY = 'hdbp:index'
const projectKey = (id: string) => `hdbp:project:${id}`
const imageKey = (id: string) => `hdbp:image:${id}`
const DELETED_KEY = 'hdbp:deleted'

/* ---------- change notifications (used by cloud sync) ---------- */

const listeners = new Set<() => void>()
/** Subscribe to user-made changes to stored projects or synced settings. */
export function onLocalChange(fn: () => void) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
export const notifyLocalChange = () => listeners.forEach((fn) => fn())

/** Deleted project ids → time of deletion, so deletions sync to other devices. */
export function getTombstones(): Record<string, number> {
  const raw = localStorage.getItem(DELETED_KEY)
  return raw ? JSON.parse(raw) : {}
}
export function setTombstones(t: Record<string, number>) {
  localStorage.setItem(DELETED_KEY, JSON.stringify(t))
}

export function listProjects(): ProjectMeta[] {
  const raw = localStorage.getItem(INDEX_KEY)
  const list: ProjectMeta[] = raw ? JSON.parse(raw) : []
  return list.sort((a, b) => b.updatedAt - a.updatedAt)
}

function writeIndex(list: ProjectMeta[]) {
  localStorage.setItem(INDEX_KEY, JSON.stringify(list))
}

export function saveProject(p: Project): Project {
  const saved = writeProjectRaw({ ...p, updatedAt: Date.now() })
  notifyLocalChange()
  return saved
}

/** Store a project exactly as given (keeps its updatedAt; no change notification). */
export function writeProjectRaw(p: Project): Project {
  localStorage.setItem(projectKey(p.id), JSON.stringify(p))
  const list = listProjects().filter((m) => m.id !== p.id)
  list.push({ id: p.id, name: p.name, updatedAt: p.updatedAt })
  writeIndex(list)
  return p
}

export function loadProject(id: string): Project | null {
  const raw = localStorage.getItem(projectKey(id))
  return raw ? normalizeProject(JSON.parse(raw) as Project) : null
}

export async function deleteProject(id: string) {
  await removeProjectRaw(id)
  setTombstones({ ...getTombstones(), [id]: Date.now() })
  notifyLocalChange()
}

/** Remove a project and its blobs (no tombstone, no change notification). */
export async function removeProjectRaw(id: string) {
  const p = loadProject(id)
  for (const b of p ? blobIds(p) : []) await deleteImage(b)
  localStorage.removeItem(projectKey(id))
  writeIndex(listProjects().filter((m) => m.id !== id))
}

export async function duplicateProject(id: string, name: string): Promise<Project | null> {
  const p = loadProject(id)
  if (!p) return null
  const copy: Project = structuredClone(p)
  copy.id = newId()
  copy.name = name
  copy.createdAt = Date.now()
  if (p.background) {
    const blob = await getImage(p.background.imageId)
    copy.background!.imageId = blob ? await putImage(blob) : ''
    if (!blob) copy.background = null
  }
  await remapModels(copy, async (id) => {
    const blob = await getImage(id)
    return blob ? putImage(blob) : undefined
  })
  return saveProject(copy)
}

export async function putImage(blob: Blob): Promise<string> {
  const id = newId()
  await set(imageKey(id), blob)
  return id
}

export const getImage = (id: string) => get<Blob>(imageKey(id))
export const putImageWithId = (id: string, blob: Blob) => set(imageKey(id), blob)

/** Every blob (floor plan image, GLB models) a project refers to. */
export function blobIds(p: Project): string[] {
  return [...(p.background?.imageId ? [p.background.imageId] : []), ...modelIds(p)]
}

/** GLB models attached to furniture are stored as blobs alongside images. */
export function modelIds(p: Project): string[] {
  return [...p.items, ...p.cabinets]
    .map((i) => i.props?.modelId)
    .filter((x): x is string => typeof x === 'string' && !!x)
}

async function remapModels(p: Project, map: (id: string) => Promise<string | undefined>) {
  for (const item of [...p.items, ...p.cabinets]) {
    const id = item.props?.modelId
    if (typeof id !== 'string' || !id) continue
    const next = await map(id)
    if (next) item.props!.modelId = next
    else delete item.props!.modelId
  }
}
export const deleteImage = (id: string) => del(imageKey(id))

/* ---------- JSON export / import (image embedded as data URL) ---------- */

interface ExportFile {
  format: 'hdbplanner'
  project: Project
  image?: string
  models?: Record<string, string>
}

async function blobToDataUrl(b: Blob): Promise<string> {
  const bytes = new Uint8Array(await b.arrayBuffer())
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:${b.type || 'application/octet-stream'};base64,${btoa(bin)}`
}

export async function exportProject(p: Project): Promise<Blob> {
  const file: ExportFile = { format: 'hdbplanner', project: p }
  if (p.background) {
    const blob = await getImage(p.background.imageId)
    if (blob) file.image = await blobToDataUrl(blob)
  }
  for (const id of modelIds(p)) {
    const blob = await getImage(id)
    if (blob) (file.models ??= {})[id] = await blobToDataUrl(blob)
  }
  return new Blob([JSON.stringify(file)], { type: 'application/json' })
}

export async function importProject(json: string): Promise<Project> {
  const file = JSON.parse(json) as ExportFile
  if (file.format !== 'hdbplanner' || !file.project) throw new Error('Not an HDB Planner file')
  const p: Project = normalizeProject({ ...file.project, id: newId() })
  if (p.background) {
    if (file.image) {
      const blob = await (await fetch(file.image)).blob()
      p.background = { ...p.background, imageId: await putImage(blob) }
    } else p.background = null
  }
  await remapModels(p, async (id) => {
    const url = file.models?.[id]
    return url ? putImage(await (await fetch(url)).blob()) : undefined
  })
  return saveProject(p)
}
