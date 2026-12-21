# Diagram activity notation

`@tectra-ng/diagram/activity` — UML activity diagrams: actions, accept and send events, initial, final and flow final nodes, decisions, merges, forks and joins, object nodes, pins, structured nodes and notes, with control flows, object flows and exception handlers.

```ts
import { DiagramActivityEditor, createDiagramActivityModule, createDiagramActivityNotation } from '@tectra-ng/diagram/activity';
```

## Functions
| Name | Description |
|---|---|
| createDiagramActivityModule() | The rules for `notationModules`: valid nodes and edges, nothing into an initial node or out of a final node, pins on actions, exception handlers between actions, object flows at an object node or pin, notes outside the flow; completeness warnings for unnamed nodes, nodes nothing reaches or that lead nowhere, decisions and forks with one way out, merges and joins with one way in, an activity without an initial node |
| createDiagramActivityNotation() | The notation for `tx-diagram-notation-inspector` |
| createDiagramActivityNode(input) | The node of an activity element |
| createDiagramActivityEdge(input) | The connector of an edge with its guard and weight; object flows dashed, exception handlers with a lightning mark |
| diagramActivityGraphics(node, width, height) | The symbol graphics of a node |
| readDiagramActivityNode(node) | The node data of a record, or `null` |
| readDiagramActivityEdge(connector) | The edge data of a connector, or `null` |

## Classes
| Name | Description |
|---|---|
| new DiagramActivityEditor(store) | `add`, `addPin`, `update`, `connect`, `updateEdge`; every call is one undo step |

## Constants
| Name | Description |
|---|---|
| DIAGRAM_ACTIVITY_MODULE | `uml-activity`, the module id |

## Accessibility

Activity nodes and edges live on the diagram canvas, so they get its keyboard map and names: every node is read by its name, and the glyphs are drawing only. `tx-diagram-notation-inspector` is a labelled group of kit fields and announces its warnings politely.
