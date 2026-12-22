import { useGLTF } from '@react-three/drei'
import { Suspense, useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Furniture } from '../model/furniture'
import { getImage } from '../storage/projects'
import { furnitureModel, hasModel } from './furnitureModels'
import type { ModelPart } from './kit'
import { material, Recent } from './materials'

const MM = 1 / 1000

const models = new Recent<ModelPart[]>(150, (parts) => parts.forEach((p) => p.geometry.dispose()))

/** Detailed model, shared between identical items. */
function DetailedShape({ f }: { f: Furniture }) {
  const { type, shape, color } = f.props
  const { w, d, h } = f.size
  const parts = useMemo(
    () => models.get([type, shape, color, w, d, h].join('|'), () => furnitureModel(type, shape, { w, d, h }, color)!),
    [type, shape, color, w, d, h],
  )
  return parts.map((p) => <mesh key={p.mat.kind + p.mat.color} geometry={p.geometry} material={material(p.mat)} castShadow={p.mat.kind !== 'clear'} receiveShadow />)
}

/** The item's own model, or a plain box while an imported one loads. */
export function ProceduralShape({ f }: { f: Furniture }) {
  if (hasModel(f.props.type, f.props.shape)) return <DetailedShape f={f} />
  const { w, d, h } = f.size
  return (
    <mesh position={[0, (h / 2) * MM, 0]} castShadow receiveShadow>
      <boxGeometry args={[w * MM, h * MM, d * MM]} />
      <meshStandardMaterial color={f.props.color} roughness={0.7} />
    </mesh>
  )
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

