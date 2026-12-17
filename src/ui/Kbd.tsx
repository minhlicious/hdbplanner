/** Small key badge shown inside buttons, e.g. <Kbd k="L" />. */
export function Kbd({ k }: { k: string }) {
  return <kbd className="hint">{k}</kbd>
}
