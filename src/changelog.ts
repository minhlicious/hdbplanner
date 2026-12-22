/**
 * What's new, newest first. Shown in a popup after an update and from the
 * version link in the top bar.
 *
 * Add an entry at the top with every pull request that changes what users see.
 * Write for the people using the planner: what they can now do, in plain words.
 * `id` must be unique and never change, because it is how the app remembers
 * which entries someone has already seen.
 */
export interface ChangelogEntry {
  id: string
  /** YYYY-MM-DD */
  date: string
  title: string
  items: string[]
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    id: 'nicer-furniture-2',
    date: '2026-12-22',
    title: 'Every item now has a proper 3D model',
    items: [
      'New models for the fridge, washer, dryer, hob, sink, TV, monitor, aircon and fans.',
      'Bathrooms too: toilet, basin with vanity, glass shower and mirror cabinet.',
      'The wardrobe, chest of drawers, bookshelf, rug, floor lamp, potted plant, bar stool and drying rack are redrawn to match.',
    ],
  },
  {
    id: 'nicer-furniture',
    date: '2026-12-22',
    title: 'Nicer furniture in 3D',
    items: [
      'Sofas, beds, tables, desks and chairs now have cushions, bedding, wood grain and proper legs.',
      'Items that used to be plain boxes, such as the TV console, altar cabinet, kitchen island, microwave, rice cooker and kettle, now look like the real thing.',
      'Softer lighting in 3D, so white walls and furniture look white instead of grey.',
      'Flats you already saved get the new look, with the same sizes, positions and colours.',
    ],
  },
  {
    id: 'more-furniture',
    date: '2026-12-20',
    title: 'L-shaped desk and more furniture',
    items: [
      'New L-shaped desk. A chair fits in its corner without showing as an overlap.',
      'Mirror flips the L-shaped desk and L-shaped sofa to the other side.',
      'Added 21 more items, including an armchair, 2-seat sofa, round dining table, dressing table, chest of drawers, freestanding wardrobe, storage bed, bar stool, kitchen island, drying rack, mirror cabinet, ceiling fan and altar cabinet.',
    ],
  },
  {
    id: 'walk-open-doors',
    date: '2026-12-20',
    title: 'Open doors when walking',
    items: [
      'Doors now stand wide open when you walk around, so you can see into each room.',
      'Use Close doors (or press O) to shut them all, and again to open them.',
    ],
  },
  {
    id: 'whats-new',
    date: '2026-12-18',
    title: "What's new",
    items: [
      'This list now pops up after an update, showing what changed since you last looked.',
      'Open it any time from the version text in the top bar (in the ⋯ menu on phones).',
    ],
  },
  {
    id: 'layers-sidebar',
    date: '2026-12-18',
    title: 'Layers in the side panel',
    items: [
      'Layers is the left panel in 2D and a tab of the left panel in 3D.',
      'Furniture and cabinets are listed first.',
      'The « and » buttons fold either side panel away.',
    ],
  },
  {
    id: 'present-crowd',
    date: '2026-12-18',
    title: 'Present mode',
    items: [
      'Present (P) hides every control so the plan or model fills the screen.',
      'Pack the flat with horses, people and cash, or tap to drop them in as ragdolls.',
    ],
  },
  {
    id: 'layers-panel',
    date: '2026-12-18',
    title: 'Layers and steadier cabinets',
    items: [
      'A layers panel to hide, lock, rename and delete anything you placed.',
      'Cabinets snap more steadily: no corner flipping, and side walls and neighbours block them.',
    ],
  },
  {
    id: 'mobile-offline',
    date: '2026-12-18',
    title: 'Phone, tablet and offline',
    items: [
      'Works with touch on phones and tablets, with panels as bottom sheets.',
      'Add it to your home screen to use it as an app, even offline.',
      'Updates itself when a new version is out.',
    ],
  },
  {
    id: 'google-sync',
    date: '2026-12-18',
    title: 'Sync with Google',
    items: ['Sign in with Google to sync projects and settings across devices, kept in a private folder in your Drive.'],
  },
  {
    id: 'cabinet-designer',
    date: '2026-12-18',
    title: 'Cabinet designer',
    items: [
      'Fronts, interiors, corner cabinets, BESTÅ, appliance spaces and joined worktops.',
      'A parts list groups everything to buy.',
    ],
  },
  {
    id: 'colours-walk',
    date: '2026-12-18',
    title: 'Colours, views and walking',
    items: [
      'Wall colours and floor finishes for the whole flat or one room.',
      'Sky and neighbouring blocks outside, set to your storey.',
      'Walk through the flat at eye height.',
      'Furniture turns with a ring, stacks on other items and shows gaps to walls.',
    ],
  },
  {
    id: 'help',
    date: '2026-12-18',
    title: 'Help',
    items: ['A built-in manual (? or H) and shortcut badges on buttons.'],
  },
  {
    id: 'first-release',
    date: '2026-12-17',
    title: 'First release',
    items: [
      'Import a floor plan image, calibrate it and trace walls, or detect them automatically.',
      'Outline rooms with a click, and add doors and windows.',
      'See it in 3D with IKEA METOD and PAX cabinets that snap to walls.',
      'Add furniture and appliances, or your own .glb models.',
    ],
  },
]

export const CHANGELOG_SEEN_KEY = 'hdbp:changelogSeen'

/** Entries newer than the one last seen. Empty if the newest was seen. */
export function unseenEntries(seenId: string | null, log: ChangelogEntry[] = CHANGELOG): ChangelogEntry[] {
  const i = log.findIndex((e) => e.id === seenId)
  if (i >= 0) return log.slice(0, i)
  // Seen an entry that no longer exists, or never stored one: show the latest few.
  return log.slice(0, 3)
}
