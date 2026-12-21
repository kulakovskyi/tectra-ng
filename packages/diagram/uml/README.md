# Diagram UML class notation

`@tectra-ng/diagram/uml` — UML class models: classes, abstract classes, interfaces and enumerations with attributes, operations and literals, and six relationships with multiplicities.

```ts
import { DiagramUmlEditor, createDiagramUmlModule, createDiagramUmlNotation } from '@tectra-ng/diagram/uml';
```

## Functions
| Name | Description |
|---|---|
| createDiagramUmlModule() | The rules for `notationModules`: valid classifiers and members, relationships between classifiers, generalization within classes or within interfaces, realization towards an interface; warnings for missing names, attributes of interfaces, enumerations without literals, repeated member names and abstract operations of concrete classes |
| createDiagramUmlNotation() | The notation for `tx-diagram-notation-inspector` |
| createDiagramUmlClassifier(input) | The node of a classifier, sized to its rows |
| createDiagramUmlRelationship(input) | The connector of a relationship: hollow or filled diamond, hollow triangle, open arrow, dashed for realization and dependency |
| readDiagramUmlClassifier(node) | The classifier data of a node, or `null` |
| readDiagramUmlRelationship(connector) | The relationship data of a connector, or `null` |
| diagramUmlAttributeText(attribute) | `+ name: Type = default` |
| diagramUmlOperationText(operation) | `+ name(parameters): Type` |

## Classes
| Name | Description |
|---|---|
| new DiagramUmlEditor(store) | `addClassifier`, `updateClassifier`, `addMember`, `updateMember`, `moveMember`, `removeMember`, `connect`, `updateRelationship`; every call is one undo step |

## Constants
| Name | Description |
|---|---|
| DIAGRAM_UML_MODULE | `uml-class`, the module id |
| DIAGRAM_UML_CLASSIFIER | `uml-classifier`, the node type of classifiers |

## Accessibility

Classifiers live on the diagram canvas, so they get its keyboard map and names; attributes and operations are part of the node's text. `tx-diagram-notation-inspector` is a labelled group of kit fields and announces its warnings politely.
