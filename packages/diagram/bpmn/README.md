# Diagram BPMN notation

`@tectra-ng/diagram/bpmn` — BPMN 2.0 process models: tasks, subprocesses, call activities, events, gateways, data, annotations and groups in pools and lanes, with sequence, message, association and data flows. Every element carries its own glyphs as an embedded symbol.

```ts
import { DiagramBpmnEditor, createDiagramBpmnModule, createDiagramBpmnNotation } from '@tectra-ng/diagram/bpmn';
```

## Functions
| Name | Description |
|---|---|
| createDiagramBpmnModule() | The rules for `notationModules`: valid elements and flows, sequence flows between flow nodes of one pool (never into a start or boundary event, never out of an end event), message flows between pools, boundary events on activities, associations to annotations, data associations between data and activities; completeness warnings for unnamed activities, unconnected elements, gateways that neither split nor joins, conditions without a default flow and a process without a start event |
| createDiagramBpmnNotation() | The notation for `tx-diagram-notation-inspector` |
| createDiagramBpmnElement(input) | The node of an element at its default size (or `width` / `height`) with its label inside or below |
| createDiagramBpmnFlow(input) | The connector of a flow with its markers: default slash, conditional diamond, message circle and hollow arrow, dotted associations |
| diagramBpmnGraphics(element, width, height) | The symbol graphics of an element: task type glyphs, event borders and twelve triggers, gateway markers, loop, collapse and compensation markers |
| readDiagramBpmnElement(node) | The element data of a node, or `null` |
| readDiagramBpmnFlow(connector) | The flow data of a connector, or `null` |

## Classes
| Name | Description |
|---|---|
| new DiagramBpmnEditor(store) | `add` (inside a lane or expanded subprocess with `parentId`), `addBoundaryEvent`, `update` (redraws the element, resizes a subprocess that expands or collapses), `connect`, `updateFlow`; every call is one undo step |

## Constants
| Name | Description |
|---|---|
| DIAGRAM_BPMN_MODULE | `bpmn`, the module id |
| DIAGRAM_BPMN_SIZES | Default sizes: task 120 × 80, event 36, gateway 50, expanded subprocess 360 × 200 … |

## Accessibility

BPMN elements live on the diagram canvas, so they get its keyboard map and names: every element is read by its name, and the task and event glyphs are drawing only. `tx-diagram-notation-inspector` is a labelled group of kit fields and announces its warnings politely.
