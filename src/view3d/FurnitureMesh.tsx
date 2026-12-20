import { useGLTF } from '@react-three/drei'
import { Suspense, useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { L_ARM, type Furniture } from '../model/furniture'
import { getImage } from '../storage/projects'

const MM = 1 / 1000

/** A box in mm, positioned by its centre (local item space, y up from the item's bottom). */
function B({ w, h, d, x = 0, y, z = 0, color, rough = 0.7, metal = 0, opacity }: {
  w: number; h: number; d: number; x?: number; y: number; z?: number; color: string; rough?: number; metal?: number; opacity?: number
}) {
  return (
    <mesh position={[x * MM, y * MM, z * MM]} castShadow receiveShadow>
      <boxGeometry args={[w * MM, h * MM, d * MM]} />
      <meshStandardMaterial color={color} roughness={rough} metalness={metal} transparent={opacity !== undefined} opacity={opacity ?? 1} />
    </mesh>
  )
}

function Cyl({ r, h, x = 0, y, z = 0, color, axis = 'y' }: { r: number; h: number; x?: number; y: number; z?: number; color: string; axis?: 'y' | 'z' }) {
  return (
    <mesh position={[x * MM, y * MM, z * MM]} rotation={axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0]} castShadow>
      <cylinderGeometry args={[r * MM, r * MM, h * MM, 32]} />
      <meshStandardMaterial color={color} roughness={0.4} />
    </mesh>
  )
}

