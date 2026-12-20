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
| text | Overrides of the texts read by screen readers: `diagramLabel`, `diagramInstructions`, `diagramStatus`, `diagramSelected`, `diagramConnection`, `diagramFreePoint`, `diagramPort`, `diagramUnavailable` |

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
| interaction() | Camera, size, selection, focus, hover and tool as a signal |

## Inputs — tx-diagram-viewport
| Name | Description |
|---|---|
| label | Accessible name of the canvas |
| autoFit | Fits the diagram once, when the canvas first gets a size |
| grid | Draws the 20-unit grid (on by default) |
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

## Slots
| Name | Description |
|---|---|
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

Pointer: click selects, Shift / Ctrl / ⌘ + click toggles, dragging on empty canvas draws a selection rectangle (touch pans instead), the middle button or the Pan tool pans, the wheel pans and Ctrl / ⌘ + wheel or a pinch zooms at the pointer.

## Constants
| Name | Description |
|---|---|
| TX_DIAGRAM_NODE | Injection token of the node a component or a field is rendered in |
