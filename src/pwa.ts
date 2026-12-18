import { useEffect, useState } from 'react'
import { useStore } from './state/store'

const CHECK_EVERY_MS = 30 * 60 * 1000

/** Is a newer build deployed than the one running? */
async function newerBuild(): Promise<boolean> {
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return false
    const { id } = (await res.json()) as { id: string }
    return id !== __BUILD_ID__
  } catch {
    return false // offline
  }
}

/**
 * Registers the offline service worker and keeps the app up to date: checks for
 * a new deploy on launch, when the app comes back to the foreground, and every
 * 30 minutes. Reloads straight away when there are no unsaved changes; otherwise
 * returns true so the app can offer a reload after saving.
 */
export function useAutoUpdate(): boolean {
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (!import.meta.env.PROD) return
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})

    let busy = false
    const check = async () => {
      if (busy || document.visibilityState !== 'visible') return
      busy = true
      if (await newerBuild()) {
        navigator.serviceWorker?.getRegistration().then((r) => r?.update())
        if (useStore.getState().dirty) setPending(true)
        else location.reload()
      }
      busy = false
    }
    check()
    const timer = setInterval(check, CHECK_EVERY_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  // Once the user saves, finish the update.
  const dirty = useStore((s) => s.dirty)
  useEffect(() => {
    if (pending && !dirty) location.reload()
  }, [pending, dirty])

  return pending
}
