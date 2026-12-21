---
category: Diagram
source: packages/diagram/er
package: @tectra-ng/diagram/er
import: DiagramErEditor
examples: schema
---
# ER diagram

Entity-relationship models on the diagram canvas. An entity is a node with a heading and one row per field; every row has a port at each end, so a relationship can run from field to field. Relationships draw crow's feet with their cardinalities, solid when identifying and dashed otherwise.

- **Rules.** `createDiagramErModule()` goes into the store's `notationModules`: a change that breaks the notation — a field without an id, a relationship to something that is not an entity, a field binding to a field that is gone — is rejected.
- **Edits.** `DiagramErEditor` renames entities, adds, changes, moves and removes fields and connects entities; every call is one undo step, and a removed field releases the relationships bound to it.
- **Inspector.** `tx-diagram-notation-inspector` with `createDiagramErNotation()` edits the selected entity or relationship and lists its completeness warnings: no primary key, a field without a type, a relationship not bound to fields.

Part of `@tectra-ng/diagram` (`npm install @tectra-ng/diagram`) — its own package, `tectra-ng` does not include it yet.
