# @tectra-ng/diagram

A diagram editor for Angular, built into tectra: a canvas of nodes with your own templates, ports and connectors with obstacle routing, editing with undo, containers, pages, layers and swimlanes, a palette of symbols, layouts, SVG / PNG / print output and ER, UML, sequence, BPMN and activity notations. No dependencies, rendered on the server, themed by the tectra design tokens.

```bash
npm install @tectra-ng/diagram
```

Its own package — `tectra-ng` does not include it yet.

| Entry point | What it holds |
|---|---|
| `@tectra-ng/diagram` | `<tx-diagram>` (store, scene and session of a page), `<tx-diagram-viewport>` (the canvas), node templates |
| `@tectra-ng/diagram/model` | the document and its store without Angular: records, validation, transactions, undo and redo, controlled proposals, save checkpoints, JSON with migrations, geometry, the page scene and the interaction session |
| `@tectra-ng/diagram/palette` | symbol libraries and `<tx-diagram-palette>` |
| `@tectra-ng/diagram/editor` | editor parts on tectra components: `<tx-diagram-editor>`, toolbars, inspector, pages, layers, explorer, overview, context menu, persistence |
| `@tectra-ng/diagram/layout` | automatic layouts: `txDiagramLayout`, `<tx-diagram-layout-settings>` and everything of `layout-engine` |
| `@tectra-ng/diagram/export` | SVG, PNG, JPEG and print: a capture of the rendered canvas or a detached export of the model, and `<tx-diagram-output>` |
| `@tectra-ng/diagram/notation` | what the notations share: forms, single-transaction edits and `<tx-diagram-notation-inspector>` |
| `@tectra-ng/diagram/er` | entity-relationship models: entities with field rows, relationships with crow's feet |
| `@tectra-ng/diagram/uml` | UML class models: classifiers with members, six relationships with multiplicities |
| `@tectra-ng/diagram/bpmn` | BPMN 2.0 processes: tasks, events, gateways, subprocesses, data, flows in pools and lanes |
| `@tectra-ng/diagram/bpmn-xml` | BPMN 2.0 XML import and export with diagram interchange, a strict XML reader and `<tx-diagram-bpmn-xml>` |
| `@tectra-ng/diagram/activity` | UML activity diagrams: actions, control nodes, objects and pins, flows and exception handlers |
| `@tectra-ng/diagram/sequence` | UML sequence diagrams: lifelines, messages, executions and fragments, laid out on every edit |
| `@tectra-ng/diagram/layout-engine` | the layout algorithms, controller and executors without Angular, for workers and the server |

```html
<tx-diagram [value]="flow">
  <ng-template txDiagramNode="task" let-node>
    <div class="card">{{ node.data?.title }}</div>
  </ng-template>
  <tx-diagram-viewport label="Approval flow" autoFit style="height: 28rem" />
</tx-diagram>
```

