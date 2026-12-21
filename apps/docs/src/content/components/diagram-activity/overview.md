---
category: Diagram
source: packages/diagram/activity
package: @tectra-ng/diagram/activity
import: DiagramActivityEditor
examples: checkout
---
# Activity diagram

UML activity diagrams on the diagram canvas: actions (and calls of other activities), accept and send events, initial and final nodes, flow finals, decisions and merges, forks and joins, object nodes with types and states, pins on actions, structured, loop, conditional and expansion nodes, notes, and control flows, object flows and exception handlers with guards and weights.

- **Rules.** `createDiagramActivityModule()` in `notationModules` keeps edges between activity nodes, nothing into an initial node or out of a final node, pins on actions, exception handlers between actions and object flows at an object node or a pin.
- **Edits.** `DiagramActivityEditor` adds nodes and pins, changes them and connects them; every call is one undo step.
- **Inspector.** `tx-diagram-notation-inspector` with `createDiagramActivityNotation()` edits the selected node or edge and lists completeness warnings: unnamed nodes, nodes nothing reaches or that lead nowhere, a decision or fork with one way out, an activity without an initial node.

Part of `@tectra-ng/diagram` (`npm install @tectra-ng/diagram`) — its own package, `tectra-ng` does not include it yet.
