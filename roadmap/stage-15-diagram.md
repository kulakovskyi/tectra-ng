# Stage 15 — diagram, detailed checklist

Part of [ROADMAP.md](../ROADMAP.md). One section per item, in the order we build them. Tick a box only when the code, the docs example and the test for it exist.

**Reference (2026-12-20):** the PrimeUI Pro Angular Diagram 1.0.1 (`@primeui/angular-diagram` + `diagram-core`, `diagram-types`, `diagram-style`) — a commercial, closed-source kit. Studied from its public material only: about 100 documentation pages with their demo sources (`llms-full.txt`), the 8 live demos of its overview page, its 14 showcase examples and its public type declarations. Feature parity with it is the goal of this stage: every feature, option and limit below exists there, and the look of the canvas parts (sizes, strokes, handles, spacing) follows what was measured on its pages. Local notes of that study: `tmp/diagram-reference/` (not in git).

**Clean room — hard rule.** Its license forbids decompiling or extracting its code. We never read its compiled `.mjs`, its CSS files or any other implementation file, never copy code, CSS, SVG artwork or class names from it, and never install it in this repository. What we take is behaviour, API shape (renamed to ours), numeric defaults and limits, and measured sizes. Symbols, notation glyphs and demo stories are drawn and written by us. Docs, code, examples and commit messages never name it (only this roadmap does).

**Package:** `@tectra-ng/diagram` — own package like `@tectra-ng/editor` and `@tectra-ng/charts`, **no dependencies** (layouts, routing, export, XML parsing are our code), tag `pkg:diagram` → ui, core, icons, themes, tokens. Published on its own first; it joins the `tectra-ng` meta package once the canvas (15.3) ships. Docs category `Diagram` with its own page group (overview, getting started, features, layouts, notations, output, reference, examples).

| Entry point | What | Angular |
|---|---|---|
| `@tectra-ng/diagram/model` | records, validation, store (transactions, managed / controlled, history, receipts, save checkpoints), geometry and scene, routing, clipboard planning, JSON codec and migrations, data binding and persistence controllers, semantic search — runs on the server and in a worker | no |
| `@tectra-ng/diagram` | `tx-diagram` (root: store + session), `tx-diagram-viewport`, node / port / connector / label rendering, node templates, session API, commands, keyboard, aids, virtualization, overlays (context menu, tooltip, user handle) | yes |
| `@tectra-ng/diagram/editor` | ready editor parts on kit components: shell, toolbar, tools, zoom, history, connection path, view controls, sidebars, inspector and its sections, pages / layers, explorer, overview, selection and quick actions, swimlane properties, persistence and output panels, layout settings | yes |
| `@tectra-ng/diagram/palette` | symbol libraries (basic, flowchart, network, electrical, process, workflow), palette collection, JSON, palette parts | yes |
| `@tectra-ng/diagram/layout`, `…/layout-worker` | layout controller, executors, 11 layout providers; worker body | core no |
| `@tectra-ng/diagram/export` | scene → SVG, PNG / JPEG (single and tiles), print sheets; output host and transports | core no |
| `@tectra-ng/diagram/er`, `…/uml`, `…/sequence`, `…/bpmn`, `…/bpmn-xml`, `…/activity` | notation modules, semantic roots and editors, symbols, inspectors | both |

The reference ships its editor parts as source that users copy into their app. We ship them as normal, composable library components (every part usable alone, `dt` / `pt` / `unstyled` like the rest of the kit); a later schematic may copy them for heavy customisation.

