import { frame, openingRect, type Opening } from '../model/openings'
import type { Vec2 } from '../model/types'

const pts = (p: Vec2[]) => p.map((q) => `${q.x},${q.y}`).join(' ')

/** Quarter arc around `c` from direction d0 to d1 (unit vectors), radius r, as a polyline. */
function arc(c: Vec2, d0: Vec2, d1: Vec2, r: number): Vec2[] {
  const a0 = Math.atan2(d0.y, d0.x)
  let a1 = Math.atan2(d1.y, d1.x)
  while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI
  while (a1 - a0 < -Math.PI) a1 += 2 * Math.PI
  return Array.from({ length: 17 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / 16
    return { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r }
  })
}

/** Plan symbol for a door or window. `px` is one screen pixel in mm. */
export function OpeningSymbol({ o, px, selected }: { o: Opening; px: number; selected: boolean }) {
  const { u, n, width } = frame(o)
  const at = (s: number, t: number): Vec2 => ({ x: o.a.x + u.x * s + n.x * t, y: o.a.y + u.y * s + n.y * t })
  const stroke = selected ? '#f97316' : '#111827'
  const sw = (selected ? 2.5 : 1.6) * px
  const rect = openingRect(o)
  const parts: React.ReactNode[] = [
    <polygon key="bg" points={pts(rect)} fill="#fff" stroke={stroke} strokeWidth={sw * 0.7} />,
  ]

  if (o.kind === 'door') {
    // Swing toward −n from the near face, or toward +n from the far face when flipped.
    const t0 = o.flipSwing ? o.depth : 0
    const out = o.flipSwing ? n : { x: -n.x, y: -n.y }
    const leaf = (s: number, len: number, dir: 1 | -1, key: string, thick = false) => {
      const hinge = at(s, t0)
      const along = { x: u.x * dir, y: u.y * dir }
      const tip = { x: hinge.x + out.x * len, y: hinge.y + out.y * len }
      return (
        <g key={key}>
          <line x1={hinge.x} y1={hinge.y} x2={tip.x} y2={tip.y} stroke={stroke} strokeWidth={thick ? 60 : sw * 1.6} strokeOpacity={thick ? 0.85 : 1} />
          <polyline points={pts(arc(hinge, along, out, len))} fill="none" stroke={stroke} strokeWidth={sw * 0.8} strokeDasharray={`${4 * px} ${3 * px}`} />
        </g>
      )
    }
    if (o.type === 'single' || o.type === 'shelter') {
      const hingeAtB = o.flipHinge
      parts.push(leaf(hingeAtB ? width : 0, width, hingeAtB ? -1 : 1, 'l', o.type === 'shelter'))
      if (o.type === 'shelter') {
        const c = at(width / 2, o.depth / 2)
        parts.push(
          <text key="hs" x={c.x} y={c.y} fontSize={10 * px} textAnchor="middle" dominantBaseline="middle" className="label">HS</text>,
        )
      }
    } else if (o.type === 'double') {
      parts.push(leaf(0, width / 2, 1, 'l1'), leaf(width, width / 2, -1, 'l2'))
    } else {
      // sliding: two overlapping panels inside the wall thickness
      const p = 30
      const t1 = o.depth / 2 - p, t2 = o.depth / 2 + p
      parts.push(
        <polygon key="s1" points={pts([at(0, t1 - p / 2), at(width * 0.55, t1 - p / 2), at(width * 0.55, t1 + p / 2), at(0, t1 + p / 2)])} fill="#e5e7eb" stroke={stroke} strokeWidth={sw * 0.8} />,
        <polygon key="s2" points={pts([at(width * 0.45, t2 - p / 2), at(width, t2 - p / 2), at(width, t2 + p / 2), at(width * 0.45, t2 + p / 2)])} fill="#e5e7eb" stroke={stroke} strokeWidth={sw * 0.8} />,
      )
    }
  } else {
    const glass = (t: number, s0 = 0, s1 = width, key = `g${t}`) => {
      const p = at(s0, t), q = at(s1, t)
      return <line key={key} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#0ea5e9" strokeWidth={sw} />
    }
    if (o.type === 'sliding') {
      parts.push(glass(o.depth * 0.4, 0, width * 0.55, 'a'), glass(o.depth * 0.6, width * 0.45, width, 'b'))
    } else {
      parts.push(glass(o.depth / 3), glass((2 * o.depth) / 3))
    }
    if (o.type === 'bay') {
      const ledge = 500
      parts.push(
        <polygon
          key="ledge"
          points={pts([at(0, o.depth), at(width, o.depth), at(width, o.depth + ledge), at(0, o.depth + ledge)])}
          fill="none"
          stroke={stroke}
          strokeWidth={sw * 0.8}
          strokeDasharray={`${5 * px} ${3 * px}`}
        />,
      )
    }
  }
  return <g style={{ pointerEvents: 'none' }}>{parts}</g>
}
