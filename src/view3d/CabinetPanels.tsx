import { useState, type ReactNode } from 'react'
import {
  applianceFits,
  CATEGORIES,
  columns,
  defaultWidth,
  FITTINGS,
  FRONT_FINISHES,
  FRONT_LABELS,
  frontPanels,
  guidance,
  interiorOf,
  isCorner,
  LEG_HEIGHT,
  maxPin,
  newFitting,
  PANEL,
  partsList,
  partsText,
  PIN_STEP,
  snapPin,
  WORKTOP_FINISHES,
  WORKTOP_THICKNESS,
  type ApplianceKind,
  type Cabinet,
  type CabinetCategory,
  type CabinetGroup,
  type FittingType,
  type FrontStyle,
  type HandleStyle,
  type Preset,
} from '../model/catalog'
import type { PlacedItem } from '../model/types'
import { Kbd } from '../ui/Kbd'

const GROUPS: CabinetGroup[] = ['Kitchen', 'Living room', 'Wardrobe']
const PRESETS: Partial<Record<CabinetCategory, { preset: Preset; label: string }[]>> = {
  gap: [
    { preset: 'washer', label: 'Washer' },
    { preset: 'fridge', label: 'Fridge' },
    { preset: 'dishwasher', label: 'Dishwasher' },
  ],
  besta: [{ preset: 'tvbench', label: 'TV bench 180 cm' }],
}

/** Left panel: add cabinets by system, plus the parts list. */
export function CabinetCatalog({ onAdd, onParts }: { onAdd: (cat: CabinetCategory, width?: number, preset?: Preset) => void; onParts: () => void }) {
  const [width, setWidth] = useState<Partial<Record<CabinetCategory, number>>>({})
  const cats = Object.keys(CATEGORIES) as CabinetCategory[]
  return (
    <>
      <p className="muted small">Sized to IKEA SG METOD, BESTÅ and PAX frames so their organisers fit.</p>
      {GROUPS.map((g) => (
        <div key={g}>
          <h3>{g}</h3>
          {cats.filter((c) => CATEGORIES[c].group === g).map((cat) => {
            const d = CATEGORIES[cat]
            const presets = PRESETS[cat]
            const w = width[cat] ?? defaultWidth(cat)
            return (
              <div key={cat} className="cat">
                <div className="cat-title">
                  {d.label} {d.system !== '—' && <span className="muted">({d.system})</span>}
                </div>
                {cat === 'gap' ? (
                  <div className="chips">
                    {presets!.map((p) => <button key={p.preset} onClick={() => onAdd(cat, undefined, p.preset)}>{p.label}</button>)}
                  </div>
                ) : (
                  <>
                    <div className="row">
                      {d.widths.length > 1 && !d.free ? (
                        <select value={w} onChange={(e) => setWidth({ ...width, [cat]: +e.target.value })}>
                          {d.widths.map((x) => <option key={x} value={x}>{x / 10} cm wide</option>)}
                        </select>
                      ) : (
                        <span className="muted small grow">{d.free ? 'Any size' : `${d.widths[0] / 10} × ${d.depths[0] / 10} cm`}</span>
                      )}
                      <button className="primary" onClick={() => onAdd(cat, d.free ? undefined : w)}>Add</button>
                    </div>
                    {presets && (
                      <div className="chips" style={{ marginTop: 6 }}>
                        {presets.map((p) => <button key={p.preset} onClick={() => onAdd(cat, undefined, p.preset)}>{p.label}</button>)}
                      </div>
                    )}
                  </>
                )}
              </div>
            )
          })}
        </div>
      ))}
      <div className="cat">
        <button onClick={onParts}>Parts list…</button>
      </div>
      <p className="muted small">
        Drag to move; it snaps to walls and neighbours (hold Shift to place freely). Worktops join across touching base cabinets. F hides
        fronts to show the inside. R rotate · Arrows nudge · D duplicate · Del delete · W walls.
      </p>
    </>
  )
}