**Every item also needs** (not repeated below): tokens in `packages/themes/src/components/diagram*.tokens.ts` (light / dark, every style), `dt` / `pt` / `ptOptions` / `unstyled` on every themable part, README tables (Inputs / Outputs / Slots / Methods / Keyboard), docs pages with an example per feature built from kit components (no native controls, memory rule), unit tests keeping the package at 95% (pure functions for geometry, routing, layouts, codecs), e2e of what the browser shows (drag, connect, keyboard, axe light + dark, no layout shift after hydration), server rendering (nodes and connectors render on the server at authored bounds, measurement after `afterNextRender`, no jump), texts from `@tectra-ng/core/i18n` in `us` and `ua`, motion off with `prefers-reduced-motion`, lint clean, click-through of every new example on an own dev server with the console watched.

---

## The look (measured on the reference, dark mode, to map onto our tokens)

Colours, font and radius always come from tectra tokens; the numbers below are the sizes we match.

- **Rendering:** a world layer moved by one CSS `matrix(k, 0, 0, k, tx, ty)`; one layer element per model layer; nodes are HTML elements (absolute, `transform` to the position, width / height in px) holding an SVG body shape (rect / ellipse / diamond / symbol) + the app's content + a ports layer; every connector is its own element with its own SVG (so connectors can sit between node bodies in nested paint contexts); labels are HTML at their anchor. Aids are two screen-space SVG overlays (grid, guides).
- **Grid:** SVG pattern of 20 world units, single 1px line at 30% of the border colour, offset follows the pan.
- **Node card:** fill = surface, 1px border colour stroke, card radius 14 (plain shape rect radius 8); content font 13px / 1.5.
- **Connector:** 2px muted stroke, butt caps, stroke scales with `--tx-diagram-connector-stroke-scale`; default arrow a filled triangle 7 long × 7 wide; default curve = cubic with handles 32 units out along the port direction.
- **Connector label:** 12px / 600, centred on the anchor, label surface behind it when elevated.
- **Selection:** 2px accent outline around the node with its radius; 4 corner resize handles (24px hit area, ~8px visible square, accent stroke, surface fill, `nwse` / `nesw` cursors); one rotation affordance 20px outward from the active corner; port handles 14px circles (surface fill, 1px accent border, accent dot, crosshair cursor); incident connectors of the selected node turn accent.
- **Floating canvas tools** (bottom-left, 16px inset): group 46px high, surface, 1px border, radius 12, padding 6, gap 4; icon buttons 30 × 32, radius 7, pressed = accent text on 13% accent; order Select · Pan · Connect | Zoom out · `100%` · Zoom in · Fit | Duplicate · Delete | Undo · Redo.
- **Editor surfaces:** radius 14 (editor), 12 (overlays), 7 (controls); hover = 7% accent mix, active = 13%, preview fill = 12% accent; panel padding 16, section gap 16, group gap 12, label gap 4; inspector width 14rem / 18rem, control height 2.5rem; `comfortable` / `compact` density.
- **Swimlanes:** pool header 32, lane header 80, phase header 28, collapsed lane strip 32, lane reorder and resize handles on the header.
- **Palette item:** 3rem preview (48 × 40 thumbnail on the canvas colour) + name and category, min-height 56, 64 items per page.

---

## 15.0 Package ✅

- [x] `@tectra-ng/diagram`: `project.json` (`build`, `test` with 95% thresholds, tag `pkg:diagram`), `package.json` (peers on `@tectra-ng/*` and Angular, no dependencies, `publishConfig`), `ng-package.json`, entry points of the table above, `tsconfig.base.json` paths, module boundary in `eslint.config.mjs`, `build:packages` / `test` scripts, `release.projects`, joins `tectra-ng` with 15.3; ESLint keeps `diagram/model` free of Angular and DOM globals
- [x] Install docs everywhere (root README install block and layout table, `packages/tectra-ng/README.md`, package README, `INSTALL_PACKAGES`, docs `overview.md` front matter), `CLAUDE.md` workspace tree and boundaries; the user publishes the `0.0.1` placeholder and sets the trusted publisher before the first release
- [x] Docs category `Diagram` (navigation, category page); the 8 live demos of 15.20 go to its landing page when they exist
- [x] Bundle size scenarios: the canvas alone (327 kB, only `diagram` + `diagram/model`), canvas + editor shell, inspector and pages (687 kB); layout, export, palette and the notations stay out until imported

