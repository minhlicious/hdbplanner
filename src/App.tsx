import { useEffect, useState } from 'react'
import { useStore } from './state/store'
import { Editor2D } from './editor/Editor2D'
import { ProjectsDialog } from './ui/ProjectsDialog'

type View = '2d' | '3d'

export default function App() {
  const { project, dirty, save, update } = useStore()
  const [showProjects, setShowProjects] = useState(false)
  const [view, setView] = useState<View>('2d')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        useStore.getState().save()
      }
    }
    const onUnload = (e: BeforeUnloadEvent) => {
      if (useStore.getState().dirty) e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('beforeunload', onUnload)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [])

  return (
    <div className="app">
      <header className="topbar">
        <strong className="brand">HDB Planner</strong>
        <input
          className="name"
          value={project.name}
          onChange={(e) => update((p) => void (p.name = e.target.value))}
          aria-label="Project name"
        />
        <button className="primary" onClick={save} title="Ctrl+S">
          Save{dirty ? ' •' : ''}
        </button>
        <button onClick={() => setShowProjects(true)}>Projects…</button>
        <nav className="tabs">
          <button className={view === '2d' ? 'active' : ''} onClick={() => setView('2d')}>2D plan</button>
          <button className={view === '3d' ? 'active' : ''} onClick={() => setView('3d')}>3D view</button>
        </nav>
      </header>
      <main className="workspace editor">
        {view === '2d' ? <Editor2D key={project.id} /> : <p className="muted placeholder">3D view (step 4)</p>}
      </main>
      {showProjects && <ProjectsDialog onClose={() => setShowProjects(false)} />}
    </div>
  )
}