function Swatches({ list, value, onChange }: { list: { name: string; color: string }[]; value: string; onChange: (c: string) => void }) {
  return (
    <div className="swatches">
      {list.map((s) => (
        <button
          key={s.color}
          className={'swatch' + (value.toLowerCase() === s.color ? ' on' : '')}
          style={{ background: s.color }}
          title={s.name}
          aria-label={s.name}
          onClick={() => onChange(s.color)}
        />
      ))}
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} title="Custom colour" />
    </div>
  )
}

/** A size picker: IKEA sizes as a list, or a free number for spaces and panels. */
function SizeField({ label, value, options, free, onChange }: { label: string; value: number; options: number[]; free?: boolean; onChange: (v: number) => void }) {
  if (free)
    return (
      <label>
        {label}
        <input type="number" step={10} min={10} value={value} onChange={(e) => onChange(Math.max(10, +e.target.value))} />
      </label>
    )
  const opts = options.includes(value) ? options : [...options, value].sort((a, b) => a - b)
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(+e.target.value)} disabled={opts.length < 2}>
        {opts.map((v) => <option key={v} value={v}>{v / 10} cm</option>)}
      </select>
    </label>
  )
}

const APPLIANCES: { kind: ApplianceKind; label: string }[] = [
  { kind: 'washer', label: 'Washer / washer dryer' },
  { kind: 'dishwasher', label: 'Dishwasher' },
  { kind: 'fridge', label: 'Fridge' },
  { kind: 'other', label: 'Other' },
]

