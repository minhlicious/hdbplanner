import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Matches the bottom-sheet breakpoint in index.css. */
const narrow = () => window.matchMedia?.('(max-width: 900px)').matches ?? false

/**
 * A side panel on wide screens, folded to a thin strip with its arrow button
 * (remembered per device). On narrow screens (see index.css) it becomes a
 * bottom sheet: tap or swipe the handle up to open it, down to close it.
 */
export function Panel({
  className,
  title,
  openOn,
  initialOpen = false,
  onOpenChange,
  side,
  children,
}: {
  className: string
  title: string
  /** Opens the sheet whenever this value changes to something truthy, e.g. a selection id. */
  openOn?: unknown
  initialOpen?: boolean
  onOpenChange?: (open: boolean) => void
  /** Which edge the panel sits on (wide screens): sets the fold arrow's direction. */
  side: 'left' | 'right'
  children: ReactNode
}) {
  const [open, setOpenState] = useState(initialOpen)
  const setOpen = (v: boolean) => {
    setOpenState(v)
    onOpenChange?.(v)
  }
  const foldKey = `hdbp:folded:${title}`
  const [folded, setFolded] = useState(() => localStorage.getItem(foldKey) === '1')
  const fold = (v: boolean) => {
    setFolded(v)
    localStorage.setItem(foldKey, v ? '1' : '0')
  }
  // Arrow points the way the panel will move.
  const arrow = (side === 'left') === folded ? '»' : '«'
  const swipe = useRef<{ y: number; id: number } | null>(null)

  const [lastOpenOn, setLastOpenOn] = useState(openOn)
  if (openOn !== lastOpenOn) {
    setLastOpenOn(openOn)
    if (openOn) setOpenState(true)
  }

  // Only one sheet open at a time on narrow screens: close when another one opens.
  // (On wide screens panels sit side by side, so they leave each other alone.)
  useEffect(() => {
    const other = (e: Event) => (e as CustomEvent).detail !== title && narrow() && setOpenState(false)
    window.addEventListener('hdbp:sheet', other)
    return () => window.removeEventListener('hdbp:sheet', other)
  }, [title])
  useEffect(() => {
    if (open && narrow()) window.dispatchEvent(new CustomEvent('hdbp:sheet', { detail: title }))
  }, [open, title])

  return (
    <aside className={`${className} panel side-${side}${open ? ' open' : ''}${folded ? ' folded' : ''}`}>
      <div className="panel-head">
        <button className="fold" onClick={() => fold(!folded)} title={folded ? `Show ${title}` : `Hide ${title}`} aria-label={folded ? `Show ${title}` : `Hide ${title}`} aria-expanded={!folded}>
          {arrow}
        </button>
        <span className="panel-title">{title}</span>
      </div>
      <button
        className="sheet-handle"
        aria-expanded={open}
        onPointerDown={(e) => (swipe.current = { y: e.clientY, id: e.pointerId })}
        onPointerUp={(e) => {
          const s = swipe.current
          swipe.current = null
          if (!s || s.id !== e.pointerId) return
          const dy = e.clientY - s.y
          setOpen(Math.abs(dy) < 10 ? !open : dy < 0)
        }}
        onPointerCancel={() => (swipe.current = null)}
      >
        <span className="grip" />
        {title}
      </button>
      <div className="panel-body">{children}</div>
    </aside>
  )
}
