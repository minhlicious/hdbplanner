import { beforeEach, describe, expect, it } from 'vitest'
import { createProject } from '../model/types'
import * as s from './projects'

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
    p.walls.push({ id: 'w', a: { x: 0, y: 0 }, b: { x: 1000, y: 0 }, thickness: 150 })
    s.saveProject(p)
    const blob = await s.exportProject(p)
    const imported = await s.importProject(await blob.text())
    expect(imported.id).not.toBe(p.id)
    expect(imported.walls).toEqual(p.walls)
    expect(s.listProjects()).toHaveLength(2)
  })

  it('rejects non-planner files', async () => {
    await expect(s.importProject('{"foo":1}')).rejects.toThrow()
  })
})
