---
category: Diagram
source: packages/diagram/model
package: @tectra-ng/diagram/model
import: createDiagramStore
examples: transactions, short-input, scene, controlled-store, save-and-load, data-binding, persistence-controller
---
# Diagram model and store

The document behind every diagram and the store that changes it: pages, layers, nodes and connectors as plain JSON, atomic transactions with undo and redo, proposals the host accepts or rejects, save checkpoints and a JSON codec with migrations. It has no Angular inside, so it runs on the server and in workers too.

Part of `@tectra-ng/diagram` (`npm install @tectra-ng/diagram`) — its own package, `tectra-ng` does not include it yet.
