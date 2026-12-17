import type { Pt } from './contour'
import type { RoomResult } from './detect'
import type { WorkerRequest } from './detect.worker'

type Req = WorkerRequest extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never

/** Max image side processed; larger scans are downscaled for speed. */
const MAX_SIDE = 2400

export class Detector {
  private worker = new Worker(new URL('./detect.worker.ts', import.meta.url), { type: 'module' })
  private nextId = 1
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>()
  /** Processed-image px per original-image px. */
  scale = 1

  constructor() {
    this.worker.onmessage = (e) => {
      const { id, result, error } = e.data
      const p = this.pending.get(id)
      if (!p) return
      this.pending.delete(id)
      if (error) p.reject(new Error(error))
      else p.resolve(result)
    }
  }

  private call<T>(req: Req, transfer: Transferable[] = []): Promise<T> {
    const id = this.nextId++
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject })
      this.worker.postMessage({ ...req, id }, transfer)
    })
  }

  /** Loads an image URL; minWallPx is in original image px. */
  async load(url: string, minWallPx: number) {
    const img = await createImageBitmap(await (await fetch(url)).blob())
    this.scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height))
    const w = Math.round(img.width * this.scale), h = Math.round(img.height * this.scale)
    const canvas = new OffscreenCanvas(w, h)
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0, w, h)
    const { data } = ctx.getImageData(0, 0, w, h)
    await this.call({ type: 'load', rgba: data, w, h, minWallPx: Math.max(1, minWallPx * this.scale) }, [data.buffer])
  }

  private up = (pts: Pt[]) => pts.map((p) => ({ x: p.x / this.scale, y: p.y / this.scale }))

  async detect(): Promise<Pt[][]> {
    return (await this.call<Pt[][]>({ type: 'detect' })).map(this.up)
  }

  async room(p: Pt, doorPx: number): Promise<RoomResult> {
    const r = await this.call<RoomResult>({ type: 'room', x: p.x * this.scale, y: p.y * this.scale, doorPx: doorPx * this.scale })
    return 'polygon' in r ? { ...r, polygon: this.up(r.polygon) } : r
  }

  async footprint(): Promise<number> {
    return (await this.call<number>({ type: 'footprint' })) / this.scale ** 2
  }

  dispose() {
    this.worker.terminate()
  }
}
