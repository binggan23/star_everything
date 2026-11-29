# Star Everything Frontend Design

## Purpose

A desktop-first personal collection workspace for quickly finding, saving, and organizing URLs and authors. The UI is an operational tool, not a marketing surface. Preserve the product rules in `docs/srs.md`; this document specifies the front-end information architecture and interaction language.

## Platform and visual references

- Runtime: existing TypeScript, React 19, and Tauri 2 desktop application for Linux and Windows.
- Primary viewport: 1080 x 720. Minimum supported window: 720 x 520.
- Use the React Bits components verified in the local prototype: `GradientWaves`, `CrystalizedBall`, `CardSwap`, `GooeyNav`, `LaserFlow`, `SpecularButton`, `SpringCheck`, and `WakeSlider`. Use the real components, not CSS approximations of the effects.
- Icons come from Lucide (`https://lucide.dev/icons/`) as inline SVG: `folder`, `folder-open`, `folder-plus`, `trash`, `pencil`, `rotate-ccw`, `move`, `plus`, `search`, `x`, `check`, `chevron-down`, and `arrow-up`/`arrow-down`. Do not hand-draw replacement glyphs or use text characters such as `×`, `＋`, `▾`, `▸`, `⌄`, or `↑`/`↓` where a Lucide icon exists — this includes table sort affordances. Size icons at 13-16px, keep `stroke-width` 2, and never let an SVG inherit an unsized container.
- These references define interaction and effect primitives; adapt them to the existing app rather than changing the data layer or adding unrelated UI systems.

## Application flow

1. Every launch opens the entry screen: the centered CrystalizedBall over the GradientWaves Dusk background.
2. Activating the ball flattens it and opens the CardSwap selector. The stack starts with Collections, then Filter, Trash, and Settings. Each card previews its page in the active theme. Drag or use arrow keys to move cards; click the front card or press Enter to open its page.
3. On entering the workspace from the entry screen, the ball moves and stretches into the top horizontal GooeyNav in one continuous transition. The navigation switches among the same four pages. A smaller ball at the top left returns to the entry screen.
4. `Ctrl+K` opens the same CardSwap overlay from any workspace page. Arrow keys move the stack, Enter opens the front page, and Escape closes the selector and restores focus to its last location. Do not intercept the shortcut while the user is entering text in a form control.

## Workspace shell

- Top: the return-to-entry ball on the left and persistent horizontal four-page navigation; the active page is unambiguous and keyboard accessible.
- Main: page title and task controls, followed by the page's content. Main content scrolls independently from navigation.
- GradientWaves stays behind the entry screen, page selector, and workspace. It must not capture pointer input intended for controls. Keep dense content readable with a separate surface and background veil.
- Use restrained surfaces, stable row dimensions, clear selected/focus states, and compact data density. Avoid promotional hero composition, decorative content cards, extra gradient decoration, and persistent explanatory copy.
- Keep horizontal navigation and all actions available at the minimum window size, without horizontal page overflow.

## Pages

### Filter

Purpose: search and filter all entries.

- Show the collection count, a search field, and a primary Add Collection button. Keep sort and filter controls in the table headers.
- Render entries in a dense table with sortable columns for title/primary value, platform, author, content labels, folder, and saved time. If the title is missing, use the URL or author as the primary value. Show the full, openable URL in the row detail. The default order remains newest first.
- Each column header opens a dialog for sorting and relevant filters, with Apply and Cancel actions. Platform, content-label, and folder filters use multi-selects. Preserve existing semantics: OR within a filter dimension and AND between dimensions; folder filtering includes descendants.
- Show active filters and provide a clear-all action. Empty, no-match, loading, failure, and long-content states must remain legible.
- Add Collection opens the shared create/edit dialog.

### Collections

Purpose: browse the folder hierarchy and the entries held in a selected folder.

- Show a folder tree and the selected folder's entries together in the same page.
- The tree supports expand/collapse, a highlighted path to the selected folder, entry counts, and independent scrolling when long.
- Each folder exposes a menu for creating a child folder, renaming, moving, and deleting; `Home` only allows creating a child folder. The row itself stays the selection target, so the menu affordance is an icon button that appears on hover or focus. The button below the tree creates a child of the selected folder. Preserve deletion impact confirmation and both existing deletion modes.
- Selecting a folder shows entries associated with that folder and all descendants. Support entries belonging to multiple folders.
- Reuse the Filter page's table and Add Collection dialog rather than creating a second implementation.

### Trash

Purpose: recover or permanently remove deleted entries and folder deletion groups.

- Show retention status, remaining days, and a clear-all action. Restore and permanent delete are actions in the selected item's detail pane.
- Reuse the table and sort/filter interactions with columns for name, type, deletion time, and remaining days. Do not expose live-entry filters in Trash.
- Keep confirmation for permanent deletion and emptying the trash. Preserve recovery behavior and the 30-day retention policy.

### Settings

Preserve existing capabilities and group them for scanning:

- Appearance: system/light/dark theme, panel opacity, and an application-controlled reduced-motion setting. System theme follows OS theme changes while the app is running. Full motion is the default; reduced motion is an explicit app preference, not an inherited OS setting.
- Recognition: enable/disable metadata recognition.
- Labels: manage platform and content labels.
- Data: export backup, merge import, and confirmed replacement import.
- Trash: show retention state and provide a route to the Trash page.

