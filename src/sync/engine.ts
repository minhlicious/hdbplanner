import * as storage from '../storage/projects'
import { applySettings, readSettings, type SettingsSnapshot } from '../storage/settings'
import type { Project } from '../model/types'

/** A flat file store, e.g. the app's hidden folder in Google Drive. */
export interface RemoteFile {
  id: string
  name: string
  /** The project's / file's updatedAt, stored alongside the file. */
  updatedAt: number
}
export interface Remote {
  list(): Promise<RemoteFile[]>
  read(id: string): Promise<Blob>
  create(name: string, data: Blob, updatedAt: number): Promise<void>
  update(id: string, data: Blob, updatedAt: number): Promise<void>
  remove(id: string): Promise<void>
}

interface Meta {
  deleted: Record<string, number>
  settings?: SettingsSnapshot
}

const META = 'meta.json'
const projectFile = (id: string) => `project-${id}.json`
const blobPrefix = (projectId: string) => `blob-${projectId}-`
const TOMBSTONE_TTL = 365 * 24 * 3600 * 1000

const json = (v: unknown) => new Blob([JSON.stringify(v)], { type: 'application/json' })

export interface SyncResult {
  /** Projects whose local copy was replaced or removed by the remote one. */
  changed: string[]
  settingsChanged: boolean
}

/**
 * Two-way sync. The newer copy of each project wins; deletions win over
 * copies last saved before the deletion.
 */
export async function syncOnce(remote: Remote): Promise<SyncResult> {
  const files = await remote.list()
  const byName = new Map<string, RemoteFile>()
  for (const f of files) {
    const prev = byName.get(f.name)
    // Two devices may have created the same file at once: keep the newer.
    if (prev) await remote.remove((prev.updatedAt >= f.updatedAt ? f : prev).id)
    if (!prev || f.updatedAt > prev.updatedAt) byName.set(f.name, f)
  }
  const metaFile = byName.get(META)
  const remoteMeta: Meta = metaFile ? JSON.parse(await (await remote.read(metaFile.id)).text()) : { deleted: {} }

  const now = Date.now()
  const deleted: Record<string, number> = {}
  for (const src of [remoteMeta.deleted ?? {}, storage.getTombstones()])
    for (const [id, t] of Object.entries(src))
      if (now - t < TOMBSTONE_TTL) deleted[id] = Math.max(deleted[id] ?? 0, t)

  const local = new Map(storage.listProjects().map((m) => [m.id, m]))
  const remoteIds = [...byName.keys()].flatMap((n) => n.match(/^project-(.+)\.json$/)?.slice(1) ?? [])
  const blobsOf = (id: string) => [...byName.values()].filter((f) => f.name.startsWith(blobPrefix(id)))
  const changed: string[] = []

  for (const [id, t] of Object.entries(deleted)) {
    const l = local.get(id)
    const r = byName.get(projectFile(id))
    if ((l && l.updatedAt > t) || (r && r.updatedAt > t)) {
      delete deleted[id] // saved again after the deletion: keep it
      continue
    }
    if (l) {
      await storage.removeProjectRaw(id)
      local.delete(id)
      changed.push(id)
    }
    if (r) await remote.remove(r.id)
    for (const b of blobsOf(id)) await remote.remove(b.id)
  }

  for (const id of new Set([...local.keys(), ...remoteIds])) {
    if (id in deleted) continue
    const l = local.get(id)
    const r = byName.get(projectFile(id))
    if (l && (!r || l.updatedAt > r.updatedAt)) {
      const p = storage.loadProject(id)
      if (!p) continue
      const refs = storage.blobIds(p)
      const have = new Map(blobsOf(id).map((f) => [f.name.slice(blobPrefix(id).length), f]))
      for (const b of refs) {
        if (have.has(b)) continue
        const blob = await storage.getImage(b)
        if (blob) await remote.create(blobPrefix(id) + b, blob, p.updatedAt)
      }
      if (r) await remote.update(r.id, json(p), p.updatedAt)
      else await remote.create(projectFile(id), json(p), p.updatedAt)
      for (const [b, f] of have) if (!refs.includes(b)) await remote.remove(f.id)
    } else if (r && (!l || r.updatedAt > l.updatedAt)) {
      const p = JSON.parse(await (await remote.read(r.id)).text()) as Project
      const refs = storage.blobIds(p)
      for (const b of refs) {
        if (await storage.getImage(b)) continue
        const f = byName.get(blobPrefix(id) + b)
        if (f) await storage.putImageWithId(b, await remote.read(f.id))
      }
      const old = l && storage.loadProject(id)
      storage.writeProjectRaw(p)
      for (const b of old ? storage.blobIds(old) : []) if (!refs.includes(b)) await storage.deleteImage(b)
      changed.push(id)
    }
  }

  const localSettings = readSettings()
  const rs = remoteMeta.settings
  let settingsChanged = false
  let settings = rs
  if (rs && rs.updatedAt > localSettings.updatedAt) {
    applySettings(rs)
    settingsChanged = true
  } else if (localSettings.updatedAt > (rs?.updatedAt ?? 0)) settings = localSettings

  storage.setTombstones(deleted)
  const meta: Meta = { deleted, ...(settings ? { settings } : {}) }
  if (JSON.stringify(meta) !== JSON.stringify({ deleted: remoteMeta.deleted ?? {}, ...(rs ? { settings: rs } : {}) }) || !metaFile) {
    if (metaFile) await remote.update(metaFile.id, json(meta), now)
    else await remote.create(META, json(meta), now)
  }
  return { changed, settingsChanged }
}
