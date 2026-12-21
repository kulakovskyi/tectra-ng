---
category: Diagram
source: packages/diagram/sequence
package: @tectra-ng/diagram/sequence
import: DiagramSequenceEditor
examples: sign-in
---
# Sequence diagram

UML sequence diagrams on the diagram canvas: participants, actors, boundaries, controls, entities and databases with their lifelines; synchronous, asynchronous, reply, create, delete, found and lost messages; execution bars; and combined fragments — alt, opt, loop, par, break, critical, neg, assert, strict, seq, ignore and consider — with guarded operands.

- **Layout.** The page keeps the order of messages; every edit lays the page out again in the same undo step: message rows, lifeline lengths, execution bars, fragment frames, a lifeline that starts at its create message and ends with a cross at its delete message.
- **Rules.** `createDiagramSequenceModule()` in `notationModules` keeps messages between lifelines (found and lost messages at a point), every message once in the page order, executions on a lifeline from one message to a later one, and fragment operands around listed messages in order.
- **Inspector.** `tx-diagram-notation-inspector` with `createDiagramSequenceNotation()` edits the selected participant, message or fragment and lists completeness warnings.

Part of `@tectra-ng/diagram` (`npm install @tectra-ng/diagram`) — its own package, `tectra-ng` does not include it yet.