## Shared collection dialog

- Use one dialog for creating and editing entries, invoked by the add action or the row detail's edit action on both Filter and Collections.
- Keep URL/share recognition, title, URL, author, platform label, content labels, and multiple-folder assignment. Use a collapsible multi-select folder tree for assignment and preserve the existing validation.
- Require URL or author, allow either alone, preserve the original URL including query parameters, and never overwrite manually entered metadata with recognition results.
- Recognition failure must not block manual saving. Keep focus management, validation feedback, and keyboard dismissal accessible.
- In create mode, use LaserFlow on the dialog's outer edge, with separate light and dark colors and no pointer capture. The glow is not a save-button effect and does not appear in edit mode. In a short window, keep the form scrollable and its footer actions reachable. Avoid persistent UI copy that merely explains business rules.
- Each text action button uses SpecularButton with an 18px radius and single-line text, including header actions, dialog footers, folder actions, and settings actions. Tones only change the specular line color and tint: plain, primary, danger.
- Both themes carry the same Dusk accent family, but the components whose colors live in WebGL shaders or CSS variables (the specular buttons and container rims, the GooeyNav pill, SpringCheck fills, the WakeSlider bars) need an explicit light set — the dark set washes out on a light surface. Anything that previews a page, such as the CardSwap previews, follows the active theme too; nothing should preview a palette the app is not currently using.
- Page containers (the table shell, folder tree panel, row-detail pane, and settings sections) also use the SpecularButton rim: the same shader on the container edge with a much lower intensity than a button, so it reads as a lit border rather than a control. All page-container corners are 15px; buttons stay at 18px.
- The collection table keeps its full set of columns. On wide windows it keeps naturally sized columns inside its own scroll container; once the list itself is narrower than the six columns need (measured on the list container, not the window, so an open detail pane counts), columns compress with a fixed layout and wrapped cell text so nothing is clipped behind the scroll edge. Wrapping breaks a word only when the cell truly cannot hold it, so names stay whole wherever they fit. Saved-time and remaining-days values stay on one line.
- Value sliders — currently the panel opacity control in Settings — use the `WakeSlider` reference (default import): equalizer bars that wake up around the handle while dragging, with the same Dusk fill/track colors and a visible percentage readout beside it.

## Interaction, motion, and accessibility

- Provide visible focus, semantic names, keyboard operation, and appropriate focus return for CardSwap, dialogs, tree controls, menus, and table header controls.
- Use the `SpringCheck` reference for every checkbox-style control, including sort and filter options in the table column dialog, the folder assignment list in the collection dialog, and the on/off toggles in Settings. Selection is conveyed by the SpringCheck tick/fill animation, not by darkening a row or panel background; a switch-shaped control is never used.
- Hide the browser's own scrollbar chrome (`::-webkit-scrollbar` for WebKit/Chromium and `scrollbar-width: none` for Firefox) on every scrolling region, including dialogs and menus that mount on demand. Scrolling itself stays native — wheel, trackpad, keyboard, and focus behavior are unchanged — so no custom scrollbar track replaces it.
- Side panes enter from their own edge: a pane docked on the right slides in from the right, a pane docked on the left slides in from the left. The pane must not fade in place or fly in from the opposite side, and the motion is skipped under reduced motion.

## Entry and row detail

- The entry ball uses `preset="eclipse"`, `color="#FFFFFF"`, `particleCount={14000}`, `size={0.7}`, `crackle={0.5}`, `fill={0.5}`, `strands={4}`, `flares={0.4}`, `glow={0.7}`, `sparks={0.35}`, `motion="drift"`, `depth={0.7}`, `haze={0.5}`, `dustSpeed={0.8}`, and `hoverStrength={0.7}`. Only the top-left mini ball uses `plasma`, `#F25BD0`, and 900 particles. Returning to the entry screen moves the mini ball from the top left to the center instead of cutting to a new screen.
- Use a framed GooeyNav with `particleCount={15}`, `gooeyness={0.5}`, and the Dusk colors `#ff9ffc`, `#a78bfa`, `#5227ff`. Its active pill and text follow the current theme.
- Row detail is a sibling pane at the same level as the collection list, not a modal dialog. It opens on the right of the collection page and on the left of the filter and trash pages, from its own edge. While the list still has room for its columns, the pane docks beside it, shares its height, and pushes the list instead of covering it. On narrow windows it becomes a dismissible side sheet on the same edge. It can temporarily cover table or tree actions, which are available again after closing it.
- Row-level actions (edit, move to trash, restore, delete permanently) are icon buttons in the pane's top corner. They replace the table action column entirely; the row itself is the entry point.
- Reduced motion stops or substantially reduces the moving background, ball, dialog glow, and nonessential transitions such as detail entry. Keep all function and content readable in both themes, including loading, empty, error, and confirmation states.
- Use transitions only to explain entry, navigation, and selection. Do not delay access to the selected page with ornamental animation.

## Product boundaries

No account, cloud sync, upload of collection data, product AI/Agent/MCP, platform login, private API, or crawler behavior. UI work must not change SQLite schema, backup format, repository contracts, or the domain rules in `docs/srs.md`.

## Not specified by this document

Exact animation duration, component implementation details, new package versions, responsive breakpoint values, and large-list virtualization remain implementation decisions. Preserve the documented interaction outcomes and test them in the running desktop-sized interface.
