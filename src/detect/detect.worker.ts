/// <reference lib="webworker" />
import { detectWallLoops, footprintAreaPx, roomAt, wallMask } from './detect'
import { toGray, type Mask } from './mask'

export type WorkerRequest =
  | { id: number; type: 'load'; rgba: Uint8ClampedArray; w: number; h: number; minWallPx: number }
  | { id: number; type: 'detect' }
  | { id: number; type: 'room'; x: number; y: number; doorPx: number }
  | { id: number; type: 'footprint' }

let walls: Mask | null = null
let minWallPx = 4

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data
  try {
    let result: unknown
    if (msg.type === 'load') {
      minWallPx = msg.minWallPx
      walls = wallMask(toGray(msg.rgba, msg.w, msg.h), msg.w, msg.h, minWallPx)
      result = true
    } else if (!walls) {
      throw new Error('No image loaded')
    } else if (msg.type === 'detect') {
      result = detectWallLoops(walls, { minWallPx })
    } else if (msg.type === 'room') {
      result = roomAt(walls, { x: msg.x, y: msg.y }, msg.doorPx)
    } else if (msg.type === 'footprint') {
      result = footprintAreaPx(walls)
    }
    self.postMessage({ id: msg.id, result })
  } catch (err) {
    self.postMessage({ id: msg.id, error: err instanceof Error ? err.message : String(err) })
  }
}
