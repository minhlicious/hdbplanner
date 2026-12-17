import { create } from 'zustand'
import { createProject, type Project } from '../model/types'
import * as storage from '../storage/projects'

const LAST_KEY = 'hdbp:last'
const HISTORY_LIMIT = 100

interface State {
  project: Project
  dirty: boolean
  past: Project[]
  future: Project[]
  /** Apply an edit to the current project (marks unsaved, records undo). */
  update: (fn: (p: Project) => void, opts?: { history?: boolean }) => void
  /** Record an undo point without changing anything (e.g. at drag start). */
  checkpoint: () => void
  undo: () => void
  redo: () => void
  save: () => void
  open: (id: string) => boolean
  newProject: (name: string) => void
  replace: (p: Project) => void
}

function initial(): Project {
  const last = localStorage.getItem(LAST_KEY)
  return (last && storage.loadProject(last)) || createProject('Untitled flat')
}

const fresh = (project: Project, dirty: boolean) => ({ project, dirty, past: [], future: [] })

export const useStore = create<State>((set, get) => ({
  ...fresh(initial(), false),
  update: (fn, opts) => {
    const { project, past } = get()
    const next = structuredClone(project)
    fn(next)
    const record = opts?.history !== false
    set({
      project: next,
      dirty: true,
      ...(record ? { past: [...past, project].slice(-HISTORY_LIMIT), future: [] } : {}),
    })
  },
  checkpoint: () => {
    const { project, past } = get()
    set({ past: [...past, project].slice(-HISTORY_LIMIT), future: [] })
  },
  undo: () => {
    const { project, past, future } = get()
    const prev = past.at(-1)
    if (!prev) return
    set({ project: prev, past: past.slice(0, -1), future: [project, ...future], dirty: true })
  },
  redo: () => {
    const { project, past, future } = get()
    const [next, ...rest] = future
    if (!next) return
    set({ project: next, past: [...past, project], future: rest, dirty: true })
  },
  save: () => {
    const saved = storage.saveProject(get().project)
    localStorage.setItem(LAST_KEY, saved.id)
    set({ project: saved, dirty: false })
  },
  open: (id) => {
    const p = storage.loadProject(id)
    if (!p) return false
    localStorage.setItem(LAST_KEY, id)
    set(fresh(p, false))
    return true
  },
  newProject: (name) => set(fresh(createProject(name), true)),
  replace: (p) => {
    localStorage.setItem(LAST_KEY, p.id)
    set(fresh(p, false))
  },
}))
