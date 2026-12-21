# Diagram editor parts

`@tectra-ng/diagram/editor` — a diagram editor made of kit components: a shell with toolbar, utilities, status and two sidebars around the canvas, and parts that work on the `tx-diagram` they sit in (or the one in `for`): tools, zoom, command groups, path chooser, view toggles, inspector, pages, layers, explorer, overview, selection actions, context menu, tooltip, user handle, swimlane properties and persistence. Every text comes from the tectra locale.

```ts
import { TxDiagramEditor, TxDiagramInspector, TxDiagramTools, TxDiagramZoomControls } from '@tectra-ng/diagram/editor';
```

Put `<tx-diagram-editor>` inside `<tx-diagram>`, with the regions (`txDiagramEditorToolbar`, `txDiagramEditorStart`, `txDiagramEditorEnd`, `txDiagramEditorStatus`, the viewport) as its direct children:

```html
<tx-diagram [value]="model">
  <tx-diagram-editor>
    <div txDiagramEditorToolbar><tx-diagram-tools /></div>
    <div txDiagramEditorEnd><tx-diagram-inspector /></div>
    <tx-diagram-viewport label="Process" />
  </tx-diagram-editor>
</tx-diagram>
```

## Inputs — tx-diagram-editor
| Name | Description |
|---|---|
| dir | Direction of the regions: `ltr` (default), `rtl` or `auto`; the canvas world is never mirrored |
| density | `comfortable` (default) or `compact` |
| startOpen | Two-way: the start sidebar is shown (default on) |
| endOpen | Two-way: the end sidebar is shown (default on) |
| fullScreen | Two-way: the editor fills the screen and keeps the focus inside; Escape leaves |
| startToggle | Shows the button that toggles the start sidebar (default on) |
| endToggle | Shows the button that toggles the end sidebar (default on) |
| fullScreenToggle | Shows the full screen button (default on) |

## Methods — tx-diagram-editor
| Name | Description |
|---|---|
| escape() | Leaves full screen |

## Slots
| Name | Description |
|---|---|
| txDiagramEditorToolbar | Attribute on the toolbar content |
| txDiagramEditorUtilities | Attribute on a second row under the toolbar |
| txDiagramEditorStart | Attribute on the start sidebar content |
| txDiagramEditorEnd | Attribute on the end sidebar content |
| txDiagramEditorStatus | Attribute on the status row content |

## Inputs
| Name | Description |
|---|---|
| for | The diagram the part works on; the enclosing `tx-diagram` by default |

## Inputs — tx-diagram-tools
| Name | Description |
|---|---|
| for | The diagram; the enclosing `tx-diagram` by default |
| drawing | Drawing choices `{ label, spec }` after Select, Pan and Connect |
| connect | Shows the Connect tool (default on) |

## Inputs — tx-diagram-command-group
| Name | Description |
|---|---|
| for | The diagram; the enclosing `tx-diagram` by default |
| commandIds | Commands of the group, `['undo', 'redo']` by default |
| label | Accessible name of the group |

## Inputs — tx-diagram-selection-actions
| Name | Description |
|---|---|
| for | The diagram; the enclosing `tx-diagram` by default |
| commandIds | Commands shown above the selection, `['duplicate', 'delete']` by default |

## Inputs — tx-diagram-context-menu
| Name | Description |
|---|---|
| for | The diagram; the enclosing `tx-diagram` by default |
| commandIds | Commands of the right-click menu of the canvas it sits in |
| label | Accessible name of the menu |

## Inputs — tx-diagram-tooltip
| Name | Description |
|---|---|
| for | The diagram; the enclosing `tx-diagram` by default |
| delay | Milliseconds before it shows (500) |
| text | Text for a record id; `data.description` or the name by default |

## Inputs — tx-diagram-user-handle
| Name | Description |
|---|---|
| for | The diagram; the enclosing `tx-diagram` by default |
| commandId | Command the button runs |
| nodeId | Node it sits next to; the first selected node by default |
| offset | Offset from the top right corner of the node in canvas pixels, `{ x: 0, y: -12 }` |
| icon | Icon; the icon of the command by default |
| label | Accessible name; the label of the command by default |

## Inputs — tx-diagram-pages
| Name | Description |
|---|---|
| for | The diagram; the enclosing `tx-diagram` by default |
| page | Two-way page id; bind it to `pageId` of the diagram |

## Inputs — tx-diagram-swimlane-properties
| Name | Description |
|---|---|
| for | The diagram; the enclosing `tx-diagram` by default |
| maxSize | Largest lane size offered (2000) |

## Inputs — tx-diagram-persistence
| Name | Description |
|---|---|
| for | The diagram; the enclosing `tx-diagram` by default |
| fileName | Name of the downloaded file, `diagram.json` |
| download | Downloads the file on save (default on) |

## Outputs — tx-diagram-persistence
| Name | Description |
|---|---|
| saved | The JSON text that was saved |

## Methods — tx-diagram-persistence
| Name | Description |
|---|---|
| save() | Serializes the model, emits `saved`, downloads it and marks the store saved; returns the text |
| open(file) | Reads a JSON file into the diagram |
| load(text) | Replaces the model with diagram JSON as one undoable change |

## Inputs — tx-diagram-inspector
| Name | Description |
|---|---|
| for | The diagram; the enclosing `tx-diagram` by default |

## Methods — tx-diagram-inspector
| Name | Description |
|---|---|
| setText(ownerId, labelId, text) | Changes the text of a node or connector |
| setTransform(node, key, value) | Sets `x`, `y`, `width`, `height` or `rotation` of a node |
| convert(id, type) / mark(id, end, kind) / dash(connector, value) / reset(id) | Path type, end markers, dash and manual path of a connector |

## Functions
| Name | Description |
|---|---|
| injectDiagramTarget(target) | In a part of your own: the diagram of its `for` input, else the enclosing `tx-diagram` |
| diagramEditorCount(template, count) | Formats a `{count}` message |

## Constants
| Name | Description |
|---|---|
| TX_DIAGRAM_COMMAND_ICONS | Icons of the built-in commands by id |

## Keyboard
| Key | Action |
|---|---|
| Escape | Leaves full screen |
| Shift + F10 / Context menu key | Opens `tx-diagram-context-menu` at the focused canvas |
| Arrow keys on the overview | Move the visible area by a tenth |
| Enter / Space on the overview | Fits the diagram |
