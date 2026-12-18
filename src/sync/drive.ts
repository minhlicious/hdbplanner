import type { Remote, RemoteFile } from './engine'

/** Google Drive's hidden per-app folder (scope drive.appdata). */
const API = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'
const MULTIPART_LIMIT = 4 * 1024 * 1024

export class AuthError extends Error {}

export function driveRemote(token: () => string): Remote {
  async function call(url: string, init: RequestInit = {}): Promise<Response> {
    const res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token()}` } })
    if (res.status === 401) throw new AuthError('Google sign-in expired')
    if (!res.ok && !(init.method === 'DELETE' && res.status === 404))
      throw new Error(`Google Drive ${res.status}: ${(await res.text()).slice(0, 200)}`)
    return res
  }

  async function upload(method: 'POST' | 'PATCH', url: string, meta: object, data: Blob) {
    const type = data.type || 'application/octet-stream'
    if (data.size <= MULTIPART_LIMIT) {
      const b = `hdbp${Math.random().toString(36).slice(2)}`
      const body = new Blob([
        `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${type}\r\n\r\n`,
        data,
        `\r\n--${b}--`,
      ])
      await call(`${url}?uploadType=multipart`, { method, body, headers: { 'Content-Type': `multipart/related; boundary=${b}` } })
    } else {
      const start = await call(`${url}?uploadType=resumable`, {
        method,
        body: JSON.stringify(meta),
        headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type },
      })
      const loc = start.headers.get('Location')
      if (!loc) throw new Error('Google Drive did not return an upload URL')
      await call(loc, { method: 'PUT', body: data, headers: { 'Content-Type': type } })
    }
  }

  return {
    async list() {
      const out: RemoteFile[] = []
      let page = ''
      do {
        const q = new URLSearchParams({
          spaces: 'appDataFolder',
          pageSize: '1000',
          fields: 'nextPageToken,files(id,name,appProperties)',
          ...(page ? { pageToken: page } : {}),
        })
        const r = await (await call(`${API}?${q}`)).json()
        for (const f of r.files ?? []) out.push({ id: f.id, name: f.name, updatedAt: Number(f.appProperties?.updatedAt) || 0 })
        page = r.nextPageToken ?? ''
      } while (page)
      return out
    },
    read: async (id) => (await call(`${API}/${id}?alt=media`)).blob(),
    create: (name, data, updatedAt) =>
      upload('POST', UPLOAD, { name, parents: ['appDataFolder'], appProperties: { updatedAt: String(updatedAt) } }, data),
    update: (id, data, updatedAt) => upload('PATCH', `${UPLOAD}/${id}`, { appProperties: { updatedAt: String(updatedAt) } }, data),
    remove: async (id) => void (await call(`${API}/${id}`, { method: 'DELETE' })),
  }
}
