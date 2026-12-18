import { notifyLocalChange } from './projects'

/** Preferences that follow the user across devices when cloud sync is on. */
export const SYNCED_SETTINGS = ['hdbp:snap', 'hdbp:lineWidth'] as const
export type SettingKey = (typeof SYNCED_SETTINGS)[number]

const UPDATED_KEY = 'hdbp:settings:updatedAt'

export interface SettingsSnapshot {
  values: Record<string, string | null>
  updatedAt: number
}

export const getSetting = (k: SettingKey) => localStorage.getItem(k)

export function setSetting(k: SettingKey, v: string) {
  localStorage.setItem(k, v)
  localStorage.setItem(UPDATED_KEY, String(Date.now()))
  notifyLocalChange()
}

export function readSettings(): SettingsSnapshot {
  const values: Record<string, string | null> = {}
  for (const k of SYNCED_SETTINGS) values[k] = localStorage.getItem(k)
  return { values, updatedAt: Number(localStorage.getItem(UPDATED_KEY)) || 0 }
}

/** Apply settings pulled from another device (no change notification). */
export function applySettings(s: SettingsSnapshot) {
  for (const k of SYNCED_SETTINGS) {
    const v = s.values[k]
    if (v == null) localStorage.removeItem(k)
    else localStorage.setItem(k, v)
  }
  localStorage.setItem(UPDATED_KEY, String(s.updatedAt))
}
