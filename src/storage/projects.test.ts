import { Blob as NodeBlob } from 'node:buffer'
import { beforeEach, describe, expect, it } from 'vitest'
import { createProject } from '../model/types'
import * as s from './projects'

// jsdom's Blob lacks arrayBuffer(); use Node's, as browsers have it.
globalThis.Blob = NodeBlob as unknown as typeof Blob
beforeEach(() => localStorage.clear())

describe('project storage', () => {
  it('saves, lists and loads several named projects', () => {
    s.saveProject(createProject('A'))
    const b = s.saveProject(createProject('B'))
    expect(s.listProjects().map((m) => m.name).sort()).toEqual(['A', 'B'])
    expect(s.loadProject(b.id)?.name).toBe('B')
  })

  it('deletes a project and its image', async () => {
    const p = createProject('A')
    const imageId = await s.putImage(new Blob(['x']))
    p.background = { imageId, pxPerMm: null, offset: { x: 0, y: 0 }, opacity: 0.5 }
    s.saveProject(p)
    await s.deleteProject(p.id)
    expect(s.listProjects()).toEqual([])
    expect(await s.getImage(imageId)).toBeUndefined()
  })

  it('round-trips export/import as a new project', async () => {
    const p = createProject('Flat')
    p.lines.push({ id: 'l', a: { x: 0, y: 0 }, b: { x: 1000, y: 0 } })
    s.saveProject(p)
    const blob = await s.exportProject(p)
    const imported = await s.importProject(await blob.text())
    expect(imported.id).not.toBe(p.id)
    expect(imported.lines).toEqual(p.lines)
    expect(s.listProjects()).toHaveLength(2)
  })

  it('carries attached 3D models through export/import', async () => {
    const p = createProject('Flat')
    const modelId = await s.putImage(new Blob(['glb-bytes']))
    p.items.push({ id: 'i', kind: 'furniture', position: { x: 0, y: 0 }, elevation: 0, rotation: 0, size: { w: 1, d: 1, h: 1 }, props: { modelId } })
    const imported = await s.importProject(await (await s.exportProject(p)).text())
    const newModel = imported.items[0].props!.modelId as string
    expect(newModel).not.toBe(modelId)
    expect(await (await s.getImage(newModel))!.text()).toBe('glb-bytes')
  })

  it('rejects non-planner files', async () => {
    await expect(s.importProject('{"foo":1}')).rejects.toThrow()
  })
})
