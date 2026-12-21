---
category: Diagram
source: packages/diagram/uml
package: @tectra-ng/diagram/uml
import: DiagramUmlEditor
examples: class-model
---
# UML class diagram

UML class models on the diagram canvas: classes, abstract classes, interfaces and enumerations with attributes, operations and literals, and the six relationships — association, aggregation, composition, generalization, realization and dependency — with multiplicities near their ends.

- **Rules.** `createDiagramUmlModule()` in `notationModules` rejects malformed members, relationships to anything but classifiers, a generalization across classes and interfaces, and a realization that does not end at an interface.
- **Edits.** `DiagramUmlEditor` adds classifiers and members, changes and moves members and connects classifiers; every call is one undo step and resizes the classifier to its rows.
- **Inspector.** `tx-diagram-notation-inspector` with `createDiagramUmlNotation()` edits the selected classifier or relationship and lists its completeness warnings.

Part of `@tectra-ng/diagram` (`npm install @tectra-ng/diagram`) — its own package, `tectra-ng` does not include it yet.
