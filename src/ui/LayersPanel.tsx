import { useEffect, useRef, useState } from 'react'
import { useStore } from '../state/store'
import { useUi, type View } from '../state/ui'
import { LAYER_VIEW, layerGroups, removeLayer, renameLayer, setLayerFlag, type Layer, type LayerKind, type LayerRef } from '../model/layers'
import { Panel } from './Panel'

const OPEN_KEY = 'hdbp:layersOpen'
const narrow = () => window.matchMedia?.('(max-width: 900px)').matches ?? false

/**
 * Photoshop-style list of everything in the flat, grouped by kind.
 * Tap a row to select it (switching between 2D and 3D if needed), the eye to hide it,
 * the lock to stop it being clicked or moved on the canvas.
 */
export function LayersPanel({ view, selected, onSelect }: { view: View; selected: string | null; onSelect: (ref: LayerRef | null) => void }) {
  const { project, update } = useStore()
  const groups = layerGroups(project)
  const [collapsed, setCollapsed] = useState<Set<LayerKind>>(() => new Set())
  const [editing, setEditing] = useState<string | null>(null)
  const list = useRef<HTMLDivElement>(null)

  // Keep the selected row in sight when the selection comes from the canvas.
  useEffect(() => {
    if (!selected) return
    list.current?.querySelector(`[data-id="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  const pick = (l: Layer) => {
    if (LAYER_VIEW[l.kind] === view) return onSelect(l)
    // Belongs to the other view: switch over and select it there.
    useUi.getState().focusOn({ kind: l.kind, id: l.id })
    useUi.getState().setView(LAYER_VIEW[l.kind])
  }
  const toggle = (l: LayerRef, flag: 'hidden' | 'locked', on: boolean) => {
    update((p) => setLayerFlag(p, l, flag, on))
    if (flag === 'hidden' && on && l.id === selected) onSelect(null)
  }
  const toggleGroup = (kind: LayerKind, layers: Layer[]) => {
    const hide = layers.some((l) => !l.hidden)
    update((p) => layers.forEach((l) => setLayerFlag(p, l, 'hidden', hide)))
    if (hide && layers.some((l) => l.id === selected)) onSelect(null)
    if (!hide) setCollapsed((c) => (c.delete(kind), new Set(c)))
  }
  const remove = (l: Layer) => {
    update((p) => void removeLayer(p, l))
    if (l.id === selected) onSelect(null)
  }

  return (
    <Panel
      className="layers"
      title="Layers"
      initialOpen={!narrow() && localStorage.getItem(OPEN_KEY) !== '0'}
      onOpenChange={(o) => !narrow() && localStorage.setItem(OPEN_KEY, o ? '1' : '0')}
    >
      <div className="layer-list" ref={list}>
        {groups.map((g) => {
          if (!g.layers.length) return null
          const shut = collapsed.has(g.kind)
          const allHidden = g.layers.every((l) => l.hidden)
          return (
            <div key={g.kind} className="layer-group">
              <div className="layer-row group">
                <button className="icon" onClick={() => toggleGroup(g.kind, g.layers)} title={allHidden ? 'Show all' : 'Hide all'} aria-label={`${allHidden ? 'Show' : 'Hide'} all ${g.title}`}>
                  <Eye off={allHidden} />
                </button>
                <button
                  className="layer-name"
                  onClick={() => setCollapsed((c) => (c.has(g.kind) ? c.delete(g.kind) : c.add(g.kind), new Set(c)))}
                  aria-expanded={!shut}
                >
                  <span className="caret">{shut ? '▸' : '▾'}</span> {g.title} <span className="muted">{g.layers.length}</span>
                </button>
              </div>
              {!shut &&
                g.layers.map((l) => (
                  <div key={l.id} data-id={l.id} className={`layer-row${l.id === selected ? ' selected' : ''}${l.hidden ? ' is-hidden' : ''}`}>
                    <button className="icon" onClick={() => toggle(l, 'hidden', !l.hidden)} title={l.hidden ? 'Show' : 'Hide'} aria-label={l.hidden ? `Show ${l.label}` : `Hide ${l.label}`}>
                      <Eye off={l.hidden} />
                    </button>
                    <button
                      className={`icon${l.locked ? ' on' : ' dim'}`}
                      onClick={() => toggle(l, 'locked', !l.locked)}
                      title={l.locked ? 'Unlock' : 'Lock: stop clicks and moves on the canvas'}
                      aria-label={l.locked ? `Unlock ${l.label}` : `Lock ${l.label}`}
                    >
                      <Lock open={!l.locked} />
                    </button>
                    {editing === l.id ? (
                      <input
                        className="layer-name"
                        autoFocus
                        defaultValue={l.label}
                        aria-label="Name"
                        onFocus={(e) => e.target.select()}
                        onBlur={(e) => {
                          const v = e.target.value
                          if (v !== l.label) update((p) => renameLayer(p, l, v))
                          setEditing(null)
                        }}
                        onKeyDown={(e) => {
                          e.stopPropagation()
                          if (e.key === 'Enter') e.currentTarget.blur()
                          if (e.key === 'Escape') setEditing(null)
                        }}
                      />
                    ) : (
                      <button
                        className="layer-name"
                        // A second tap on the selected row renames it (double-click works too).
                        onClick={() => (l.id === selected ? setEditing(l.id) : pick(l))}
                        onDoubleClick={() => setEditing(l.id)}
                        title={l.id === selected ? 'Tap to rename' : LAYER_VIEW[l.kind] === view ? 'Select' : `Select in ${LAYER_VIEW[l.kind].toUpperCase()}`}
                      >
                        {l.label}
                      </button>
                    )}
                    <button
                      className="icon dim"
                      onClick={() => remove(l)}
                      disabled={l.locked}
                      title={l.locked ? 'Unlock to delete' : 'Delete'}
                      aria-label={`Delete ${l.label}`}
                    >
                      <Trash />
                    </button>
                  </div>
                ))}
            </div>
          )
        })}
        {groups.every((g) => !g.layers.length) && <p className="muted small">Nothing placed yet. Lines, rooms, doors, cabinets and furniture show up here.</p>}
      </div>
      <p className="muted small layer-tip">Tap a selected name to rename it. Locked items can still be picked here.</p>
    </Panel>
  )
}

const svg = { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

function Eye({ off }: { off: boolean }) {
  return (
    <svg {...svg}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M3 3l18 18" />}
    </svg>
  )
}

function Lock({ open }: { open: boolean }) {
  return (
    <svg {...svg}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d={open ? 'M8 11V7a4 4 0 0 1 7.5-2' : 'M8 11V7a4 4 0 0 1 8 0v4'} />
    </svg>
  )
}

function Trash() {
  return (
    <svg {...svg}>
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  )
}
