import { create } from 'zustand'
import type { LayerRef } from '../model/layers'

export type View = '2d' | '3d'

interface UiState {
  view: View
  setView: (v: View) => void
  /** Something to select once the view that owns it is showing (set from the layers panel). */
  focus: LayerRef | null
  focusOn: (ref: LayerRef | null) => void
}

export const useUi = create<UiState>((set) => ({
  view: '2d',
  setView: (view) => set({ view }),
  focus: null,
  focusOn: (focus) => set({ focus }),
}))