## 15.1 Model and store — `diagram/model` ✅

Done 2026-12-20: `createDiagramModel`, `validateDiagramModel`, `createDiagramStore` (managed / controlled, history, receipts, checkpoints, observers), `applyDiagramCommands` with patches, the JSON codec with migration profiles and `inspectDiagramRecovery`; 50 unit tests (99% of statements, 97% of branches), a 5,000-node layout commit and its undo in one transaction; docs page Diagram → Model and store with four live examples and an e2e spec.

- [x] Records: model (`schemaVersion` 1, id, pages, layers, nodes, connectors, `data`, `extensions`), page, layer (`visible`, `locked`, order = paint order), node (`type`, `bounds` parent-local, `rotation`, `parentId`, `ports`, `labels`, `container`, `pool` / `laneOf` / `phaseId`, `frame`, `link`, `data`), port (`mode` fixed / dynamic / measured, `position`, `direction`, `connectionType` tag, `capacity`, `data.title`), connector (`type` straight / polyline / orthogonal / bezier, `source` / `target` = node + port or free point, `waypoints`, `controls`, decorators, `strokeDash`, `lineCap`, `midpointAdornment`, `labels`, `parentId`, `stacking`), label (text, position, `centered-inside`, align, vertical align, rotation, font, stacking, `path` fraction / offset / tangent offset / rotate)
- [x] Short input (`DiagramModelInput`) normalised to the full model (default page and layer, ids, rotation, empty collections); validation with `{ code, path, message }` diagnostics; inert JSON only; limits (depth, values, sizes)
- [x] Store: `createDiagramStore(model, options)` → `{ ok, value | diagnostics }`; immutable snapshots, `getRecord`, `getIncoming` / `getOutgoing`, `revision`; `transact({ id, origin, baseRevision?, commands })` with `add` / `replace` / `update` / `remove` / `reorder` / `replace-model`, atomic over all commands; results `committed | pending | rejected | cancelled | stale | duplicate | noop`; `beforeTransaction` veto (also for undo / redo); subscriptions (commits, transactions, proposals, entity)
- [x] Controlled mode: proposals, `acknowledge`, `cancelProposal`, `synchronize(model, revision, id)` for remote snapshots, receipt window of 4,096 ids (`'lifetime'` option), duplicate before stale
- [x] History: one transaction = one entry, `historyLimit` 100, no-op keeps redo, replay under current permissions, `inspectHistory`; save checkpoints (`createSaveCheckpoint`, `acknowledgeSave`, `isDirty`)
- [x] JSON codec: `serializeDiagramModel` / `deserializeDiagramModel`, migration profiles (`{ format, version, payload }` envelope, 16 profiles, 32 steps, limits), recovery inspection for missing node types / symbols / extensions (placeholder, data kept)

## 15.2 Geometry and scene ✅

Done 2026-12-20 in `diagram/model`: transforms, outlines and docking, ports, connector paths, an own R-tree, `createDiagramScene` / `updateDiagramScene` and `DiagramSceneCache`; 74 unit tests in the package (99% of statements, 96% of branches), a 3,000-node page dragged 20 times well within budget; docs example "Scene" with pointer and keyboard picking.

