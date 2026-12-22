import { useEffect, useState } from 'react'

export const HELP_SEEN_KEY = 'hdbp:helpSeen'

type Section = { id: string; title: string; body: React.ReactNode }

const K = ({ children }: { children: string }) => <kbd>{children}</kbd>

const SECTIONS: Section[] = [
  {
    id: 'start',
    title: 'Getting started',
    body: (
      <>
        <p>HDB Planner turns a floor plan image into a 2D plan and a 3D model you can fit cabinets and furniture into. Everything stays in your browser.</p>
        <ol>
          <li><b>Import</b> your floor plan image (2D plan, right panel).</li>
          <li><b>Calibrate</b> so the plan is to scale.</li>
          <li><b>Trace</b> the walls as lines, by hand or with Detect walls.</li>
          <li>Mark <b>rooms</b>, then add <b>doors</b> and <b>windows</b>.</li>
          <li>Switch to <b>3D view</b> (<K>2</K>) to place IKEA-sized cabinets and furniture.</li>
          <li><b>Save</b> (<K>Ctrl+S</K>). Use Projects (<K>Ctrl+O</K>) to keep several flats.</li>
        </ol>
      </>
    ),
  },
  {
    id: 'import',
    title: 'Import and calibrate',
    body: (
      <>
        <p>Click <b>Import image…</b> in the right panel and pick a PNG or JPG of the plan. Use the opacity slider to fade it behind your lines.</p>
        <p><b>Calibrate</b> (<K>C</K>): click both ends of something whose length you know, such as a dimension on the plan, then type its length in mm.</p>
        <p>Or use <b>Calibrate from flat area…</b> and type the floor area from the HDB brochure (for example 93 m²). Fine-tune with Calibrate afterwards if needed.</p>
      </>
    ),
  },
  {
    id: 'trace',
    title: 'Trace walls',
    body: (
      <>
        <p><b>Line tool</b> (<K>L</K>): click to start, click to add points, <K>Esc</K> to finish. Lines snap to 45° and to existing points. Hold <K>Shift</K> for a free angle, or press <K>S</K> to turn snapping off.</p>
        <p>Trace both faces of each wall. Walls are lines only, so thin walls, pipe boxes and thick shelter walls keep their real thickness.</p>
        <p><b>Detect walls</b> (after importing an image) finds wall outlines for you. Raise <i>Min wall thickness</i> until text and furniture symbols drop out, then click <b>Add as lines</b> and tidy up by hand.</p>
        <p><b>Select</b> (<K>V</K>): click a line to select it, drag its ends to adjust, <K>Del</K> to remove.</p>
      </>
    ),
  },
  {
    id: 'rooms',
    title: 'Rooms',
    body: (
      <>
        <p><b>Room tool</b> (<K>R</K>): pick the room type (kitchen, living, bedroom, toilet, shelter and so on).</p>
        <p>With <i>Click inside a room to outline it</i> ticked, click inside a room. <b>From lines</b> uses your traced lines, and doors count as closed, so add doors first. <b>From image</b> reads the plan image instead.</p>
        <p>Untick it to draw a room by hand: click each corner, then click the first point, double-click or press <K>Enter</K>.</p>
      </>
    ),
  },
  {
    id: 'openings',
    title: 'Doors and windows',
    body: (
      <>
        <p><b>Door tool</b> (<K>D</K>): pick a type (single, double, sliding, shelter) and click the two wall ends on either side of the doorway. The wall thickness is read from the wall ends, and any wall line across the doorway is cut.</p>
        <p><b>Window tool</b> (<K>W</K>): pick a type (casement, sliding, bay) and click two points along a wall face. It snaps onto the wall and reads the thickness from the face behind.</p>
        <p>Select a door or window to change its type, sill and head height, flip its swing or hinge, or move a window to the other wall face.</p>
      </>
    ),
  },
  {
    id: '3d',
    title: '3D, cabinets and furniture',
    body: (
      <>
        <p>Switch with <K>1</K> (2D plan) and <K>2</K> (3D view). Drag to orbit, right-drag to pan, scroll to zoom. <b>3D</b> and <b>Top</b> reset the camera.</p>
        <p><b>Cabinets</b> are sized to IKEA SG METOD (kitchen), BESTÅ (TV and living room) and PAX (wardrobe) frames, so their organisers fit. Pick a width and click Add.</p>
        <h4>Designing a cabinet</h4>
        <ul>
          <li><b>Fronts:</b> doors, glass doors, open, or drawer layouts (1 to 4 drawers, drawer + door, oven + drawer). Choose the hinge side and bar, knob or push-to-open handles.</li>
          <li><b>Inside:</b> add shelves, inner drawers, clothes rails, shoe shelves and baskets, and set their height in 32 mm steps. Press <K>F</K> (or <b>Inside</b>) to hide all fronts and see in.</li>
          <li><b>Corners:</b> L-shaped corner base and wall cabinets. <b>Second arm</b> picks which side the L goes.</li>
          <li><b>Worktops</b> join into one slab across touching base cabinets and appliance spaces. Pick the material and front overhang.</li>
          <li><b>Appliance spaces</b> (washer, fridge, dishwasher) keep a gap in the run, with a worktop over washers and dishwashers. The panel shows which common appliances fit, such as the Xiaomi 9 kg washer dryer. Add the appliance itself from Furniture; it slides under the worktop.</li>
          <li><b>Cover panels and fillers</b> close gaps at the ends of runs. Type any size.</li>
          <li><b>Parts list…</b> lists every frame, front, fitting, worktop and leg. Copy it into the IKEA planner.</li>
        </ul>
        <p><b>Furniture</b> adds appliances and furniture as 3D models. Change the size or colour of any item and the model is redrawn to match, or swap it for a free .glb model. The L-shaped desk and L-shaped sofa have a <b>Mirror</b> button that moves the short side to the other end.</p>
        <p>Drag an item to move it; it snaps to walls and neighbours (hold <K>Shift</K> to place freely). <K>R</K> rotates 90°, arrow keys nudge 10 mm (<K>Shift</K> for 100 mm), <K>D</K> duplicates, <K>Del</K> deletes. <K>W</K> cycles walls between full, low and off.</p>
        <p><b>Turning furniture:</b> drag the blue ring around the selected item. It steps in 15° and squares up to a nearby wall when you get close (<K>Shift</K> turns freely). Dragging near a wall pulls the item flush without turning it, as long as it is already square to that wall. Orange lines show the gap to each wall while you drag.</p>
        <p><b>Stacking:</b> drop furniture over another item to set it on top (monitor on a desk, TV on a console, things on a worktop). Moving the bottom item carries what sits on it, except a rug. A red outline means two items overlap.</p>
      </>
    ),
  },
  {
    id: 'look',
    title: 'Colours, outside and walking',
    body: (
      <>
        <p>With nothing selected in 3D, the right panel shows <b>Colours</b>. Pick <b>Whole flat</b> or one room, then a wall colour and a floor (oak, walnut, tiles, marble and more, or any colour). Bathrooms, yard and balcony default to grey tile. <b>Use flat default</b> removes a room's own colours.</p>
        <p><b>Outside</b> shows sky and neighbouring blocks. Set the <b>storey</b> so the view out of the windows matches your floor.</p>
        <p><b>Walk</b> puts you inside at eye height. Walls stop you and doorways let you through. Doors start wide open; <b>Close doors</b> (or <K>O</K>) shuts them all and opens them again.</p>
        <ul>
          <li>Computer: <K>W</K><K>A</K><K>S</K><K>D</K> or arrows to walk, hold <K>Shift</K> to hurry, drag to look, click the floor to jump there, <K>Esc</K> to leave.</li>
          <li>iPhone / iPad: left thumb anywhere on the left side is a joystick, drag on the right to look, tap the floor to jump there.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'layers',
    title: 'Layers',
    body: (
      <>
        <p><b>Layers</b> lists everything you've added, furniture and cabinets first, then doors and windows, walls and rooms (folded until you open them). It is the left panel in 2D and the <b>Layers</b> tab of the left panel in 3D. The <b>«</b> and <b>»</b> buttons fold either side panel away.</p>
        <ul>
          <li>Tap a name to select it. A cabinet picked in 2D (or a wall picked in 3D) switches views for you.</li>
          <li>The <b>eye</b> hides it in both views. The eye on a group heading hides the whole group.</li>
          <li>The <b>lock</b> stops it being clicked, dragged or deleted on the canvas. You can still pick it from the list.</li>
          <li>Tap a selected name again (or double-click) to rename it.</li>
        </ul>
        <p>Hidden and locked are saved with the project.</p>
      </>
    ),
  },
  {
    id: 'save',
    title: 'Saving and projects',
    body: (
      <>
        <p><b>Save</b> (<K>Ctrl+S</K>) stores the project in this browser. A dot on the Save button means unsaved changes.</p>
        <p><b>Projects…</b> (<K>Ctrl+O</K>) lets you create, open, rename, duplicate, delete, export and import projects. Export a file to back up or move a project to another computer, because clearing browser data deletes saved projects.</p>
      </>
    ),
  },
  {
    id: 'touch',
    title: 'Tablet and phone',
    body: (
      <>
        <h4>Install as an app</h4>
        <p>On iPhone or iPad, open the site in Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>. On Android Chrome, tap the menu, then <b>Install app</b>. It opens full screen and works offline.</p>
        <p>The app updates itself: it checks for a new version when you open it, when you switch back to it and every 30 minutes. With no unsaved changes it reloads at once; otherwise a bar asks you to save first. The version (date and commit) is shown under the top bar. After an update, a <b>What's new</b> list shows what changed; click the version text (in the ⋯ menu on phones) to see it again.</p>
        <h4>2D plan</h4>
        <ul>
          <li><b>Tap</b> to place a point or select. <b>Drag one finger</b> on empty space to pan, or drag a handle to move it.</li>
          <li><b>Pinch</b> to zoom, and drag two fingers to pan.</li>
          <li>The floating bar has <b>Undo</b>, <b>Redo</b>, <b>Back</b> (remove the last point), <b>Done</b> (finish a line or room), <b>Delete</b>, <b>Free angle</b> (same as holding Shift) and <b>Fit</b>.</li>
        </ul>
        <h4>3D view</h4>
        <p>One finger orbits, two fingers zoom and pan. Drag an item to move it. On narrow screens the panels are sheets at the bottom: tap or swipe up <b>Items</b> or <b>Properties</b> (in 2D, <b>Layers</b> or <b>Plan settings</b>).</p>
      </>
    ),
  },
  {
    id: 'keys',
    title: 'Keyboard shortcuts',
    body: (
      <>
        <h4>Everywhere</h4>
        <KeyTable rows={[
          ['Ctrl+S', 'Save'], ['Ctrl+O', 'Projects'], ['1 / 2', '2D plan / 3D view'], ['P', 'Present: hide all controls (P or Esc brings them back)'],
          ['Ctrl+Z', 'Undo'], ['Ctrl+Shift+Z / Ctrl+Y', 'Redo'], ['? / H', 'Open or close this help'],
        ]} />
        <h4>2D plan</h4>
        <KeyTable rows={[
          ['V', 'Select tool'], ['L', 'Line tool'], ['R', 'Room tool'], ['D', 'Door tool'], ['W', 'Window tool'], ['C', 'Calibrate tool'],
          ['S', 'Toggle snapping'], ['Shift (hold)', 'Free angle while drawing'], ['Enter', 'Close room'],
          ['Esc', 'Finish drawing / deselect'], ['Backspace', 'Remove last point while drawing'], ['Del / Backspace', 'Delete selected'],
          ['F', 'Fit to view'], ['+ / −', 'Zoom in / out'], ['Arrows (Shift = faster)', 'Pan'], ['Space-drag / right-drag', 'Pan'],
        ]} />
        <h4>3D view</h4>
        <KeyTable rows={[
          ['R', 'Rotate selected 90°'], ['D', 'Duplicate selected'], ['Del / Backspace', 'Delete selected'],
          ['Esc', 'Deselect'], ['W', 'Walls: full / low / off'], ['Shift (hold)', 'Place freely, no snapping'],
        ]} />
        <h4>Walk mode</h4>
        <KeyTable rows={[
          ['W A S D / arrows', 'Walk'], ['Shift (hold)', 'Hurry'], ['Drag', 'Look around'], ['Click floor', 'Jump there'], ['O', 'Close or open all doors'], ['Esc', 'Leave walk mode'],
        ]} />
      </>
    ),
  },
]

function KeyTable({ rows }: { rows: [string, string][] }) {
  return (
    <table className="keytable">
      <tbody>
        {rows.map(([k, d]) => (
          <tr key={k}><td><kbd>{k}</kbd></td><td>{d}</td></tr>
        ))}
      </tbody>
    </table>
  )
}

export function HelpDialog({ onClose, initial = 'start' }: { onClose: () => void; initial?: string }) {
  const [active, setActive] = useState(initial)
  const section = SECTIONS.find((s) => s.id === active) ?? SECTIONS[0]

  // While open, keys only close the dialog; they don't reach the editors behind it.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) return
      e.stopPropagation()
      const k = e.key.toLowerCase()
      if (k === 'escape' || k === '?' || k === 'h') onClose()
    }
    window.addEventListener('keydown', down, true)
    return () => window.removeEventListener('keydown', down, true)
  }, [onClose])
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog help-dialog" role="dialog" aria-label="Help" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>How to use HDB Planner</h2>
          <button onClick={onClose}>Close <kbd className="hint">Esc</kbd></button>
        </header>
        <div className="help-body">
          <nav>
            {SECTIONS.map((s) => (
              <button key={s.id} className={s.id === section.id ? 'active' : ''} onClick={() => setActive(s.id)}>
                {s.title}
              </button>
            ))}
          </nav>
          <article>
            <h3>{section.title}</h3>
            {section.body}
          </article>
        </div>
      </div>
    </div>
  )
}
