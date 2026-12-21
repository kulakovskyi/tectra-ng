# Diagram sequence notation

`@tectra-ng/diagram/sequence` — UML sequence diagrams: participants with lifelines, seven sorts of messages, execution bars and combined fragments with guarded operands. Every edit lays the page out again in the same undo step.

```ts
import { DiagramSequenceEditor, createDiagramSequenceModule, createDiagramSequenceNotation } from '@tectra-ng/diagram/sequence';
```

## Functions
| Name | Description |
|---|---|
| createDiagramSequenceModule() | The rules for `notationModules`: valid participants, messages between lifelines (found and lost at a point) listed once in the page order, executions on a lifeline between messages in order, fragments covering participants with operands of listed messages in order; completeness warnings for unnamed participants, messages without text, alt, opt and loop operands without guards and an alt with one operand |
| createDiagramSequenceNotation() | The notation for `tx-diagram-notation-inspector` |
| layoutDiagramSequence(model, pageId) | The commands that lay a page out: message rows, lifelines from creation to deletion, ports, execution bars and fragment frames |
| readDiagramSequenceParticipant(node) | The participant data of a node, or `null` |
| readDiagramSequenceMessage(connector) | The message data of a connector, or `null` |
| readDiagramSequenceExecution(node) | The execution data of a node, or `null` |
| readDiagramSequenceFragment(node) | The fragment data of a node, or `null` |
| readDiagramSequencePage(page) | The message order of a page, or `null` |

## Classes
| Name | Description |
|---|---|
| new DiagramSequenceEditor(store, pageId?) | `addParticipant`, `addMessage` (at an index of the order), `updateMessage`, `moveMessage`, `removeMessage` (with the executions and operands that need it), `addExecution`, `addFragment`, `update`; every call is one undo step |

## Constants
| Name | Description |
|---|---|
| DIAGRAM_SEQUENCE_MODULE | `uml-sequence`, the module id |
| DIAGRAM_SEQUENCE_LAYOUT | `{ head: 44, top: 88, step: 44, tail: 40, width: 120, gap: 60, bar: 12, margin: 24 }`, layout sizes |

## Accessibility

Participants and messages live on the diagram canvas, so they get its keyboard map and names; the participant glyphs are drawing only. Moving a message lays the page out again in one undo step. `tx-diagram-notation-inspector` is a labelled group of kit fields and announces its warnings politely.