- [x] Transforms (parent chain, rotation about the authored centre), local / world bounds, `sizeSource` (model / measurement / children), effective port positions (fixed, dynamic, measured) with their outward side, body docking on rectangle / ellipse / diamond outlines
- [x] Scene read model: `createDiagramScene(model, pageId)` — nodes with `localBounds`, `transform`, `worldBounds`, `hidden` (layer / collapse) and `collapsedBy`, ports, clip polygons of clipping ancestors, children-sized containers, paint order; connectors with resolved ends (collapsed ends dock on the visible owner) and paths of the four types (orthogonal legs without avoidance until 15.8, Bézier handles half the span up to 160 along the port side); usable headless
- [x] Incremental updates: `updateDiagramScene` resolves only changed nodes, their subtrees and ancestors and the connectors around them; `DiagramSceneCache` follows store commits, rebuilds on structural changes
- [x] Own dynamic R-tree (`DiagramSpatialIndex`) for `query(bounds)` and `pick(point, tolerance)`: stroke tolerance, frames picked on the border, clipped content only inside its container, connectors over container bodies
- [x] Runtime measurements of node bodies and ports (`setMeasurement`, `setPortMeasurement`), never saved

## 15.3 Canvas — `tx-diagram` + `tx-diagram-viewport` ✅

Done 2026-12-20: diagram tokens (`diagram.tokens.ts`, light / dark), `tx-diagram` (store from `value` or borrowed `store`, page, scene cache and session as signals, `commit`), `tx-diagram-viewport` (grid, camera, paint order, status), node and connector views, marker / adornment / label geometry in `diagram/model`, `DiagramSession` (camera, selection, focus, hover, tool), texts in `us` and `ua`; docs page Diagram with eight examples, unit tests and e2e.

