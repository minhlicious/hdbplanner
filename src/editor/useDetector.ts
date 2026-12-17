import { useEffect, useState } from 'react'
import { Detector } from '../detect/client'

type State = { detector: Detector | null; status: 'idle' | 'loading' | 'ready' | 'error' }

/** Runs a detection worker loaded with the current floor plan image. */
export function useDetector(url: string | undefined, minWallPx: number): State {
  const [state, setState] = useState<State>({ detector: null, status: 'idle' })
  useEffect(() => {
    if (!url) return
    const d = new Detector()
    let cancelled = false
    d.load(url, minWallPx).then(
      () => !cancelled && setState({ detector: d, status: 'ready' }),
      () => !cancelled && setState({ detector: null, status: 'error' }),
    )
    return () => {
      cancelled = true
      d.dispose()
      setState({ detector: null, status: 'loading' })
    }
  }, [url, minWallPx])
  return url ? (state.status === 'idle' ? { detector: null, status: 'loading' } : state) : { detector: null, status: 'idle' }
}
