import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Matches the bottom-sheet breakpoint in index.css. */
const narrow = () => window.matchMedia?.('(max-width: 900px)').matches ?? false

/**
 * A side panel on wide screens. On narrow screens (see index.css) it becomes a
 * bottom sheet: tap or swipe the handle up to open it, down to close it.
 */
export function Panel({
  className,
  title,
  openOn,
  initialOpen = false,
  onOpenChange,
  children,
}: {
  className: string
  title: string
  /** Opens the sheet whenever this value changes to something truthy, e.g. a selection id. */
  openOn?: unknown
  initialOpen?: boolean
  onOpenChange?: (open: boolean) => void
  children: ReactNode
}) {
  const [open, setOpenState] = useState(initialOpen)
  const setOpen = (v: boolean) => {
    setOpenState(v)
    onOpenChange?.(v)
  }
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
