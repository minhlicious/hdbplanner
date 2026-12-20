import { frame, type Opening } from '../model/openings'

const MM = 1 / 1000

/**
 * Lintel above, sill below (windows), and the door leaf or window frame + glass, in the
 * opening's local space: x along the span, z into the wall body, y up.
 * `doorsOpen`: swing leaves stand at 90° on their swing side; sliding panels stack at one end.
 */
export function OpeningMesh({ o, wallHeight, wallColor = '#d8d3cb', doorsOpen = false }: { o: Opening; wallHeight: number; wallColor?: string; doorsOpen?: boolean }) {
  const { u, width } = frame(o)
  const { n } = frame(o)
  const cx = (o.a.x + o.b.x) / 2 + (n.x * o.depth) / 2
  const cy = (o.a.y + o.b.y) / 2 + (n.y * o.depth) / 2
  // Local z axis must equal n: rotation.y = −atan2(u.y, u.x), and flip z when n is the right normal.
  const rotY = -Math.atan2(u.y, u.x)
  const zSign = n.x * -u.y + n.y * u.x > 0 ? 1 : -1
  const top = Math.min(o.head, wallHeight)
  const wall = wallColor
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, extra: object = {}, key?: string) => (
    <mesh key={key} position={[x * MM, y * MM, z * zSign * MM]} castShadow receiveShadow>
      <boxGeometry args={[w * MM, h * MM, d * MM]} />
      <meshStandardMaterial color={color} roughness={0.8} {...extra} />
    </mesh>
  )
  const parts: React.ReactNode[] = []
  if (wallHeight > o.head) parts.push(box(width + 20, wallHeight - o.head, o.depth, 0, (o.head + wallHeight) / 2, 0, wall, {}, 'lintel'))
  if (o.kind === 'window' && o.sill > 0) parts.push(box(width + 20, Math.min(o.sill, wallHeight), o.depth, 0, Math.min(o.sill, wallHeight) / 2, 0, wall, {}, 'sill'))

  if (o.kind === 'door') {
    const h = top - 5
    if (h > 0) {
      const leafColor = o.type === 'shelter' ? '#8b9096' : '#b08d68'
      const t = o.type === 'shelter' ? 60 : 40
      const sz = o.flipSwing ? 1 : -1
      // Closed leaves sit in the wall thickness, near the swing face.
      const z = sz * (o.depth / 2 - t / 2 - 5)
      /** A leaf of width `w` hinged at x = hx, opened 90° out of the swing face; handle near its free edge. */
      const openLeaf = (w: number, hx: number, key: string, handle: boolean, extra: object = {}) => {
        const inward = hx > 0 ? -1 : 1
        const x = hx + inward * (t / 2 + 5)
        parts.push(box(t, h, w, x, h / 2, sz * (o.depth / 2 + w / 2), leafColor, extra, key))
        if (handle) parts.push(box(40, 150, 20, x + inward * (t / 2 + 20), 1000, sz * (o.depth / 2 + w - 80), '#9aa0a6', { metalness: 0.8 }, key + '-handle'))
      }
      if (doorsOpen && (o.type === 'single' || o.type === 'shelter')) {
        openLeaf(width - 10, (o.flipHinge ? 1 : -1) * (width / 2), 'leaf', true, { metalness: o.type === 'shelter' ? 0.5 : 0 })
      } else if (doorsOpen && o.type === 'double') {
        openLeaf(width / 2 - 10, -width / 2, 'l1', false)
        openLeaf(width / 2 - 10, width / 2, 'l2', false)
      } else if (doorsOpen) {
        // Sliding: both panels stacked at the a end.
        parts.push(
          box(width * 0.55, h, 30, -width * 0.225, h / 2, -25, leafColor, {}, 's1'),
          box(width * 0.55, h, 30, -width * 0.225, h / 2, 25, leafColor, {}, 's2'),
        )
      } else if (o.type === 'single' || o.type === 'shelter') {
        parts.push(box(width - 10, h, t, 0, h / 2, z, leafColor, { metalness: o.type === 'shelter' ? 0.5 : 0 }, 'leaf'))
        const hx = (o.flipHinge ? -1 : 1) * (width / 2 - 80)
        parts.push(box(20, 150, 40, hx, 1000, z + (o.flipSwing ? 1 : -1) * (t / 2 + 20), '#9aa0a6', { metalness: 0.8 }, 'handle'))
      } else if (o.type === 'double') {
        parts.push(box(width / 2 - 10, h, t, -width / 4, h / 2, z, leafColor, {}, 'l1'), box(width / 2 - 10, h, t, width / 4, h / 2, z, leafColor, {}, 'l2'))
      } else {
        parts.push(
          box(width * 0.55, h, 30, -width * 0.225, h / 2, -25, leafColor, {}, 's1'),
          box(width * 0.55, h, 30, width * 0.225, h / 2, 25, leafColor, {}, 's2'),
        )
      }
    }
  } else {
    const bottom = Math.min(o.sill, wallHeight)
    const h = top - bottom
    if (h > 0) {
      const frameC = '#f1f1f1'
      const f = 50
      parts.push(
        box(width, f, 60, 0, bottom + f / 2, 0, frameC, {}, 'fb'),
        box(width, f, 60, 0, top - f / 2, 0, frameC, {}, 'ft'),
        box(f, h, 60, -width / 2 + f / 2, bottom + h / 2, 0, frameC, {}, 'fl'),
        box(f, h, 60, width / 2 - f / 2, bottom + h / 2, 0, frameC, {}, 'fr'),
      )
      if (o.type === 'sliding') {
        parts.push(box(f, h, 60, 0, bottom + h / 2, 0, frameC, {}, 'fm'))
      } else {
        parts.push(box(30, h, 60, 0, bottom + h / 2, 0, frameC, {}, 'fm'))
      }
      parts.push(box(width - 2 * f, h - 2 * f, 8, 0, bottom + h / 2, 0, '#9fd3ec', { transparent: true, opacity: 0.3, roughness: 0.05 }, 'glass'))
    }
    if (o.type === 'bay' && wallHeight >= o.sill) {
      // Ledge projecting outward beyond the wall's far face.
      parts.push(box(width, 100, 500, 0, o.sill - 50, o.depth / 2 + 250, '#e2ddd5', {}, 'ledge'))
    }
  }
  return (
    <group position={[cx * MM, 0, cy * MM]} rotation={[0, rotY, 0]}>
      {parts}
    </group>
  )
}
