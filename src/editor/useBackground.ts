import { useEffect, useState } from 'react'
import { getImage } from '../storage/projects'

/** Loads the background image blob from IndexedDB as an object URL with its pixel size. */
export function useBackground(imageId: string | undefined) {
  const [img, setImg] = useState<{ url: string; w: number; h: number } | null>(null)
  useEffect(() => {
    if (!imageId) return setImg(null)
    let url = ''
    let cancelled = false
    getImage(imageId).then((blob) => {
      if (!blob || cancelled) return
      url = URL.createObjectURL(blob)
      const el = new Image()
      el.onload = () => !cancelled && setImg({ url, w: el.naturalWidth, h: el.naturalHeight })
      el.src = url
    })
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [imageId])
  return img
}
