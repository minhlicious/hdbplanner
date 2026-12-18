import { lazy, Suspense, useEffect, useState } from 'react'
import { useStore } from './state/store'
import { Editor2D } from './editor/Editor2D'
import { ProjectsDialog } from './ui/ProjectsDialog'
import { HelpDialog, HELP_SEEN_KEY } from './ui/HelpDialog'
import { Kbd } from './ui/Kbd'
import { useAutoUpdate } from './pwa'
import { AccountButton } from './ui/AccountButton'

const View3D = lazy(() => import('./view3d/View3D'))

type View = '2d' | '3d'

export default function App() {
  const { project, dirty, save, update } = useStore()
  const [showProjects, setShowProjects] = useState(false)
  const [view, setView] = useState<View>('2d')
  const updatePending = useAutoUpdate()
  // Open the manual once on the first visit.
  const [showHelp, setShowHelp] = useState(() => !localStorage.getItem(HELP_SEEN_KEY))
  const closeHelp = () => {
    localStorage.setItem(HELP_SEEN_KEY, '1')
    setShowHelp(false)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === 's') {
        e.preventDefault()
        useStore.getState().save()
      } else if (mod && k === 'o') {
        e.preventDefault()
        setShowProjects(true)
      } else if (!mod) {
        const el = e.target as HTMLElement
        if (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) return
        if (k === '1' || k === '2') setView(k === '1' ? '2d' : '3d')
        else if (k === '?' || k === 'h') setShowHelp(true)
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
        <button className="primary" onClick={save} title="Save (Ctrl+S)">
          Save{dirty ? ' •' : ''} <Kbd k="Ctrl+S" />
        </button>
        <button onClick={() => setShowProjects(true)} title="Projects (Ctrl+O)">Projects… <Kbd k="Ctrl+O" /></button>
        <button onClick={() => setShowHelp(true)} title="? or H">Help <Kbd k="?" /></button>
        <AccountButton />
        <a
          className="version"
          href={`https://github.com/minhlicious/hdbplanner/commit/${__BUILD_COMMIT__}`}
          target="_blank"
          rel="noreferrer"
          title={`Built ${__BUILD_TIME__}`}
        >
          Updated {new Date(__BUILD_TIME__).toLocaleString('en-SG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Singapore' })} · {__BUILD_COMMIT__}
        </a>
        <nav className="tabs">
          <button className={view === '2d' ? 'active' : ''} onClick={() => setView('2d')} title="2D plan (1)">2D plan <Kbd k="1" /></button>
          <button className={view === '3d' ? 'active' : ''} onClick={() => setView('3d')} title="3D view (2)">3D view <Kbd k="2" /></button>
        </nav>
      </header>
      <main className="workspace editor">
        {view === '2d' ? (
          <Editor2D key={project.id} />
        ) : (
          <Suspense fallback={<p className="muted placeholder">Loading 3D…</p>}>
            <View3D key={project.id} />
          </Suspense>
        )}
      </main>
      {showProjects && <ProjectsDialog onClose={() => setShowProjects(false)} />}
      {showHelp && <HelpDialog onClose={closeHelp} />}
      {updatePending && (
        <div className="update-banner" role="status">
          New version ready. Save to update.
          <button className="primary" onClick={save}>Save and update</button>
        </div>
      )}
    </div>
  )
}
