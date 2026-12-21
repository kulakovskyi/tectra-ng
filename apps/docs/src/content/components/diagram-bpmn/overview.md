---
category: Diagram
source: packages/diagram/bpmn
package: @tectra-ng/diagram/bpmn
import: DiagramBpmnEditor
examples: order-process, xml
---
# BPMN diagram

BPMN 2.0 process models on the diagram canvas: tasks of every type, subprocesses (collapsed, expanded, event and transaction), call activities, loop and compensation markers, start, intermediate, end and boundary events with twelve triggers, five gateways, data objects and stores, text annotations and groups, inside pools and lanes. Every glyph is our own drawing, embedded in the node, so the canvas and every export show it without registering anything.

- **Rules.** `createDiagramBpmnModule()` in `notationModules` keeps sequence flows between flow nodes of one pool, never into a start event or out of an end event; message flows between pools; boundary events on activities; associations to annotations and data associations to data.
- **Edits.** `DiagramBpmnEditor` adds elements and boundary events, changes them and connects them; every call is one undo step and redraws the element.
- **Inspector.** `tx-diagram-notation-inspector` with `createDiagramBpmnNotation()` edits the selected element or flow and lists completeness warnings: unnamed activities, unconnected elements, a gateway that neither splits nor joins, conditions without a default flow, a process without a start event.

- **XML.** `@tectra-ng/diagram/bpmn-xml` writes and reads BPMN 2.0 XML with diagram interchange, so models move to and from other BPMN tools; `tx-diagram-bpmn-xml` previews an import and replaces the diagram on accept as one undo step.

Part of `@tectra-ng/diagram` (`npm install @tectra-ng/diagram`) — its own package, `tectra-ng` does not include it yet.
