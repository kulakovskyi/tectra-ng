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
| connectionType | Two-way path of new connectors: `polyline` (default), `orthogonal`, `bezier`, `straight`; a change cancels a connection being drawn |
| aidOptions | Two-way snapping options: `snap` (on), `grid` (on), `gridSize` (20), `geometry` and `ports` targets, `tolerance` (6 screen px), `maxCandidates` (128, at most 512) |
| text | Overrides of the texts read by screen readers: `diagramLabel`, `diagramInstructions`, `diagramStatus`, `diagramSelected`, `diagramConnection`, `diagramFreePoint`, `diagramPort`, `diagramUnavailable`, `diagramResizeNw` … `diagramResizeSw`, `diagramRotate`, `diagramEditText` |

## Outputs — tx-diagram
| Name | Description |
|---|---|
| commit | Every committed change: `{ transactionId, origin, baseRevision, revision, model, patches }` |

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
| insert(spec, at?) | Creates a node of `spec.type` at the centre of the visible area (or at a world point), selects and focuses it |

## Inputs — tx-diagram-viewport
| Name | Description |
|---|---|
| label | Accessible name of the canvas |
| autoFit | Fits the diagram once, when the canvas first gets a size |
| grid | Draws the 20-unit grid (on by default) |
| portHitRadius | Distance in canvas pixels within which a pointer takes a port (22); `0` turns it off |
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
| Ctrl / ⌘ + Z, Ctrl / ⌘ + Shift + Z, Ctrl + Y | Undo / redo |
| Alt + R | Turns the selection by 15° (Shift: back) |
| F2 / Enter on a focused item | Edits its text in place (Enter saves, Shift + Enter adds a line, Escape cancels) |
| Enter / Space on a handle | Resizes by 10% from that corner, or turns by 15° |
| C | Turns the Connect tool on or off |
| Enter with the Connect tool | Starts a connection at the focused node; arrows pick the target, Enter ends it, Escape cancels |
| Enter / Space on a port button | Starts a connection at that port, or ends the one in progress there |
| Arrow keys on a connector handle | Moves a bend, a segment or a curve control by 1 unit (Shift: 10) |
| Delete / Backspace on a bend | Removes the bend |
| Enter / Space on an end handle | Starts moving that end; Enter on a node or a port button ends it |
| Enter / Space on a plus handle | Adds a bend there |

Pointer: click selects, Shift / Ctrl / ⌘ + click toggles, dragging on empty canvas draws a selection rectangle (touch pans instead), the middle button or the Pan tool pans, the wheel pans and Ctrl / ⌘ + wheel or a pinch zooms at the pointer. Dragging a selected item moves the selection (snapping to the grid and to other items, with guides), a corner handle resizes it (Shift keeps the ratio), the round handle turns it (Shift steps by 15°), a double-click edits its text; with a drawing tool, dragging draws a node and a click places one of the default size.

## Constants
| Name | Description |
|---|---|
| TX_DIAGRAM_NODE | Injection token of the node a component or a field is rendered in |