/** Right panel for the selected cabinet. */
export function CabinetInspector({ c, edit, actions }: { c: Cabinet; edit: (fn: (c: Cabinet) => void) => void; actions: ReactNode }) {
  const def = CATEGORIES[c.props.category]
  const cat = c.props.category
  const interior = def.hasInterior ? interiorOf(c) : null
  const bays = columns(c).length
  const singleDoor = frontPanels(c).some((f) => f.hinge && frontPanels(c).filter((g) => g.y === f.y && g.hinge).length === 1)
  const tips = guidance(c)
  // Under a worktop the appliance can come forward to line up with the doors, so the space reaches the fronts.
  const space = { ...c.size, d: c.size.d + (c.props.worktop ? PANEL : 0) }
  const fits = cat === 'gap' ? applianceFits(space, c.props.appliance ?? 'other') : []
  const fittings = c.props.fittings ?? []

  return (
    <section>
      <h3>{def.label}{def.system !== '—' ? ` · ${def.system}` : ''}</h3>
      {interior && (
        <div className="interior">
          <strong>Interior for organisers{bays > 1 ? `, each of ${bays} sections` : ''}</strong>
          <div>{interior.w} W × {interior.d} D × ~{interior.h} H mm</div>
          {!interior.exactWD && <div className="muted small">Estimated from 18 mm panels.</div>}
        </div>
      )}

      {cat === 'gap' && (
        <label>
          Space for
          <select
            value={c.props.appliance ?? 'other'}
            onChange={(e) =>
              edit((x) => {
                const k = e.target.value as ApplianceKind
                x.props.appliance = k
                if (k === 'fridge') {
                  Object.assign(x.size, { w: Math.max(x.size.w, 700), d: 700, h: 2000 })
                  x.props.worktop = false
                } else if (k !== 'other') {
                  Object.assign(x.size, { d: 600, h: 880 })
                  x.props.worktop = true
                }
              })
            }
          >
            {APPLIANCES.map((a) => <option key={a.kind} value={a.kind}>{a.label}</option>)}
          </select>
        </label>
      )}

      <div className="row dims">
        <SizeField label="Width" value={c.size.w} options={def.widths} free={def.free} onChange={(v) => edit((x) => void (x.size.w = v, isCorner(x) && (x.size.d = v)))} />
        <SizeField label="Depth" value={c.size.d} options={def.depths} free={def.free} onChange={(v) => edit((x) => void (x.size.d = v))} />
        <SizeField
          label="Height"
          value={c.size.h}
          options={def.heights}
          free={def.free}
          onChange={(v) =>
            edit((x) => {
              x.size.h = v
              // Keep organisers inside a shorter cabinet.
              for (const f of x.props.fittings ?? []) f.y = Math.min(f.y, maxPin(v, f.type))
            })
          }
        />
      </div>

      <label>
        Bottom above floor (mm)
        <input type="number" step={10} value={c.elevation} onChange={(e) => edit((x) => void (x.elevation = +e.target.value))} />
      </label>
      {cat === 'besta' && (
        <div className="chips">
          <button className={c.elevation === 100 ? 'active' : ''} onClick={() => edit((x) => void (x.elevation = 100))}>On legs (10 cm)</button>
          <button className={c.elevation === 0 ? 'active' : ''} onClick={() => edit((x) => void (x.elevation = 0))}>On the floor</button>
          <button className={c.elevation > 200 ? 'active' : ''} onClick={() => edit((x) => void (x.elevation = x.elevation > 200 ? x.elevation : 300))}>Wall-hung</button>
        </div>
      )}

      {def.fronts.length > 1 && (
        <label>
          Front
          <select value={c.props.front} onChange={(e) => edit((x) => void (x.props.front = e.target.value as FrontStyle))}>
            {def.fronts.filter((f) => f !== 'oven' || c.size.w === 600).map((f) => <option key={f} value={f}>{FRONT_LABELS[f]}</option>)}
          </select>
        </label>
      )}
      {def.hasInterior && (
        <div className="row">
          {isCorner(c) ? (
            <label className="grow">
              Second arm
              <select value={c.props.hinge} onChange={(e) => edit((x) => void (x.props.hinge = e.target.value as 'left' | 'right'))}>
                <option value="left">Left</option>
                <option value="right">Right</option>
              </select>
            </label>
          ) : singleDoor ? (
            <label className="grow">
              Hinges
              <select value={c.props.hinge} onChange={(e) => edit((x) => void (x.props.hinge = e.target.value as 'left' | 'right'))}>
                <option value="left">Left</option>
                <option value="right">Right</option>
              </select>
            </label>
          ) : null}
          {c.props.front !== 'open' && (
            <label className="grow">
              Handles
              <select value={c.props.handle} onChange={(e) => edit((x) => void (x.props.handle = e.target.value as HandleStyle))}>
                <option value="bar">Bar</option>
                <option value="knob">Knob</option>
                <option value="none">None (push to open)</option>
              </select>
            </label>
          )}
        </div>
      )}

      {cat !== 'gap' && (
        <>
          <div className="field">{cat === 'panel' ? 'Colour' : 'Fronts'}</div>
          <Swatches list={FRONT_FINISHES} value={c.props.frontColor} onChange={(v) => edit((x) => void (x.props.frontColor = v))} />
          {cat !== 'panel' && (
            <>
              <div className="field">Frame</div>
              <Swatches list={FRONT_FINISHES} value={c.props.color} onChange={(v) => edit((x) => void (x.props.color = v))} />
            </>
          )}
        </>
      )}

      {def.worktop && (
        <>
          <label className="check">
            <input type="checkbox" checked={c.props.worktop} onChange={(e) => edit((x) => void (x.props.worktop = e.target.checked))} />
            Worktop ({WORKTOP_THICKNESS} mm)
          </label>
          {c.props.worktop && (
            <>
              <Swatches list={WORKTOP_FINISHES} value={c.props.worktopColor} onChange={(v) => edit((x) => void (x.props.worktopColor = v))} />
              <label>
                Overhang at the front
                <select value={c.props.overhang} onChange={(e) => edit((x) => void (x.props.overhang = +e.target.value))}>
                  {[0, 20, 40, 60].map((v) => <option key={v} value={v}>{v} mm</option>)}
                </select>
              </label>
              <p className="muted small">Touching cabinets share one worktop. Colour and overhang come from the left-most one you added.</p>
            </>
          )}
        </>
      )}

      {def.hasInterior && !isCorner(c) && (
        <div className="model-box">
          <strong>Inside</strong>
          {fittings.length === 0 && <p className="muted small">Empty. Add organisers below.</p>}
          {[...fittings].sort((a, b) => b.y - a.y).map((f) => (
            <div key={f.id} className="row fitting">
              <span className="grow">{FITTINGS[f.type].label}</span>
              <input
                type="number"
                step={PIN_STEP}
                min={0}
                max={maxPin(c.size.h, f.type)}
                value={f.y}
                title="Height above the inside floor (mm), in 32 mm steps"
                onChange={(e) =>
                  edit((x) => {
                    const g = x.props.fittings.find((k) => k.id === f.id)
                    if (g) g.y = Math.min(snapPin(+e.target.value), maxPin(x.size.h, f.type))
                  })
                }
              />
              <button title="Remove" onClick={() => edit((x) => void (x.props.fittings = x.props.fittings.filter((k) => k.id !== f.id)))}>×</button>
            </div>
          ))}
          <div className="chips">
            {(Object.keys(FITTINGS) as FittingType[])
              .filter((t) => t !== 'rail' || cat === 'wardrobe' || cat === 'high')
              .map((t) => (
                <button key={t} onClick={() => edit((x) => void (x.props.fittings = [...(x.props.fittings ?? []), newFitting(x, t)]))}>
                  + {FITTINGS[t].label}
                </button>
              ))}
          </div>
          <p className="muted small">Heights are in 32 mm steps, like IKEA shelf holes. Press F to hide fronts and see inside.</p>
        </div>
      )}

      {(tips.length > 0 || fits.length > 0) && (
        <div className="interior">
          <strong>Guidance</strong>
          {fits.length > 0 && (
            <>
              <div className="small">Clear space: {space.w} W × {space.d} D × {space.h} H mm{c.props.worktop ? ' (depth to the door fronts)' : ''}</div>
              <ul className="fits">
                {fits.map((f) => (
                  <li key={f.ref.name} className={f.ok ? 'ok' : 'bad'}>
                    {f.ok ? '✓' : '✗'} {f.ref.name}: {f.ref.w} × {f.ref.d} × {f.ref.h}
                    {f.reason && <span className="muted"> ({f.reason})</span>}
                    {f.ref.note && f.ok && <span className="muted"> {f.ref.note}</span>}
                  </li>
                ))}
              </ul>
              {fits.length > 0 && <div className="muted small">Add the appliance itself from the Furniture tab. It slides under the worktop.</div>}
            </>
          )}
          <ul className="tips">{tips.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      )}

      <p className="muted small">
        Frame {c.size.w} × {c.size.d} × {c.size.h} mm{def.plinth ? ` · on ${LEG_HEIGHT} mm legs` : ''}
      </p>
      {actions}
    </section>
  )
}

/** Shopping list of every frame, front, fitting and worktop. */
export function PartsListDialog({ items, onClose }: { items: PlacedItem[]; onClose: () => void }) {
  const rows = partsList(items)
  const [copied, setCopied] = useState(false)
  const sections = [...new Set(rows.map((r) => r.section))]
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-label="Parts list" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>Parts list</h2>
          <div className="row">
            <button
              className="primary"
              disabled={!rows.length}
              onClick={() => navigator.clipboard.writeText(partsText(rows)).then(() => setCopied(true))}
            >
              {copied ? 'Copied' : 'Copy as text'}
            </button>
            <button onClick={onClose}>Close <Kbd k="Esc" /></button>
          </div>
        </header>
        {!rows.length ? (
          <p className="muted">No cabinets yet.</p>
        ) : (
          <table className="parts">
            <tbody>
              {sections.map((s) => (
                <PartsSection key={s} title={s} rows={rows.filter((r) => r.section === s)} />
              ))}
            </tbody>
          </table>
        )}
        <p className="muted small">Use it to fill in the IKEA SG planner. Prices change, so this list doesn't show them.</p>
      </div>
    </div>
  )
}

function PartsSection({ title, rows }: { title: string; rows: { name: string; qty: number }[] }) {
  return (
    <>
      <tr className="parts-head"><td colSpan={2}>{title}</td></tr>
      {rows.map((r) => (
        <tr key={r.name}>
          <td className="qty">{r.qty} ×</td>
          <td>{r.name}</td>
        </tr>
      ))}
    </>
  )
}
