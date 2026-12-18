import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useStore } from './state/store'
import { Editor2D } from './editor/Editor2D'
import { ProjectsDialog } from './ui/ProjectsDialog'
import { HelpDialog, HELP_SEEN_KEY } from './ui/HelpDialog'
import { Kbd } from './ui/Kbd'
import { useAutoUpdate } from './pwa'
import { WhatsNewDialog } from './ui/WhatsNewDialog'
import { CHANGELOG, CHANGELOG_SEEN_KEY, unseenEntries, type ChangelogEntry } from './changelog'
import { AccountButton } from './ui/AccountButton'
import { useUi } from './state/ui'

const View3D = lazy(() => import('./view3d/View3D'))

export default function App() {
  const { project, dirty, save, update } = useStore()
  const [showProjects, setShowProjects] = useState(false)
  const { view, setView } = useUi()
  // Present hides every control so the plan or model fills the screen.
  const [present, setPresent] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const updatePending = useAutoUpdate()
  // Open the manual once on the first visit.
  const [showHelp, setShowHelp] = useState(() => !localStorage.getItem(HELP_SEEN_KEY))
  // After an update, show what changed since the last visit. First-time visitors get the manual instead.
  const [whatsNew, setWhatsNew] = useState<ChangelogEntry[] | null>(() => {
    if (!localStorage.getItem(HELP_SEEN_KEY)) return null
    const unseen = unseenEntries(localStorage.getItem(CHANGELOG_SEEN_KEY))
    return unseen.length ? unseen : null
  })
  useEffect(() => {
    if (!localStorage.getItem(HELP_SEEN_KEY) && CHANGELOG[0]) localStorage.setItem(CHANGELOG_SEEN_KEY, CHANGELOG[0].id)
  }, [])
  const closeWhatsNew = () => {
    if (CHANGELOG[0]) localStorage.setItem(CHANGELOG_SEEN_KEY, CHANGELOG[0].id)
    setWhatsNew(null)
  }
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
        if (k === '1' || k === '2') useUi.getState().setView(k === '1' ? '2d' : '3d')
        else if (k === '?' || k === 'h') setShowHelp(true)
        else if (k === 'p') setPresent((v) => !v)
        else if (k === 'escape') setPresent(false)
      }
    }
    const onUnload = (e: BeforeUnloadEvent) => {
      if (useStore.getState().dirty) e.preventDefault()
    }
    // Close the phone menu on any tap outside it.
    const onDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('beforeunload', onUnload)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [])

  return (
    <div className={`app${present ? ' presenting' : ''}`}>
      <header className="topbar">
        <strong className="brand">HDB Planner</strong>
        <input
          className="name"
          value={project.name}
          onChange={(e) => update((p) => void (p.name = e.target.value))}
          aria-label="Project name"
        />
        <div className={`menu${menuOpen ? ' open' : ''}`} ref={menuRef}>
          <button className="menu-toggle" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen} aria-label="Menu">
            ⋯{dirty && <span className="dirty-dot" />}
          </button>
          <div className="menu-items" onClick={(e) => (e.target as HTMLElement).closest('.menu-items > button') && setMenuOpen(false)}>
            <button className="primary" onClick={save} title="Save (Ctrl+S)">
              Save{dirty ? ' •' : ''} <Kbd k="Ctrl+S" />
            </button>
            <button onClick={() => setShowProjects(true)} title="Projects (Ctrl+O)">Projects… <Kbd k="Ctrl+O" /></button>
            <button onClick={() => setShowHelp(true)} title="? or H">Help <Kbd k="?" /></button>
            <AccountButton />
            <button
              className="version"
              onClick={() => setWhatsNew(CHANGELOG)}
              title={`What's new · built ${__BUILD_TIME__}`}
            >
              Updated {new Date(__BUILD_TIME__).toLocaleString('en-SG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Singapore' })} · {__BUILD_COMMIT__}
            </button>
          </div>
        </div>
        <button className="present-btn icon" onClick={() => setPresent(true)} title="Present: hide all controls (P)" aria-label="Present">
          <EyeIcon off />
        </button>
        <nav className="tabs">
          <button className={view === '2d' ? 'active' : ''} onClick={() => setView('2d')} title="2D plan (1)">2D<span className="long"> plan</span> <Kbd k="1" /></button>
          <button className={view === '3d' ? 'active' : ''} onClick={() => setView('3d')} title="3D view (2)">3D<span className="long"> view</span> <Kbd k="2" /></button>
        </nav>
      </header>
      <main className="workspace editor">
        {view === '2d' ? (
          <Editor2D key={project.id} />
        ) : (
          <Suspense fallback={<p className="muted placeholder">Loading 3D…</p>}>
            <View3D key={project.id} present={present} />
          </Suspense>
        )}
      </main>
      {present && (
        <button className="present-exit icon" onClick={() => setPresent(false)} title="Show controls (P or Esc)" aria-label="Show controls">
          <EyeIcon />
        </button>
      )}
      {showProjects && <ProjectsDialog onClose={() => setShowProjects(false)} />}
      {showHelp && <HelpDialog onClose={closeHelp} />}
      {whatsNew && !showHelp && <WhatsNewDialog entries={whatsNew} onClose={closeWhatsNew} />}
      {updatePending && (
        <div className="update-banner" role="status">
          New version ready. Save to update.
          <button className="primary" onClick={save}>Save and update</button>
        </div>
      )}
    </div>
  )
}

/** Eye (show) or crossed-out eye (hide) for Present mode. */
function EyeIcon({ off = false }: { off?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M3 3l18 18" />}
    </svg>
  )
}
