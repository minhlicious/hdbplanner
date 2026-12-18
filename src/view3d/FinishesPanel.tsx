import { useState } from 'react'
import type { FloorFinish, FloorPattern } from '../model/types'
import { useStore } from '../state/store'
import { FLOOR_PRESETS, PATTERNS, roomFloor, roomWall, WALL_PRESETS, WET_ROOMS } from './finishes'

const sameFloor = (a: FloorFinish, b: FloorFinish) => a.pattern === b.pattern && a.color.toLowerCase() === b.color.toLowerCase()

/** Wall and floor colours for the whole flat or one room, plus the outdoor scene. */
export function FinishesPanel() {
  const { project, update } = useStore()
  const fin = project.finishes
  const [target, setTarget] = useState<string>('flat')
  const room = project.rooms.find((r) => r.id === target)
  const wall = room ? roomWall(room, fin) : fin.wallColor
  const floor = room ? roomFloor(room, fin) : fin.floor
  const custom = room && (room.wallColor || room.floor)

  const setWall = (c: string) =>
    update((p) => {
      const r = p.rooms.find((x) => x.id === target)
      if (r) r.wallColor = c
      else p.finishes.wallColor = c
    })
  const setFloor = (f: FloorFinish) =>
    update((p) => {
      const r = p.rooms.find((x) => x.id === target)
      if (r) r.floor = f
      else p.finishes.floor = f
    })

  return (
    <section className="finishes">
      <h3>Colours</h3>
      <label>
        Apply to
        <select value={room ? target : 'flat'} onChange={(e) => setTarget(e.target.value)}>
          <option value="flat">Whole flat (default)</option>
          {project.rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name || r.type}
              {r.wallColor || r.floor ? ' •' : ''}
            </option>
          ))}
        </select>
      </label>
      {!room && <p className="muted small">Rooms marked • have their own colours. Bathrooms, yard and balcony default to grey tile.</p>}

      <div className="field">Walls</div>
      <div className="swatches">
        {WALL_PRESETS.map((s) => (
          <button
            key={s.color}
            className={'swatch' + (wall.toLowerCase() === s.color ? ' on' : '')}
            style={{ background: s.color }}
            title={s.name}
            aria-label={s.name}
            onClick={() => setWall(s.color)}
          />
        ))}
        <input type="color" value={wall} onChange={(e) => setWall(e.target.value)} title="Custom colour" />
      </div>

      <div className="field">Floor</div>
      <div className="chips">
        {FLOOR_PRESETS.map((s) => (
          <button key={s.name} className={sameFloor(floor, s.floor) ? 'active' : ''} onClick={() => setFloor(s.floor)}>
            <span className="dot" style={{ background: s.floor.color }} />
            {s.name}
          </button>
        ))}
      </div>
      <div className="row">
        <select value={floor.pattern} onChange={(e) => setFloor({ ...floor, pattern: e.target.value as FloorPattern })}>
          {PATTERNS.map((p) => <option key={p.pattern} value={p.pattern}>{p.label}</option>)}
        </select>
        <input type="color" value={floor.color} onChange={(e) => setFloor({ ...floor, color: e.target.value })} title="Custom colour" />
      </div>
      {room && (
        <button
          disabled={!custom}
          onClick={() =>
            update((p) => {
              const r = p.rooms.find((x) => x.id === target)
              if (!r) return
              delete r.wallColor
              delete r.floor
            })
          }
        >
          Use flat default{WET_ROOMS.includes(room.type) ? ' (tile floor)' : ''}
        </button>
      )}

      <h3 style={{ marginTop: 16 }}>Outside</h3>
      <label className="check">
        <input type="checkbox" checked={fin.backdrop} onChange={(e) => update((p) => void (p.finishes.backdrop = e.target.checked))} />
        Sky and neighbouring blocks
      </label>
      <label>
        Storey (floor level)
        <input
          type="number"
          min={1}
          max={50}
          value={fin.storey}
          disabled={!fin.backdrop}
          onChange={(e) => update((p) => void (p.finishes.storey = Math.max(1, Math.min(50, Math.round(+e.target.value) || 1))))}
        />
      </label>
    </section>
  )
}
