import { useEffect, useRef } from 'react'
import { useCloud } from '../sync/cloud'

const LABEL = { off: '', idle: 'Synced', syncing: 'Syncing…', error: 'Sync error', reconnect: 'Reconnect' }

/** Google sign-in for syncing plans across devices. Hidden when no OAuth client is configured. */
export function AccountButton() {
  const { available, account, status, error, lastSync, signIn, reconnect, signOut, syncNow } = useCloud()
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    // Close the menu on any click outside it.
    const close = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) ref.current.open = false
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])
  if (!available) return null
  if (!account)
    return (
      <button className="account-signin" onClick={signIn} title={error ?? 'Sync your plans across devices via your Google Drive'}>
        Sign in with Google
      </button>
    )
  return (
    <details className="account" ref={ref}>
      <summary title={error ?? account.email}>
        {account.picture ? <img src={account.picture} alt="" referrerPolicy="no-referrer" /> : null}
        <span className={`sync-${status}`}>{LABEL[status] || 'Signed in'}</span>
      </summary>
      <div className="account-menu">
        <div>
          <strong>{account.name}</strong>
          <div className="muted">{account.email}</div>
        </div>
        <div className="muted">
          {error ? error : lastSync ? `Last synced ${new Date(lastSync).toLocaleTimeString()}` : 'Plans sync to a private app folder in your Google Drive.'}
        </div>
        {status === 'reconnect' ? (
          <button className="primary" onClick={reconnect}>Reconnect to Google</button>
        ) : (
          <button onClick={syncNow} disabled={status === 'syncing'}>Sync now</button>
        )}
        <button onClick={signOut}>Sign out</button>
      </div>
    </details>
  )
}
