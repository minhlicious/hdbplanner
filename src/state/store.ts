import { create } from 'zustand'
import { createProject, type Project } from '../model/types'
import * as storage from '../storage/projects'

const LAST_KEY = 'hdbp:last'

interface State {
  project: Project
  dirty: boolean
  /** Apply an edit to the current project (marks unsaved). */
  update: (fn: (p: Project) => void) => void
  save: () => void
  open: (id: string) => boolean
  newProject: (name: string) => void
  replace: (p: Project) => void
}

function initial(): Project {
  const last = localStorage.getItem(LAST_KEY)
  return (last && storage.loadProject(last)) || createProject('Untitled flat')
}

export const useStore = create<State>((set, get) => ({
  project: initial(),
  dirty: false,
  update: (fn) => {
    const p = structuredClone(get().project)
    fn(p)
    set({ project: p, dirty: true })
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
    set({ project: p, dirty: false })
    return true
  },
  newProject: (name) => set({ project: createProject(name), dirty: true }),
  replace: (p) => {
    localStorage.setItem(LAST_KEY, p.id)
    set({ project: p, dirty: false })
  },
}))
