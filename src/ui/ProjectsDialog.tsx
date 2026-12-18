import { useRef, useState } from 'react'
import * as storage from '../storage/projects'
import { useStore } from '../state/store'

export function ProjectsDialog({ onClose }: { onClose: () => void }) {
  const { project, dirty, open, newProject, replace } = useStore()
  const [list, setList] = useState(storage.listProjects)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const refresh = () => setList(storage.listProjects())

  const confirmDiscard = () => !dirty || confirm('You have unsaved changes. Discard them?')

  const onNew = () => {
    const name = prompt('Project name', 'New flat')
    if (!name || !confirmDiscard()) return
    newProject(name)
    onClose()
  }
  const onOpen = (id: string) => {
    if (!confirmDiscard()) return
    open(id)
    onClose()
  }
  const onRename = (id: string, current: string) => {
    const name = prompt('Rename project', current)
    if (!name) return
    const p = storage.loadProject(id)
    if (!p) return
    storage.saveProject({ ...p, name })
    if (id === project.id) useStore.getState().update((d) => void (d.name = name))
    refresh()
  }
  const onDuplicate = async (id: string, current: string) => {
    await storage.duplicateProject(id, `${current} (copy)`)
    refresh()
  }
  const onDelete = async (id: string, name: string) => {
    if (!confirm(`Delete "${name}"? This cannot be undone.`)) return
    await storage.deleteProject(id)
    refresh()
  }
  const onExport = async (id: string) => {
    const p = id === project.id ? project : storage.loadProject(id)
    if (!p) return
    const url = URL.createObjectURL(await storage.exportProject(p))
    const a = document.createElement('a')
    a.href = url
    a.download = `${p.name.replace(/[^\w-]+/g, '_')}.hdbplan.json`
    a.click()
    URL.revokeObjectURL(url)
  }
  const onImport = async (f: File) => {
    try {
      if (!confirmDiscard()) return
      replace(await storage.importProject(await f.text()))
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>Projects</h2>
          <button onClick={onClose} aria-label="Close">✕</button>
        </header>
        <div className="row">
          <button className="primary" onClick={onNew}>New project</button>
          <button onClick={() => fileInput.current?.click()}>Import JSON…</button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])}
          />
        </div>
        {error && <p className="error">{error}</p>}
        {list.length === 0 ? (
          <p className="muted">No saved projects yet.</p>
        ) : (
          <table className="projects">
            <tbody>
              {list.map((m) => (
                <tr key={m.id} className={m.id === project.id ? 'current' : ''}>
                  <td>
                    <button className="link" onClick={() => onOpen(m.id)}>{m.name}</button>
                  </td>
                  <td className="muted">{new Date(m.updatedAt).toLocaleString()}</td>
                  <td className="actions">
                    <button onClick={() => onRename(m.id, m.name)}>Rename</button>
                    <button onClick={() => onDuplicate(m.id, m.name)}>Duplicate</button>
                    <button onClick={() => onExport(m.id)}>Export</button>
                    <button className="danger" onClick={() => onDelete(m.id, m.name)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
