---
category: Diagram
source: packages/diagram/uml
package: @tectra-ng/diagram/uml
import: DiagramUmlEditor
examples: class-model
---
# UML class diagram

UML class models: classes, interfaces and enums with attributes and operations, and the six relationships with multiplicities.

- **Rules** — `createDiagramUmlModule()` rejects malformed members and relationships.
- **Edits and inspector** — `DiagramUmlEditor` makes each change one undo step and fits the class to its rows; `tx-diagram-notation-inspector` edits the selection.

Part of `@tectra-ng/diagram`.
