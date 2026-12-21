---
category: Diagram
source: packages/diagram/bpmn
package: @tectra-ng/diagram/bpmn
import: DiagramBpmnEditor
examples: order-process, xml
---
# BPMN diagram

BPMN 2.0 processes: tasks, subprocesses, events, gateways, data and annotations inside pools and lanes — with every glyph drawn into the node.

- **Rules** — `createDiagramBpmnModule()` rejects flows BPMN does not allow.
- **Edits and inspector** — `DiagramBpmnEditor` makes each change one undo step; `tx-diagram-notation-inspector` edits the selection and lists warnings.
- **XML** — `@tectra-ng/diagram/bpmn-xml` reads and writes BPMN 2.0 XML for other BPMN tools.

Part of `@tectra-ng/diagram`.
