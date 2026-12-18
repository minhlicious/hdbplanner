import { Blob as NodeBlob } from 'node:buffer'
import { clear, entries, setMany } from 'idb-keyval'
import { beforeEach, describe, expect, it } from 'vitest'
import { createProject } from '../model/types'
import * as s from '../storage/projects'
import { readSettings, setSetting } from '../storage/settings'
import { syncOnce, type Remote } from './engine'

globalThis.Blob = NodeBlob as unknown as typeof Blob

/** In-memory stand-in for the Drive app folder. */
function memoryRemote() {
  const files = new Map<string, { name: string; data: Blob; updatedAt: number }>()
  let n = 0
  const remote: Remote = {
    list: async () => [...files].map(([id, f]) => ({ id, name: f.name, updatedAt: f.updatedAt })),
    read: async (id) => files.get(id)!.data,
    create: async (name, data, updatedAt) => void files.set(`f${n++}`, { name, data, updatedAt }),
    update: async (id, data, updatedAt) => void files.set(id, { ...files.get(id)!, data, updatedAt }),
    remove: async (id) => void files.delete(id),
  }
  return { remote, names: () => [...files.values()].map((f) => f.name).sort() }
}

/** Each "device" has its own localStorage + IndexedDB contents. */
type Device = { ls: Record<string, string>; idb: [IDBValidKey, unknown][] }
const blank = (): Device => ({ ls: {}, idb: [] })
async function on(d: Device, fn: () => Promise<void> | void) {
  localStorage.clear()
  await clear()
  for (const [k, v] of Object.entries(d.ls)) localStorage.setItem(k, v)
  await setMany(d.idb)
  await fn()
  d.ls = { ...localStorage }
  d.idb = await entries()
}

let tick = 1000
beforeEach(() => {
  // Strictly increasing clock so "newer" is unambiguous.
  Date.now = () => (tick += 1000)
})

describe('cloud sync', () => {
  it('copies projects, images and settings to another device', async () => {
    const { remote, names } = memoryRemote()
    const a = blank(), b = blank()
    let id = ''
    await on(a, async () => {
      const p = createProject('Flat')
      const imageId = await s.putImage(new Blob(['png']))
      p.background = { imageId, pxPerMm: null, offset: { x: 0, y: 0 }, opacity: 0.5 }
      id = s.saveProject(p).id
      setSetting('hdbp:lineWidth', '7')
      await syncOnce(remote)
    })
    expect(names()).toHaveLength(3)
    await on(b, async () => {
      const r = await syncOnce(remote)
      expect(r.changed).toEqual([id])
      const p = s.loadProject(id)!
      expect(p.name).toBe('Flat')
      expect(await (await s.getImage(p.background!.imageId))!.text()).toBe('png')
      expect(readSettings().values['hdbp:lineWidth']).toBe('7')
    })
  })

  it('newer edit wins and deletions propagate', async () => {
    const { remote, names } = memoryRemote()
    const a = blank(), b = blank()
    let id = ''
    await on(a, async () => {
      id = s.saveProject(createProject('v1')).id
      await syncOnce(remote)
    })
    await on(b, async () => {
      await syncOnce(remote)
      s.saveProject({ ...s.loadProject(id)!, name: 'v2' })
      await syncOnce(remote)
    })
    await on(a, async () => {
      await syncOnce(remote)
      expect(s.loadProject(id)!.name).toBe('v2')
      await s.deleteProject(id)
      await syncOnce(remote)
    })
    expect(names()).toEqual(['meta.json'])
    await on(b, async () => {
      await syncOnce(remote)
      expect(s.loadProject(id)).toBeNull()
    })
  })

  it('keeps a project saved after it was deleted elsewhere', async () => {
    const { remote } = memoryRemote()
    const a = blank(), b = blank()
    let id = ''
    await on(a, async () => {
      id = s.saveProject(createProject('x')).id
      await syncOnce(remote)
    })
    await on(b, async () => void (await syncOnce(remote)))
    await on(a, async () => {
      await s.deleteProject(id)
      await syncOnce(remote)
    })
    await on(b, async () => {
      s.saveProject({ ...s.loadProject(id)!, name: 'edited later' })
      await syncOnce(remote)
      expect(s.loadProject(id)!.name).toBe('edited later')
    })
    await on(a, async () => {
      await syncOnce(remote)
      expect(s.loadProject(id)!.name).toBe('edited later')
    })
  })
})
