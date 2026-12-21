---
category: Diagram
source: packages/diagram/activity
package: @tectra-ng/diagram/activity
import: DiagramActivityEditor
examples: checkout
---
# Activity diagram

UML activity diagrams: actions, events, decisions, forks and joins, object nodes with pins, and control, object and exception flows.

- **Rules** — `createDiagramActivityModule()` rejects edges UML does not allow.
- **Edits and inspector** — `DiagramActivityEditor` makes each change one undo step; `tx-diagram-notation-inspector` edits the selection and lists warnings.

Part of `@tectra-ng/diagram`.
