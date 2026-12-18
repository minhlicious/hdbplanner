/** Google Identity Services (token model) for a static site: no backend needed. */

export const CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata openid email profile'

interface TokenResponse {
  access_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}
interface TokenClient {
  requestAccessToken(o?: { prompt?: string; login_hint?: string }): void
}
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(c: {
            client_id: string
            scope: string
            callback: (r: TokenResponse) => void
            error_callback?: (e: { type: string; message?: string }) => void
          }): TokenClient
        }
      }
    }
  }
}

let loading: Promise<void> | null = null
/** Load the GIS script early: the sign-in popup must open straight from a click. */
export function loadGis(): Promise<void> {
  return (loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      loading = null
      reject(new Error('Could not load Google sign-in'))
    }
    document.head.appendChild(s)
  }))
}

export interface Token {
  token: string
  expiresAt: number
}

/** Opens Google's popup. Call from a click or key press, or browsers block it. */
export function requestToken(opts: { prompt?: '' | 'consent' | 'select_account'; hint?: string }): Promise<Token> {
  return new Promise((resolve, reject) => {
    const gis = window.google?.accounts.oauth2
    if (!gis) return reject(new Error('Google sign-in is still loading, try again'))
    const client = gis.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (r.access_token) resolve({ token: r.access_token, expiresAt: Date.now() + (r.expires_in ?? 3600) * 1000 })
        else reject(new Error(r.error_description || r.error || 'Google sign-in failed'))
      },
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Sign-in cancelled' : e.message || e.type)),
    })
    client.requestAccessToken({ prompt: opts.prompt, login_hint: opts.hint })
  })
}

export interface Profile {
  email: string
  name: string
  picture: string
}

export async function fetchProfile(token: string): Promise<Profile> {
  const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${token}` } })
  if (!r.ok) throw new Error('Could not read Google profile')
  const p = await r.json()
  return { email: p.email ?? '', name: p.name ?? p.email ?? '', picture: p.picture ?? '' }
}
