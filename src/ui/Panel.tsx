import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * A side panel on wide screens. On narrow screens (see index.css) it becomes a
 * bottom sheet: tap or swipe the handle up to open it, down to close it.
 */
export function Panel({
  className,
  title,
  openOn,
  children,
}: {
  className: string
  title: string
  /** Opens the sheet whenever this value changes to something truthy, e.g. a selection id. */
  openOn?: unknown
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const swipe = useRef<{ y: number; id: number } | null>(null)

  const [lastOpenOn, setLastOpenOn] = useState(openOn)
  if (openOn !== lastOpenOn) {
    setLastOpenOn(openOn)
    if (openOn) setOpen(true)
  }

  // Only one sheet open at a time: close when another one opens.
  useEffect(() => {
    const other = (e: Event) => (e as CustomEvent).detail !== title && setOpen(false)
    window.addEventListener('hdbp:sheet', other)
    return () => window.removeEventListener('hdbp:sheet', other)
  }, [title])
  useEffect(() => {
    if (open) window.dispatchEvent(new CustomEvent('hdbp:sheet', { detail: title }))
  }, [open, title])

  return (
    <aside className={`${className} panel${open ? ' open' : ''}`}>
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
