import { del, get, set } from 'idb-keyval'
import { newId, type Project, type ProjectMeta } from '../model/types'

/**
 * Project data lives in localStorage (small JSON).
 * Images (floor plan scans) live in IndexedDB to avoid the ~5MB localStorage cap.
 */
const INDEX_KEY = 'hdbp:index'
const projectKey = (id: string) => `hdbp:project:${id}`
const imageKey = (id: string) => `hdbp:image:${id}`

export function listProjects(): ProjectMeta[] {
  const raw = localStorage.getItem(INDEX_KEY)
  const list: ProjectMeta[] = raw ? JSON.parse(raw) : []
  return list.sort((a, b) => b.updatedAt - a.updatedAt)
}

function writeIndex(list: ProjectMeta[]) {
  localStorage.setItem(INDEX_KEY, JSON.stringify(list))
}

export function saveProject(p: Project): Project {
  const saved = { ...p, updatedAt: Date.now() }
  localStorage.setItem(projectKey(p.id), JSON.stringify(saved))
  const list = listProjects().filter((m) => m.id !== p.id)
  list.push({ id: saved.id, name: saved.name, updatedAt: saved.updatedAt })
  writeIndex(list)
  return saved
}

export function loadProject(id: string): Project | null {
  const raw = localStorage.getItem(projectKey(id))
  return raw ? (JSON.parse(raw) as Project) : null
}

export async function deleteProject(id: string) {
  const p = loadProject(id)
  if (p?.background) await deleteImage(p.background.imageId)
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
  return saveProject(copy)
}

export async function putImage(blob: Blob): Promise<string> {
  const id = newId()
  await set(imageKey(id), blob)
  return id
}

export const getImage = (id: string) => get<Blob>(imageKey(id))
export const deleteImage = (id: string) => del(imageKey(id))

/* ---------- JSON export / import (image embedded as data URL) ---------- */

interface ExportFile {
  format: 'hdbplanner'
  project: Project
  image?: string
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(r.result as string)
    r.onerror = () => rej(r.error)
    r.readAsDataURL(b)
  })

export async function exportProject(p: Project): Promise<Blob> {
  const file: ExportFile = { format: 'hdbplanner', project: p }
  if (p.background) {
    const blob = await getImage(p.background.imageId)
    if (blob) file.image = await blobToDataUrl(blob)
  }
  return new Blob([JSON.stringify(file)], { type: 'application/json' })
}

export async function importProject(json: string): Promise<Project> {
  const file = JSON.parse(json) as ExportFile
  if (file.format !== 'hdbplanner' || !file.project) throw new Error('Not an HDB Planner file')
  const p: Project = { ...file.project, id: newId() }
  if (p.background) {
    if (file.image) {
      const blob = await (await fetch(file.image)).blob()
      p.background = { ...p.background, imageId: await putImage(blob) }
    } else p.background = null
  }
  return saveProject(p)
}
