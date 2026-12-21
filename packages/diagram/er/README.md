# Diagram ER notation

`@tectra-ng/diagram/er` — entity-relationship models: entities with field rows and a port at each end of every row, relationships with crow's feet, identifying or not.

```ts
import { DiagramErEditor, createDiagramErModule, createDiagramErNotation } from '@tectra-ng/diagram/er';
```

## Functions
| Name | Description |
|---|---|
| createDiagramErModule() | The rules to put in `notationModules` of the store: entity and relationship data, ends on entities, field bindings that exist; warnings for entities without a name, fields or a primary key, fields without a type and relationships not bound to fields |
| createDiagramErNotation() | The notation for `tx-diagram-notation-inspector`: forms of entities (name, fields with name, type, key and nullable) and relationships (name, identifying, cardinalities, bound fields) |
| createDiagramErEntity(input) | The node of an entity, sized to its fields |
| createDiagramErRelationship(input) | The connector of a relationship |
| readDiagramErEntity(node) | The entity data of a node, or `null` |
| readDiagramErRelationship(connector) | The relationship data of a connector, or `null` |
| diagramErFieldPort(entity, field, side) | Port id of a field at the `left` or `right` end of its row |

## Classes
| Name | Description |
|---|---|
| new DiagramErEditor(store) | `addEntity`, `renameEntity`, `addField`, `updateField`, `moveField`, `removeField` (releases relationships bound to the field), `connect`, `updateRelationship`; every call is one undo step |

## Constants
| Name | Description |
|---|---|
| DIAGRAM_ER_MODULE | `er`, the module id |
| DIAGRAM_ER_ENTITY | `er-entity`, the node type of entities |

## Accessibility

Entities live on the diagram canvas, so they get its keyboard map and names; field rows are part of the node's text. `tx-diagram-notation-inspector` is a labelled group of kit fields and announces its warnings politely.
