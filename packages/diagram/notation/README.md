# Diagram notation tools

`@tectra-ng/diagram/notation` — what every notation of the diagram (ER, UML class, sequence, BPMN, activity) shares: the form an inspector edits, single-transaction edits and `tx-diagram-notation-inspector`. The rules themselves live in the model (`DiagramNotationModule`, `notationModules` of the store), the notations in their own entry points.

```ts
import { TxDiagramNotationInspector } from '@tectra-ng/diagram/notation';
```

## Inputs — tx-diagram-notation-inspector
| Name | Description |
|---|---|
| for | The diagram; the `tx-diagram` it sits in by default |
| notation | The notation definition, for example `createDiagramErNotation()` |
| recordId | The record to edit; the first selected record by default |

## Methods — tx-diagram-notation-inspector
| Name | Description |
|---|---|
| change(path, value) | Changes one field: `[key]` or `[list, itemId, key]` |
| add(list) | Adds a row to a list field |
| remove(list, item) | Removes a row of a list field |
| move(list, item, offset) | Moves a row of a list field |
| form | Signal: the form of the record, or `null` |
| message | Signal: why the last edit was rejected |

## Functions
| Name | Description |
|---|---|
| commitDiagramNotationEdit(store, commands, createdIds?) | Commits the commands of an edit as one user transaction and reports `committed`, `pending`, `noop` or `rejected` with the reason |
| rejectDiagramNotationEdit(message) | A rejected edit with its reason |
| freeDiagramNotationId(taken, prefix) | An id not used yet: `prefix`, `prefix-2` … |
| glyphPath(points, closed, kind?, width?) | A symbol path through points |
| glyphCircle(cx, cy, r, kind?, width?, dash?) | A symbol circle |
| glyphRect(x, y, width, height, kind?, radius?, stroke?, dash?) | A symbol rectangle |
| createDiagramNotationSymbolNode(input) | A node drawn by its own embedded symbol, with notation data and a label inside, below or at the top |

## Constants
| Name | Description |
|---|---|
| DIAGRAM_GLYPHS | Ready glyphs drawn in a box: envelope, clock, lightning, triangle, chevron, page, rewind, arrow, pentagon, cross, plus, asterisk, ring, gear, person, hand, table, wave, bars, lines, loop, plus box, document, cylinder |