## Inputs — tx-diagram
| Name | Description |
|---|---|
| value | The model (short input is completed). The diagram creates its own store; a new object reloads it with an empty history, edits never write back into this object — read them from `commit` |
| store | A store created with `createDiagramStore` instead of `value`; it is borrowed and never disposed by the diagram |
| pageId | Page to show; the first page by default |
| navigationOptions | Camera limits: `minZoom` (0.1), `maxZoom` (4), `fitMaxZoom`, `scrollBounds` |
| contentAvailability | Node types, symbols and extensions the application renders; other nodes show a placeholder and keep their data |
| editingOptions | Edit policy: `readOnly` (selection and navigation stay), `constraints` per record (`locked` with everything inside, `move`, `resize`, `rotate`, `delete`, `duplicate`, `labels`, `minWidth` … `maxHeight`, `aspectRatio`, `containment: 'inside'`); locked layers block their content |
| connectionOptions | Rules of connections, never saved: `allowDangling` (off), `allowSelfLoops`, `allowCycles`, `nodeTypes` (source type → target types), `nodeCapacities`, `occupiedPort` (`reject`, `detach`, `delete`), `requireApproval` with `onApprovalRequest`, `connectorDefaults` (an arrow at the target) |
| sceneOptions | Routing and path overrides, never saved: `routing` (`enabled` (on), `deferred`, `clearance` (10), `bendCost` (20), `crossingCost` (12), `separation` (8), `bridgeRadius` (5), `searchMargin` (100), `maxObstacles` (160), `maxStates` (16,000), `portSides`, `bus` with `direction`, `alignment`, `connectorIds`), `routes` (paths the application owns) and `connectorKinds` (path type overrides) |
| symbols | `DiagramSymbolRegistry` of the symbols that nodes of type `symbol` draw; a node whose symbol is neither registered nor embedded shows a placeholder |
| commands | Your own commands `{ id, label, shortcuts?, availability?, pressed?, run }`; an id that exists replaces the built-in while it is listed |
| commandShortcuts | Key overrides by command id: a list replaces the keys, `null` or `[]` turns them off (`Mod` is ⌘ on Apple systems, Ctrl elsewhere) |
| clipboardTransport | Where copy, cut and paste go instead of the system clipboard: `{ write(text), read() }`; a cut deletes only after `write` succeeds |
| connectionType | Two-way path of new connectors: `polyline` (default), `orthogonal`, `bezier`, `straight`; a change cancels a connection being drawn |
| aidOptions | Two-way snapping options: `snap` (on), `grid` (on), `gridSize` (20), `geometry` and `ports` targets, `tolerance` (6 screen px), `maxCandidates` (128, at most 512) |
| text | Overrides of the texts read by screen readers: `diagramLabel`, `diagramInstructions`, `diagramStatus`, `diagramSelected`, `diagramConnection`, `diagramFreePoint`, `diagramPort`, `diagramUnavailable`, `diagramResizeNw` … `diagramResizeSw`, `diagramRotate`, `diagramEditText` |

## Outputs — tx-diagram
| Name | Description |
|---|---|
| commit | Every committed change: `{ transactionId, origin, baseRevision, revision, model, patches }` |
| navigatePage | A page link was followed: `{ pageId, nodeId? }`; set `pageId` to show it, the canvas then reveals and focuses the node |

## Methods — tx-diagram
| Name | Description |
|---|---|
| activeStore() | The store in use |
| model() | The current model |
| activePageId() | The page shown |
| scene() | The resolved page: node boxes and transforms, ports, connector paths, visibility |
| session() | The interaction session: `panBy`, `zoomAt`, `zoomBy`, `fit(ids?, padding)`, `reveal(id)`, `frame(id)`, `select(ids, mode)`, `selectAll()`, `focus(id)`, `navigate(direction)`, `setTool(tool)`, `screenToWorld`, `worldToScreen` |
| interaction() | Camera, size, selection, focus, hover, tool and drawing tool as a signal |
| editor() | Policy-aware edits of the shown page: `edit(command, ids)`, `plan`, `availability(command, ids)`, `draw(spec, bounds)`, `editLabel(id, text)`; every call is one undo step |
| connections() | Connection editing: `create(source, target, type)`, `execute(command)` (`create`, `reconnect`, `path`, `decorate`, `adorn`, `port`, `composite`), `availability`, `begin` / `update` / `finish` / `cancel`, `resolve(requestId, accepted)`, `handles(id)`, `handleCommand`, `removeHandleCommand`, `convertCommand`, `resetCommand`, `endpointAt`, `getSnapshot`, `subscribe` |
| connection() | Connection state as a signal: `status` (`idle`, `preview`, `pending-approval`, `pending-store`, `committed`, `rejected`, `cancelled`, `stale`), `diagnostics`, `request`, `preview` |
| commandRegistry() | Commands of the canvas: `state(id)` (`available`, `reason`, `pressed`, `shortcuts`), `execute(id)`, `register(definition, replace)`, `match(key)`, `runShortcut(key)` |
| clipboard | `copy()`, `cut()`, `paste()` of the selection through `clipboardTransport` or the system clipboard, with an in-memory fallback |
| clipboardText() | Clipboard text of the selection, or `null` |
| pasteText(text) | Pastes clipboard text: new ids, references kept inside the content, each paste shifted by 24 more |
| removeCut(ids) | Deletes what was cut, once its copy is written |
| structure() | Structure editing: `execute(command)` / `availability(command)` for `group`, `ungroup`, `reparent` (keeps the world place, moves whole subgraphs across pages), `container`, `page-add` / `-update` / `-remove`, `layer-add` / `-update` / `-order` / `-remove` |
| swimlanes() | Swimlane editing: `create`, `update`, `lane-insert` / `-update` / `-order` / `-remove`, `phase-insert` / `-update` / `-order` / `-remove`, `remove`, `transfer`; content that would not fit is refused |
| followLink(nodeId) | Follows the page link of a node (emits `navigatePage`); returns whether it has one |
| nodeSymbols() | Symbol definitions of the symbol nodes, by node id (`null` when missing) |
| canvases | Signal: the `tx-diagram-viewport` components of this diagram, in the order they appeared |
| owns(element) | Whether a canvas element belongs to this diagram |
| invalidateMeasurements() | Measures node content again |
| insert(spec, at?) | Creates a node of `spec.type` at the centre of the visible area (or at a world point), selects and focuses it |