/** Simple recognisable stand-ins for each furniture type. Front faces +z. */
export function ProceduralShape({ f }: { f: Furniture }) {
  const { w, d, h } = f.size
  const c = f.props.color
  const legs = (top: number, inset = 40, leg = 40, color = c) =>
    [-1, 1].flatMap((sx) => [-1, 1].map((sz) => (
      <B key={`${sx}${sz}`} w={leg} d={leg} h={top} x={sx * (w / 2 - inset)} z={sz * (d / 2 - inset)} y={top / 2} color={color} />
    )))
  switch (f.props.shape) {
    case 'bed':
      return (
        <>
          <B w={w} d={d} h={300} y={150} color={c} />
          <B w={w - 40} d={d - 80} h={220} y={410} z={20} color="#f7f5f0" rough={0.9} />
          <B w={w} d={80} h={h} y={h / 2} z={-d / 2 + 40} color={c} />
          <B w={w * 0.35} d={150} h={120} x={-w * 0.22} y={580} z={-d / 2 + 220} color="#ffffff" rough={1} />
          <B w={w * 0.35} d={150} h={120} x={w * 0.22} y={580} z={-d / 2 + 220} color="#ffffff" rough={1} />
        </>
      )
    case 'sofa':
      return (
        <>
          <B w={w} d={d} h={420} y={210} color={c} />
          <B w={w} d={200} h={h} y={h / 2} z={-d / 2 + 100} color={c} />
          <B w={180} d={d} h={620} x={-w / 2 + 90} y={310} color={c} />
          <B w={180} d={d} h={620} x={w / 2 - 90} y={310} color={c} />
          <B w={w - 360} d={d - 220} h={120} y={480} z={100} color={new THREE.Color(c).offsetHSL(0, 0, 0.06).getStyle()} rough={1} />
        </>
      )
    case 'table':
      return (
        <>
          <B w={w} d={d} h={30} y={h - 15} color={c} />
          {legs(h - 30)}
        </>
      )
    case 'chair':
      return (
        <>
          <B w={w} d={d} h={40} y={460} color={c} />
          <B w={w} d={40} h={h - 480} y={480 + (h - 480) / 2} z={-d / 2 + 20} color={c} />
          {legs(440, 30, 30)}
        </>
      )
    case 'shower':
      return (
        <>
          <B w={w} d={d} h={40} y={20} color="#f4f6f8" />
          <B w={w} d={10} h={h} y={h / 2} z={d / 2 - 5} color="#bfe3f0" opacity={0.25} rough={0.1} />
          <B w={10} d={d} h={h} y={h / 2} x={w / 2 - 5} color="#bfe3f0" opacity={0.25} rough={0.1} />
          <Cyl r={110} h={15} y={h - 100} z={-d / 2 + 200} color="#b0b6bc" />
          <B w={20} d={180} h={20} y={h - 90} z={-d / 2 + 90} color="#b0b6bc" />
        </>
      )
    case 'toilet':
      return (
        <>
          <B w={w * 0.8} d={d * 0.55} h={400} y={200} z={d * 0.15} color={c} rough={0.2} />
          <B w={w} d={d * 0.6} h={30} y={415} z={d * 0.18} color={c} rough={0.2} />
          <B w={w} d={180} h={h - 400} y={400 + (h - 400) / 2} z={-d / 2 + 90} color={c} rough={0.2} />
        </>
      )
    case 'basin':
      return (
        <>
          <B w={w} d={d} h={h - 150} y={(h - 150) / 2} color="#d9cfc2" />
          <B w={w} d={d} h={150} y={h - 75} color={c} rough={0.2} />
          <B w={w - 160} d={d - 160} h={20} y={h + 1} color="#dfe3e6" rough={0.2} />
        </>
      )
    case 'hob':
      return (
        <>
          <B w={w} d={d} h={h} y={h / 2} color={c} rough={0.15} />
          {[-1, 1].map((s) => <Cyl key={s} r={Math.min(w / 6, 110)} h={6} x={(s * w) / 4} y={h + 3} color="#4a4f55" />)}
        </>
      )
    case 'sink':
      return (
        <>
          <B w={w} d={d} h={h} y={h / 2} color={c} metal={0.7} rough={0.3} />
          <B w={w * 0.75} d={d - 100} h={6} y={h + 1} color="#8f969d" metal={0.8} rough={0.3} />
          <B w={30} d={30} h={260} y={h + 130} z={-d / 2 + 40} color="#c0c5ca" metal={0.9} rough={0.2} />
        </>
      )
    case 'washer':
      return (
        <>
          <B w={w} d={d} h={h} y={h / 2} color={c} rough={0.4} />
          <Cyl r={Math.min(w, h) * 0.3} h={20} y={h * 0.45} z={d / 2 + 5} axis="z" color="#3a4048" />
          <B w={w - 40} d={10} h={90} y={h - 60} z={d / 2 + 2} color="#d0d4d8" />
        </>
      )
    case 'fridge':
      return (
        <>
          <B w={w} d={d} h={h} y={h / 2} color={c} rough={0.3} metal={0.3} />
          <B w={w} d={6} h={6} y={h * 0.62} z={d / 2 + 2} color="#888" />
          <B w={20} d={30} h={300} x={w / 2 - 50} y={h * 0.78} z={d / 2 + 15} color="#888" metal={0.8} />
          <B w={20} d={30} h={300} x={w / 2 - 50} y={h * 0.45} z={d / 2 + 15} color="#888" metal={0.8} />
        </>
      )
    case 'tv':
      return <B w={w} d={d} h={h} y={h / 2} color={c} rough={0.2} />
    case 'monitor':
      return (
        <>
          <B w={w} d={30} h={h - 120} y={120 + (h - 120) / 2} color={c} rough={0.2} />
          <B w={60} d={60} h={120} y={60} z={-20} color="#333" />
          <B w={240} d={d} h={12} y={6} color="#333" />
        </>
      )
    case 'aircon':
      return (
        <>
          <B w={w} d={d} h={h} y={h / 2} color={c} rough={0.5} />
          <B w={w - 60} d={10} h={30} y={40} z={d / 2} color="#c7ccd1" />
        </>
      )
    case 'lsofa': {
      // Long run along the back, chaise on the right, front faces +z.
      const seat = L_ARM.lsofa!, arm = 180
      const cushion = new THREE.Color(c).offsetHSL(0, 0, 0.06).getStyle()
      return (
        <>
          <B w={w} d={seat} h={420} y={210} z={-d / 2 + seat / 2} color={c} />
          <B w={seat} d={d - seat} h={420} x={w / 2 - seat / 2} y={210} z={seat / 2} color={c} />
          <B w={w} d={200} h={h} y={h / 2} z={-d / 2 + 100} color={c} />
          <B w={arm} d={seat} h={620} x={-w / 2 + arm / 2} y={310} z={-d / 2 + seat / 2} color={c} />
          <B w={arm} d={d} h={620} x={w / 2 - arm / 2} y={310} color={c} />
          <B w={w - 2 * arm} d={seat - 220} h={120} y={480} z={-d / 2 + 200 + (seat - 200) / 2} color={cushion} rough={1} />
          <B w={seat - arm - 20} d={d - seat - 20} h={120} x={w / 2 - arm - (seat - arm) / 2} y={480} z={seat / 2} color={cushion} rough={1} />
        </>
      )
    }
    case 'bunk': {
      const post = 60, lower = 250, upper = Math.max(lower + 700, h - 450)
      return (
        <>
          {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => (
            <B key={`${sx}${sz}`} w={post} d={post} h={h} x={sx * (w / 2 - post / 2)} z={sz * (d / 2 - post / 2)} y={h / 2} color={c} />
          )))}
          {[lower, upper].map((y) => (
            <group key={y}>
              <B w={w} d={d} h={40} y={y} color={c} />
              <B w={w - 2 * post} d={d - 2 * post} h={180} y={y + 110} color="#f7f5f0" rough={0.9} />
            </group>
          ))}
          <B w={w} d={30} h={250} y={upper + 280} z={d / 2 - 15} x={-w * 0.15} color={c} />
          {[0, 1, 2, 3].map((k) => <B key={k} w={30} d={30} h={30} x={w / 2 - 40} y={lower + 200 + k * ((upper - lower - 100) / 4)} z={d / 2 - 15} color={c} />)}
        </>
      )
    }
    case 'shelf': {
      const n = Math.max(2, Math.round(h / 350))
      return (
        <>
          <B w={w} d={18} h={h} y={h / 2} z={-d / 2 + 9} color={new THREE.Color(c).offsetHSL(0, 0, -0.08).getStyle()} />
          <B w={18} d={d} h={h} x={-w / 2 + 9} y={h / 2} color={c} />
          <B w={18} d={d} h={h} x={w / 2 - 9} y={h / 2} color={c} />
          {Array.from({ length: n + 1 }, (_, k) => <B key={k} w={w} d={d} h={18} y={9 + (k * (h - 18)) / n} color={c} />)}
        </>
      )
    }
    case 'rug':
      return <B w={w} d={d} h={h} y={h / 2} color={c} rough={1} />
    case 'lamp':
      return (
        <>
          <Cyl r={w * 0.35} h={25} y={12} color={c} />
          <Cyl r={12} h={h - 300} y={(h - 300) / 2} color={c} />
          <mesh position={[0, (h - 150) * MM, 0]} castShadow>
            <cylinderGeometry args={[w * 0.3 * MM, w * 0.5 * MM, 300 * MM, 32, 1, true]} />
            <meshStandardMaterial color="#f3ead8" side={THREE.DoubleSide} emissive="#f6e7c1" emissiveIntensity={0.3} />
          </mesh>
        </>
      )
    case 'plant': {
      const pot = Math.min(h * 0.35, 400)
      return (
        <>
          <mesh position={[0, (pot / 2) * MM, 0]} castShadow>
            <cylinderGeometry args={[(w / 2) * 0.8 * MM, (w / 2) * 0.6 * MM, pot * MM, 24]} />
            <meshStandardMaterial color="#b5835a" roughness={0.8} />
          </mesh>
          <mesh position={[0, (pot + (h - pot) / 2) * MM, 0]} scale={[1, (h - pot) / w, 1]} castShadow>
            <sphereGeometry args={[(w / 2) * MM, 20, 14]} />
            <meshStandardMaterial color={c} roughness={0.9} />
          </mesh>
        </>
      )
    }
    case 'ldesk': {
      // Long top along the back, return on the right coming forward, front faces +z.
      const arm = Math.min(L_ARM.ldesk!, w - 100, d - 100), t = 30, leg = 40
      const posts: [number, number][] = [
        [-w / 2 + leg, -d / 2 + leg], [-w / 2 + leg, -d / 2 + arm - leg], [w / 2 - leg, -d / 2 + leg],
        [w / 2 - leg, d / 2 - leg], [w / 2 - arm + leg, d / 2 - leg],
      ]
      return (
        <>
          <B w={w} d={arm} h={t} y={h - t / 2} z={-d / 2 + arm / 2} color={c} />
          <B w={arm} d={d - arm} h={t} x={w / 2 - arm / 2} y={h - t / 2} z={arm / 2} color={c} />
          {posts.map(([x, z]) => <B key={`${x},${z}`} w={leg} d={leg} h={h - t} x={x} z={z} y={(h - t) / 2} color="#2b2f33" />)}
        </>
      )
    }
    case 'roundtable': {
      const r = Math.min(w, d) / 2
      return (
        <>
          <Cyl r={r} h={30} y={h - 15} color={c} />
          <Cyl r={45} h={h - 30} y={(h - 30) / 2} color={c} />
          <Cyl r={r * 0.45} h={25} y={12} color={c} />
        </>
      )
    }
    case 'stool': {
      const r = Math.min(w, d) / 2
      return (
        <>
          <Cyl r={r * 0.85} h={50} y={h - 25} color={c} />
          <Cyl r={22} h={h - 50} y={(h - 50) / 2} color="#9aa0a6" />
          <Cyl r={r * 0.9} h={20} y={10} color="#9aa0a6" />
          <Cyl r={r * 0.6} h={12} y={h * 0.4} color="#9aa0a6" />
        </>
      )
    }
    case 'rack': {
      const bars = Math.max(3, Math.round(d / 100))
      return (
        <>
          {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => (
            <B key={`${sx}${sz}`} w={20} d={20} h={h} x={sx * (w / 2 - 10)} z={sz * (d / 2 - 10)} y={h / 2} color={c} metal={0.6} />
          )))}
          {Array.from({ length: bars }, (_, k) => (
            <B key={k} w={w} d={12} h={12} y={h - 6} z={-d / 2 + 10 + (k * (d - 20)) / (bars - 1)} color={c} metal={0.6} />
          ))}
          {[-1, 1].map((sz) => <B key={sz} w={w} d={15} h={15} y={h * 0.25} z={sz * (d / 2 - 10)} color={c} metal={0.6} />)}
        </>
      )
    }
    case 'ceilingfan': {
      const blade = w / 2
      return (
        <>
          <Cyl r={15} h={h - 120} y={120 + (h - 120) / 2} color={c} />
          <Cyl r={110} h={120} y={60} color={c} />
          {[0, 1, 2].map((k) => (
            <group key={k} rotation={[0, (k * 2 * Math.PI) / 3, 0]}>
              <B w={blade - 80} d={130} h={8} x={80 + (blade - 80) / 2} y={70} color={c} />
            </group>
          ))}
        </>
      )
    }
    case 'standfan': {
      const r = Math.min(w / 2, 220)
      return (
        <>
          <Cyl r={Math.min(w, d) * 0.4} h={30} y={15} color={c} />
          <Cyl r={15} h={h - r} y={(h - r) / 2} color={c} />
          <B w={120} d={180} h={120} y={h - r} z={-40} color={c} />
          <mesh position={[0, (h - r) * MM, 60 * MM]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[r * MM, r * MM, 100 * MM, 32, 1, true]} />
            <meshStandardMaterial color="#c0c5ca" wireframe />
          </mesh>
        </>
      )
    }
    case 'drawers': {
      const n = Math.max(2, Math.round(h / 250)), gap = 6, front = (h - 60) / n
      return (
        <>
          <B w={w} d={d} h={h} y={h / 2} color={c} />
          {Array.from({ length: n }, (_, k) => (
            <group key={k}>
              <B w={w - 2 * gap} d={18} h={front - gap} y={60 + k * front + front / 2} z={d / 2 + 9} color={c} />
              <B w={Math.min(160, w * 0.3)} d={20} h={20} y={60 + k * front + front / 2} z={d / 2 + 28} color="#888" metal={0.8} />
            </group>
          ))}
        </>
      )
    }
    case 'wardrobe': {
      const doors = Math.max(2, Math.round(w / 500)), dw = w / doors
      return (
        <>
          <B w={w} d={d} h={h} y={h / 2} color={c} />
          {Array.from({ length: doors }, (_, k) => (
            <group key={k}>
              <B w={dw - 6} d={18} h={h - 100} x={-w / 2 + dw * k + dw / 2} y={50 + (h - 100) / 2} z={d / 2 + 9} color={c} />
              <B w={20} d={20} h={300} x={-w / 2 + dw * k + (k % 2 ? 60 : dw - 60)} y={h * 0.5} z={d / 2 + 28} color="#888" metal={0.8} />
            </group>
          ))}
        </>
      )
    }
    case 'mirror':
      return (
        <>
          <B w={w} d={d} h={h} y={h / 2} color={c} />
          <B w={w - 30} d={6} h={h - 30} y={h / 2} z={d / 2 + 3} color="#dbe9ef" rough={0.1} metal={0.2} />
        </>
      )
    default:
      return <B w={w} d={d} h={h} y={h / 2} color={c} />
  }
}