- [x] Paint contexts: `edgeLayer` `below` (nested container contexts) / `endpoint` / `above`; hovered and selected connectors rise among their peers
- [x] Root: `[value]` (managed store, reload on a new object, invalid input reported through the `ErrorHandler` while the previous store stays) xor `[store]` (borrowed, never disposed); `[pageId]`, `[navigationOptions]`, `[contentAvailability]` (placeholder for unknown types and symbols), `[text]` overrides; `activeStore()`, `model()`, `activePageId()`, `scene()`, `session()`, `interaction()`; `commit` output
- [x] Viewport: `label`, explicit height, grid overlay that follows the camera, world layer, `autoFit`, `edgeLayer`, `dt` / `pt` / `ptOptions` / `unstyled`
- [x] Nodes: built-in rectangle / ellipse / diamond / text / note / frame / container; `txDiagramNode` templates and `txDiagramNodeComponent` (`TX_DIAGRAM_NODE`), fallback for every other type, content clipped to the shape and to clipping containers; `txDiagramField` for saved fields (draft, Enter / blur saves one undo step, Escape restores, IME safe); `tx-diagram-node-content` with header / body / footer
- [x] Ports drawn at their positions, shown on hover, selection and focus
- [x] Connectors: four path types, all end markers (arrow, open arrow, diamond, open diamond, circle, open circle, slash, hollow triangle, hollow diamond, crow's foot with cardinality), dash patterns and caps, midpoint adornment (upright, at the middle of the length), tangent-oriented markers
- [x] Labels: node labels (centred inside, positioned, aligned, rotated, multi-line, several per node) and connector labels along the path (fraction, normal and tangent offsets, horizontal / tangent / upright)
- [x] Data attributes on every part (`data-node-id`, `data-node-type`, `data-shape`, `data-connector-id`, `data-port-id`, `data-label-id`, `data-selected`, `data-hovered`, `data-focused`, …) and a polite live status
- [x] Server rendering: the docs page prerenders the canvas with the same markup; no layout shift after hydration (the camera moves by transform only)

## 15.4 Navigation ✅

- [x] Pan (wheel / trackpad, Pan tool, middle button, touch drag on empty canvas), zoom (Ctrl / ⌘ + wheel at the pointer, pinch, `+` / `−` by ×1.2), range 0.1–4, `fitMaxZoom`, `scrollBounds`
- [x] Screen ↔ world through the full inverse of the rendered transform (no DPR): `screenToWorld`, `worldToScreen`
- [x] `panBy`, `zoomAt(zoom, anchor?)`, `fit(ids?, padding = 32)`, `reveal(id)`, `frame(id, { minZoom: 0.9, padding: 16 })`, Home / End / PageUp / PageDown; navigation works read-only and never writes history

## 15.5 Selection and focus ✅

- [x] Click, Shift / ⌘ / Ctrl toggle, empty click clears, marquee (rectangle intersection of nodes and connectors, mouse only; touch pans), Ctrl / ⌘ + A; `select(ids, mode)`, `focus`, `navigate`
- [x] Selection and focus come back when an undo restores deleted records
- [x] Keyboard: Enter enters the canvas, arrows move focus between entities, Space selects, Shift + Space toggles, Escape cancels the gesture and leaves focus; focus and selection are separate and never saved

## 15.6 Editing ✅

- [x] Root inputs of editing: `[editingOptions]`, `[aidOptions]` (two-way), `editor()` and `insert(spec, at?)`; connection inputs and `portHitRadius` come with 15.7, `[sceneOptions]` / `[commands]` / `[commandShortcuts]` with 15.9, `virtualization` with 15.15, `exportSource()` with 15.17
- [x] Previews in the scene cache (`setPreviews` / `clearPreviews`): gestures show transient bounds and commit once
- [x] Move: 4px threshold, multi-root normalisation, Alt + arrows 1 / 10 units, containment `inside` rejects, one undo entry per gesture, Escape / pointer cancel
- [x] Resize: corner handles in the node's own frame, anchors (`n … nw`, `center`), min / max / aspect ratio, clamp while dragging and reject explicit out-of-range commands, keyboard +10%
- [x] Rotate: one corner affordance, Shift snaps to 15°, multi-selection about the union centre, `rotate` command (Alt + R)
- [x] Snapping and guides: grid (size 20), geometry and port targets within 6px, 128 candidates (max 512), guides while dragging, rulers
- [x] Drawing tools: rectangle, ellipse, diamond, text, note (drag to draw or click to place, then edit the text in place), `editor.draw(spec, bounds)` and availability, `insert` at the viewport centre
- [x] Inline text editing of labels and shape text (double-click, Enter / F2, Shift + Enter new line, Escape cancels, blur saves)
- [x] Arrange: align (x / y, start / centre / end, ≥ 2), distribute (≥ 3), order (front / back / forward / backward), duplicate, delete; group / ungroup come with containers in 15.11
- [x] Permissions: `readOnly`, per-record constraints (`move`, `resize`, `rotate`, `locked`, min / max sizes, `labels`, `content`, `connect`, …), inherited locks from layers and ancestors, `availability` with reasons for every command

## 15.7 Connections ✅

- [x] Create by dragging from a port, with the Connect tool (port or body, click → click), and from the keyboard (C, Enter, arrows, named port buttons); live preview; one undo entry; root `[connectionType]` (two-way) and viewport `portHitRadius` (22)
- [x] Rules: `allowDangling`, `allowSelfLoops`, `allowCycles`, `nodeTypes` matrix, `nodeCapacities`; port direction, type tags, capacity; rejection diagnostics without a partial connector
- [x] Approval: `requireApproval`, request `{ id, revision, command }`, `resolve(id, accepted)`, stale on any change
- [x] Edit: endpoint reconnect (pointer and keyboard), polyline bends (move, insert with the plus handle, remove with Delete), orthogonal segments (perpendicular drag, 6px alignment snap, 1 / 10 unit keys, cleanup of redundant points), Bézier controls with tangent guides; path type conversion (Polyline ↔ Orthogonal keeps bends, Reset manual path); occupied port policies `reject` / `detach` / `delete`
- [x] Custom port controls (`txDiagramNodePorts`, `[txDiagramPort]`) that measure their anchor and start connections
- [x] Connection API: `getSnapshot`, `availability`, `begin` / `update` / `finish` / `cancel`, `execute` (`create`, `reconnect`, `path`, `decorate`, `adorn`, `port`, `composite`), `handles`, `handleCommand`, `endpointAt`

## 15.8 Routing ✅

- [x] Orthogonal obstacle avoidance (bounded A* on a sparse grid: clearance 10, bend cost 20, crossing cost 12, search margin 100, 160 obstacles, 16,000 states), port sides, manual waypoints as anchors, endpoint containers routed inside
- [x] Automatic Bézier through a clear corridor (rounded orthogonal corridor); parallel separation 8; crossing bridges radius 5
- [x] Shared buses for trees (direction, alignment, `connectorIds`), fallback with `bus-constraint`
- [x] Deferred routing (provisional → settled, `routingPending` / `settleRouting`, provisional while previews are shown), statuses and issues (`blocked`, `budget`, `bus-constraint`, `provisional`); `routes` / `connectorKinds` overrides; routes far from a change are reused

## 15.9 Commands and history UI ✅

- [x] `txDiagramCommand="id"` on any button (disabled state, reason as title, pressed for tools, `aria-keyshortcuts`; `txDiagramCommandFor` outside the diagram); built-in ids: undo, redo, delete, duplicate, rotate, rotate-back, front, back, forward, backward, align-left / x / right / top / y / bottom, distribute-x / y, fit, fit-selection, zoom-in, zoom-out, select-all, select, pan, connect, copy, cut, paste, nudges (1 and 10 units)
- [x] Custom commands (`[commands]`, `commandRegistry().register(definition, replace)` with a restoring stack), `[commandShortcuts]` overrides, default shortcuts (Delete / Backspace, ⌘ / Ctrl + D, ⌘ / Ctrl + Z, ⌘ / Ctrl + Shift + Z or Y, Alt + R, ⌘ / Ctrl + ] [ } {, V / H / C, Alt + arrows); native fields keep their keys

## 15.10 Clipboard ✅

- [x] Copy / cut / paste through native events and `navigator.clipboard`, custom transports (`clipboardTransport`), cut only after a successful write, in-memory fallback; fragment format v1 (`tectra.diagram.fragment`), graph closure with outside ends turned into free points, new ids with remapped references (ports, labels, compartment rows), paste target (page, layer, parent, offset 24 / 24 growing with each paste, or a point), limits (8M chars, 1,000 nodes, 4,000 connectors); duplicate without the system clipboard

## 15.11 Structure ✅

- [x] Containers and groups: `sizing` fixed / children, padding, min size, `clip`, `containment`, `collapsed` (proxies for boundary connectors), visual frames; `group` / `ungroup` / `reparent` keeping world placement through rotated parents; cross-page subgraph moves with link updates (`structure()`)
- [x] Pages and layers: structure commands (`page-add` / `-update` / `-remove`, `layer-add` / `-update` / `-order` / `-remove` with relocation), visibility and locks, page links (`link`, open button, `navigatePage`, `followLink`, reveal and focus after the page shows); the canvas measures itself again for a new page
- [x] Swimlanes: pools (horizontal / vertical, header position and sizes), lanes and phases (insert, update, order, remove with relocation or cascade, collapse to a 32 strip), content transfer with fit checks, orientation change turning the content, divider and reorder gestures with keys (±5 / ±20, one place), `layoutDiagramPool`; lanes follow their pool, pools size to their lanes (`swimlanes()`)
- [x] Search: `queryDiagramSemanticPage` (names, labels, ports, layers, ancestors, connections; every word, case and accent insensitive; limit 20, max 50) and unavailable results with reasons (`hidden-layer`, `collapsed`, `not-visible`)

## 15.12 Symbols and palette — `diagram/palette` ✅

- [x] Symbol definitions (intrinsic size 1–4096, boundary, ports, graphics `path` / `rect` / `ellipse` / `text` / `image`, theme paints `nodeFill` / `currentColor`), registry with leases, embedded fallback, placeholder for missing symbols, limits (`DIAGRAM_SYMBOL_LIMITS`); restricted SVG import and PNG validation; `tx-diagram-symbol` and root `[symbols]`
- [x] Our own artwork for six libraries (52 symbols): basic shapes (8), flowchart (12), network (8), logic and electrical (10), P&ID process (8), workflow (6)
- [x] Palette: collection, search (all words, case and accent insensitive), categories, groups, 64 per page, drag or click / Enter to insert, preview thumbnails, unavailable items with reasons, capture of a selection as a fragment item, palette JSON v1 (512 items, 256 definitions); `tx-diagram-palette`

## 15.13 Editor parts — `diagram/editor` ✅

- [x] Shell with regions toolbar / utilities / status / start / canvas / end, `dir` (logical regions, world never mirrored), `density`, expand to full screen with a focus trap
- [x] Toolbar, tools, drawing choices, zoom controls, command group, connection path chooser, view controls (grid / snap / rulers / geometry)
- [x] Sidebars (collapsible, overlay the canvas at every width, stay mounted), inspector with sections: text, transform, arrange, connector properties; locked items keep their fields disabled
- [x] Pages switcher, layers list (visibility, lock, order, add, remove with relocation), explorer tree, overview (map with click and keys), selection actions, context menu (`tx-context-menu`), tooltip, user handle
- [x] Swimlane properties, persistence panel (save / open file / import JSON / status); layout settings and the output panel come with 15.16 and 15.17

## 15.14 Data binding and persistence ✅

- [x] `DiagramDataController` (namespace, id, node / edge templates, hierarchy by containment or connectors, field ownership, full-snapshot refresh as one undo entry, loader with latest-wins, writer with idempotency keys; limits 1,000 nodes, 4,000 edges)
- [x] `DiagramPersistenceController` (save with exact-bytes acknowledgement, load, import, retry, cancel; migration codec)

## 15.15 Virtualization and performance ✅

- [x] Measured node content (`measureNodes` on the viewport: every node or some types), measurement epochs (`invalidateMeasurements()`), re-measure after fonts load; connector labels keep their CSS layout (no separate metrics API)
- [x] Rich budgets (160 nodes / 300 connectors), overscan 160, hysteresis 96, overview below zoom 0.35 drawn as aggregate SVG, pinned selection / focus / hover / editor / connection preview; the 1,000-node / 1,935-connector demo and the 10,000-node / 20,000-connector demo (reveal of a remote node) keep at most 160 / 300 mounted views; frame time and heap measured and written down
- [x] Performance page: numbers we measured, routing budgets

## 15.16 Layouts — `diagram/layout` ✅

- [x] Controller (`start`, `cancel`, state, progress phases, one undo entry, stale input rejected, controlled stores stay `pending`), `txDiagramLayout` directive, `tx-diagram-layout-settings`, cooperative executor, worker executor with fallback, timeout and metrics; the engine is its own entry point `diagram/layout-engine` without Angular (a 40 kB worker)
- [x] Layered (cycles reversed for ranking only, longest-path ranks, dummy nodes, barycenter sweeps with port order and crossing counts, priority coordinates; 4 directions; rank gap 64, node gap 32, component gap 96; label space; pins; container scope)
- [x] Tree (contour packing), mind map (`branchSides`, balanced by leaves), radial (sectors by leaves, rings sized by footprints)
- [x] Force (seeded, 150 iterations, ideal length 120, convergence 0.1, grid repulsion with a work budget, exact separation, component packing, pins)
- [x] Bracket (`leafOrder`, byes, contiguity), family (unions, generations, partner chains); structured (grid, timeline with tracks, serpentine, neural with `recurrent`); specialized (spiral with a step budget, funnel with `createDiagramFunnelGeometry`, fishbone with exact connectors); Venn (2–3 equal circles, ≤ 24 region labels)

## 15.17 Output — `diagram/export` ✅

- [x] Detached scene → SVG (adapters for custom node types — a missing one fails the export, portable light / dark themes from the neutral palette, symbols, fonts, images through a resource provider, safe links), capture of the rendered canvas (`foreignObject`, styles computed in an isolated frame with the page's own stylesheets, generated content, fonts and images embedded, light / dark re-evaluation, selection and editing chrome left out, every view mounted while capturing)
- [x] PNG / JPEG (scale, background, quality), tiles with an awaited consumer, surface / page / tile / time limits; a blank render fails with `raster-blank`
- [x] Print: isolated frame, A4 / Letter / custom paper, orientation, margins, `fit` or `actual` scale sheets clipped without duplicates, states ready → requested → printing → closed, cleanup after two minutes
- [x] `tx-diagram-output` panel (format, scope page / selection / all pages, colours follow the app / light / dark, scale, paper, status, cancel); headless export recipe on the docs page

## 15.18 Notations ✅

- [x] Notation contract: modules in the store (`notationModules`, every change checked, envelope `extensions.txNotation` with a version), editors with one transaction per edit, errors vs completeness warnings, form-driven `tx-diagram-notation-inspector`; compartments with row ports drawn by the canvas and the export
- [x] ER: entities with field rows and per-row ports, keys, four cardinalities, identifying / non-identifying, completeness warnings
- [x] UML class: classifiers, compartments, members with parameters, six relationships, multiplicities
- [x] Sequence: participants (six kinds), lifelines from creation to deletion, seven message sorts, executions, twelve fragment operators with guarded operands; the page laid out again on every edit
- [x] BPMN: tasks of eight types, events (start, intermediate, end, boundary; twelve triggers, throwing, non-interrupting), five gateways, sequence and message flows, pools and lanes, subprocesses (collapsed, expanded, event, transaction), calls, loop and compensation markers, data objects and stores, annotations, groups; our own glyphs for every marker, embedded so canvas and export draw them
- [x] BPMN XML: own hardened parser (no DTD / entities, caps), reader / writer with DI, identity map, diagnostics, import preview and accept as one undo entry
- [x] Activity: actions and control flow, decisions / forks / joins, object nodes and pins, partitions (swimlanes), accept / send, structured nodes and exception handlers

## 15.19 Accessibility and locale 🟡

- [ ] Checks the reference leaves unverified become our acceptance tests: VoiceOver on macOS / iOS, touch and pen on the iOS Simulator, IME input in labels and fields, forced colours — automated now: forced colours (system colours, e2e with emulation), touch taps (e2e with a touch screen), IME composition kept out of label commits, the accessibility tree; still manual: VoiceOver and the iOS Simulator (no simulator on the build machine yet)
- [x] Keyboard alternative for every pointer gesture (drawing tools place with Enter), named port buttons, roving focus, generated phrases overridable per root (`text`), `ua` translations, RTL shell, axe clean in light / dark and every style

## 15.20 Showcase ✅

The overview page demos and the examples, rewritten with our own stories, data and artwork, each a docs example and an e2e spec.

- [x] Overview demos (on the `Diagram showcase` page, one example each instead of tabs): workflow automation (trace a journey, add step, configure), team map (org chart with bus routes, filters, find a person), data modeler (ER with field ports, filters), flowchart builder (palette, pool with two lanes, snap, SVG / PNG export), drawing board (tools, grid, snap, notes, zoom; the style panel is left out), system architecture (auto arrange, dependency trace, details), process walkthrough (BPMN with play / step / speed), delivery planner (day grid, task bars with start / finish ports, duration, critical path)
- [x] Examples (on the `Diagram examples` page): seat map, data pipeline lab, device teardown, mirror puzzle, movement lab, org chart, parcel sorter, rack builder, schema modeler, signal studio, workflow editor, workshop board, floor planner — each with the `tx-diagram-output` export bar; the docs example frame is used as it is, no extra expand mode
