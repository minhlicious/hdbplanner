import { create } from 'zustand'
import { onLocalChange } from '../storage/projects'
import * as storage from '../storage/projects'
import { useStore } from '../state/store'
import { AuthError, driveRemote } from './drive'
import { syncOnce } from './engine'
import { CLIENT_ID, fetchProfile, loadGis, requestToken, type Profile, type Token } from './google'

/** Signed-in Google account and sync state; plans sync to the user's own Drive. */

const ACCOUNT_KEY = 'hdbp:google'
const PUSH_DELAY = 3000
const FOCUS_MIN_GAP = 30_000

type Status = 'off' | 'idle' | 'syncing' | 'error' | 'reconnect'

interface Account extends Profile, Partial<Token> {}

interface CloudState {
  available: boolean
  account: Account | null
  status: Status
  error: string | null
  lastSync: number | null
  signIn: () => Promise<void>
  reconnect: () => Promise<void>
  signOut: () => void
  syncNow: () => Promise<void>
}

const loadAccount = (): Account | null => {
  const raw = localStorage.getItem(ACCOUNT_KEY)
  return raw ? JSON.parse(raw) : null
}
const saveAccount = (a: Account | null) =>
  a ? localStorage.setItem(ACCOUNT_KEY, JSON.stringify(a)) : localStorage.removeItem(ACCOUNT_KEY)

const tokenValid = (a: Account | null): a is Account & Token => !!a?.token && (a.expiresAt ?? 0) > Date.now() + 60_000

let timer: ReturnType<typeof setTimeout> | undefined
let running: Promise<void> | null = null
let again = false

export const useCloud = create<CloudState>((set, get) => {
  const setToken = (t: Token) => {
    const account = { ...get().account!, ...t }
    saveAccount(account)
    set({ account })
  }

  async function run() {
    const { account } = get()
    if (!tokenValid(account)) return set({ status: account ? 'reconnect' : 'off' })
    set({ status: 'syncing', error: null })
    try {
      const res = await syncOnce(driveRemote(() => get().account?.token ?? ''))
      const s = useStore.getState()
      if (res.changed.includes(s.project.id) && !s.dirty) {
        const p = storage.loadProject(s.project.id)
        if (p) s.replace(p)
      }
      set({ status: 'idle', lastSync: Date.now() })
    } catch (e) {
      if (e instanceof AuthError) {
        const { token: _t, expiresAt: _e, ...rest } = get().account!
        saveAccount(rest)
        set({ account: rest, status: 'reconnect' })
      } else set({ status: 'error', error: (e as Error).message })
    }
  }

  return {
    available: !!CLIENT_ID,
    account: CLIENT_ID ? loadAccount() : null,
    status: 'off',
    error: null,
    lastSync: null,

    async signIn() {
      try {
        const t = await requestToken({ prompt: 'select_account' })
        const profile = await fetchProfile(t.token)
        const account = { ...profile, ...t }
        saveAccount(account)
        set({ account })
        await get().syncNow()
      } catch (e) {
        set({ error: (e as Error).message })
      }
    },

    async reconnect() {
      try {
        setToken(await requestToken({ prompt: '', hint: get().account?.email }))
        await get().syncNow()
      } catch (e) {
        set({ status: 'reconnect', error: (e as Error).message })
      }
    },

    signOut() {
      clearTimeout(timer)
      saveAccount(null)
      set({ account: null, status: 'off', error: null, lastSync: null })
    },

    async syncNow() {
      clearTimeout(timer)
      if (running) {
        again = true
        return running
      }
      running = (async () => {
        do {
          again = false
          await run()
        } while (again)
      })().finally(() => (running = null))
      return running
    },
  }
})

/** Start background sync. Call once at app start. */
export function startCloudSync() {
  const cloud = useCloud.getState()
  if (!cloud.available) return
  loadGis().catch(() => {})
  if (cloud.account) void cloud.syncNow()

  onLocalChange(() => {
    const { account, status, reconnect } = useCloud.getState()
    if (!account) return
    // Saving is a click / key press, so the token can be renewed with a popup
    // that closes itself (Google tokens last an hour on static sites).
    if (status === 'reconnect' || !tokenValid(account)) return void reconnect()
    clearTimeout(timer)
    timer = setTimeout(() => void useCloud.getState().syncNow(), PUSH_DELAY)
  })

  const onFocus = () => {
    const { account, lastSync, syncNow } = useCloud.getState()
    if (document.visibilityState === 'visible' && tokenValid(account) && Date.now() - (lastSync ?? 0) > FOCUS_MIN_GAP)
      void syncNow()
  }
  window.addEventListener('focus', onFocus)
  document.addEventListener('visibilitychange', onFocus)
}