/** Object URL for a blob stored in IndexedDB. */
function useBlobUrl(id: string | undefined) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!id) return
    let u = ''
    let cancelled = false
    getImage(id).then((b) => {
      if (b && !cancelled) setUrl((u = URL.createObjectURL(b)))
    })
    return () => {
      cancelled = true
      if (u) URL.revokeObjectURL(u)
      setUrl(null)
    }
  }, [id])
  return url
}

/** A GLB stretched to exactly fill the item's W×D×H box. */
function GlbModel({ url, f }: { url: string; f: Furniture }) {
  const gltf = useGLTF(url)
  const { object, scale, offset } = useMemo(() => {
    const object = gltf.scene.clone(true)
    object.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true
    })
    const box = new THREE.Box3().setFromObject(object)
    const size = box.getSize(new THREE.Vector3())
    const scale = new THREE.Vector3(
      (f.size.w * MM) / (size.x || 1),
      (f.size.h * MM) / (size.y || 1),
      (f.size.d * MM) / (size.z || 1),
    )
    const center = box.getCenter(new THREE.Vector3())
    const offset = new THREE.Vector3(-center.x * scale.x, -box.min.y * scale.y, -center.z * scale.z)
    return { object, scale, offset }
  }, [gltf, f.size.w, f.size.h, f.size.d])
  return (
    <group position={offset} scale={scale}>
      <primitive object={object} />
    </group>
  )
}

export function FurnitureBody({ f }: { f: Furniture }) {
  const url = useBlobUrl(f.props.modelId)
  return (
    <group scale={[f.props.mirrored ? -1 : 1, 1, 1]}>
      {f.props.modelId && url ? (
        <Suspense fallback={<ProceduralShape f={f} />}>
          <GlbModel url={url} f={f} />
        </Suspense>
      ) : (
        <ProceduralShape f={f} />
      )}
    </group>
  )
}

/** Native size of a GLB in mm (assumes the file is in metres, the glTF convention). */
export async function glbSize(blob: Blob): Promise<{ w: number; d: number; h: number }> {
  const gltf = await new GLTFLoader().parseAsync(await blob.arrayBuffer(), '')
  const size = new THREE.Box3().setFromObject(gltf.scene).getSize(new THREE.Vector3())
  const mm = (v: number) => Math.max(10, Math.round(v * 1000))
  return { w: mm(size.x), d: mm(size.z), h: mm(size.y) }
}