## Inputs — tx-diagram-viewport
| Name | Description |
|---|---|
| label | Accessible name of the canvas |
| autoFit | Fits the diagram once, when the canvas first gets a size |
| grid | Draws the 20-unit grid (on by default) |
| portHitRadius | Distance in canvas pixels within which a pointer takes a port (22); `0` turns it off |
| virtualization | Mounted views: `true` (default: 160 nodes, 300 connectors, overscan 160, hysteresis 96, overview below zoom 0.35), `false`, or your own numbers; the rest is drawn as one light SVG and selection, focus, hover and edits stay mounted |
| measureNodes | Nodes that take their size from their content: `true` for all, or a list of types |
| edgeLayer | Paint order of connectors: `below` (behind the bodies of their container's children, default), `endpoint` (above their own ends) or `above` (over every body of the layer) |
| dt | Design tokens of this canvas |
| pt | Classes and styles of the parts: `root`, `grid`, `world`, `node`, `connector`, `status` |
| ptOptions | Merge options of `pt` |
| unstyled | Drops the kit styles, keeps layout and behaviour |

## Inputs — tx-diagram-node-content
| Name | Description |
|---|---|
| align | `center` (default) stacks the content in the middle of the node, `start` from the top |

## Inputs — txDiagramField
| Name | Description |
|---|---|
| txDiagramField | Key of the node's `data` the native `input` / `textarea` edits; saved on blur or Enter (in an input) as one undo step, Escape restores the saved value |
| readonly | Shows the value without saving changes |

## Inputs — txDiagramNodeComponent
| Name | Description |
|---|---|
| txDiagramNodeComponent | Component that renders the nodes of `nodeType`; it injects `TX_DIAGRAM_NODE` (`node`, `geometry`, `selected`, `zoom` signals). It wins over a template of the same type |
| nodeType | Node type; without it the component renders every node that has nothing of its own |

## Inputs — tx-diagram-symbol
| Name | Description |
|---|---|
| symbol | The symbol definition to draw, scaled to the box of the element |

## Inputs — txDiagramCommand
| Name | Description |
|---|---|
| txDiagramCommand | Id of the command the button runs; a native button is disabled while it cannot run, the reason shows as its title, tools get `aria-pressed`. With `txButton`, bind `[disabled]="!command.available()"` through `#command="txDiagramCommand"` |
| txDiagramCommandFor | The diagram, for a button outside `tx-diagram` |

## Inputs — txDiagramPort
| Name | Description |
|---|---|
| txDiagramPort | Id of the port this element controls: its centre becomes the port anchor, a press or Enter / Space starts or ends a connection there, and it gets the name "Connect port … on …" |

## Slots
| Name | Description |
|---|---|
| txDiagramNodePorts | `<ng-template txDiagramNodePorts="type" let-node let-active="active">` — your own port controls for a node type, drawn over the node instead of the port dots |
| txDiagramNode | `<ng-template txDiagramNode="type" let-node let-geometry="geometry" let-selected="selected" let-zoom="zoom">` — content of the nodes of a type; without a type, of every node that has no template of its own |
| txDiagramNodeHeader | Header region of `tx-diagram-node-content` |
| txDiagramNodeFooter | Footer region of `tx-diagram-node-content` |

## Keyboard
| Key | Action |
|---|---|
| Enter | Moves the focus into the diagram (the first item) |
| Arrow keys | Move the focus to the nearest item in that direction |
| Space | Selects the focused item |
| Shift + Space | Adds the focused item to the selection or takes it out |
| Ctrl / ⌘ + A | Selects everything on the page |
| + / − | Zoom in / out at the centre |
| Home | Fits the whole diagram |
| End | Fits the selection |
| Page Up / Page Down | Scrolls the canvas up / down |
| Escape | Cancels the gesture in progress, or leaves the focus |
| Space + drag | Pans while Space is held (with nothing focused) |
| Alt + arrow keys | Moves the selection by 1 unit (Shift: 10) |
| Delete / Backspace | Deletes the selection |
| Ctrl / ⌘ + D | Duplicates the selection |
| Ctrl / ⌘ + C, X, V | Copies, cuts and pastes the selection (each paste lands 24 further) |
| Ctrl / ⌘ + Z, Ctrl / ⌘ + Shift + Z, Ctrl / ⌘ + Y | Undo / redo |
| Alt + R | Turns the selection by 15° (Shift: back) |
| Ctrl / ⌘ + ] / [ | Brings the selection forward / sends it backward; with } / { to the front / back |
| V / H | Select tool / Pan tool |
| Arrow keys on a lane divider | Resizes the lane by 5 units (Shift: 20) |
| Arrow keys on a lane grip | Moves the lane one place |
| F2 / Enter on a focused item | Edits its text in place (Enter saves, Shift + Enter adds a line, Escape cancels) |
| Enter / Space on a handle | Resizes by 10% from that corner, or turns by 15° |
| Enter with a drawing tool | Places a node of the default size in the middle of the visible area |
| C | Turns the Connect tool on or off |
| Enter with the Connect tool | Starts a connection at the focused node; arrows pick the target, Enter ends it, Escape cancels |
| Enter / Space on a port button | Starts a connection at that port, or ends the one in progress there |
| Arrow keys on a connector handle | Moves a bend, a segment or a curve control by 1 unit (Shift: 10) |
| Delete / Backspace on a bend | Removes the bend |
| Enter / Space on an end handle | Starts moving that end; Enter on a node or a port button ends it |
| Enter / Space on a plus handle | Adds a bend there |

Forced colours (Windows high contrast): shapes, lines, labels, selection and focus switch to the system colours.

Pointer: click selects, Shift / Ctrl / ⌘ + click toggles, dragging on empty canvas draws a selection rectangle (touch pans instead), the middle button or the Pan tool pans, the wheel pans and Ctrl / ⌘ + wheel or a pinch zooms at the pointer. Dragging a selected item moves the selection (snapping to the grid and to other items, with guides), a corner handle resizes it (Shift keeps the ratio), the round handle turns it (Shift steps by 15°), a double-click edits its text; with a drawing tool, dragging draws a node and a click places one of the default size.

## Constants
| Name | Description |
|---|---|
| TX_DIAGRAM_NODE | Injection token of the node a component or a field is rendered in |
