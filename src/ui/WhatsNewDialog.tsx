import { useEffect, useState } from 'react'
import { CHANGELOG, type ChangelogEntry } from '../changelog'

/** What changed. `entries` defaults to the whole changelog. */
export function WhatsNewDialog({ onClose, entries = CHANGELOG }: { onClose: () => void; entries?: ChangelogEntry[] }) {
  const [all, setAll] = useState(entries.length >= CHANGELOG.length)
  const shown = all ? CHANGELOG : entries
  // While open, keys only close the dialog; they don't reach the editors behind it.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) return
      e.stopPropagation()
      if (e.key === 'Escape' || e.key === 'Enter') onClose()
    }
    window.addEventListener('keydown', down, true)
    return () => window.removeEventListener('keydown', down, true)
  }, [onClose])

  const date = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-SG', { dateStyle: 'medium' })
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog whats-new" role="dialog" aria-label="What's new" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>What's new</h2>
          <button onClick={onClose}>Close <kbd className="hint">Esc</kbd></button>
        </header>
        {shown.map((e) => (
          <section key={e.id}>
            <h3>
              {e.title} <span className="muted">{date(e.date)}</span>
            </h3>
            <ul>
              {e.items.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
        ))}
        {!all && (
          <button className="link" onClick={() => setAll(true)}>
            Show earlier changes
          </button>
        )}
        <p className="muted small">
          Version {__BUILD_COMMIT__}
          {' · '}
          <a href={`https://github.com/minhlicious/hdbplanner/commit/${__BUILD_COMMIT__}`} target="_blank" rel="noreferrer">
            source
          </a>
        </p>
      </div>
    </div>
  )
}
