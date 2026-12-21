---
category: Diagram
source: packages/diagram/er
package: @tectra-ng/diagram/er
import: DiagramErEditor
examples: schema
---
# ER diagram

Entity-relationship models: entities with a row per field and a port on every row, and crow's-foot relationships from field to field.

- **Rules** — `createDiagramErModule()` rejects broken fields and relationships.
- **Edits and inspector** — `DiagramErEditor` makes each change one undo step; `tx-diagram-notation-inspector` edits the selection and lists warnings.

Part of `@tectra-ng/diagram`.
