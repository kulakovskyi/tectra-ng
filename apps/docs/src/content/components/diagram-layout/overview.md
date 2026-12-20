---
category: Diagram
source: packages/diagram/layout
package: @tectra-ng/diagram/layout
import: TxDiagramLayout
examples: layered, trees, force, bracket-and-family, structured, specialized, venn, scoped, worker
---
# Diagram layouts

Automatic layouts for `tx-diagram`. Put `[txDiagramLayout]="options"` on the diagram, pick a `provider` and call `run()`: the top-level nodes of the active page (or of one expanded container with `parentId`) move, nothing is resized, connector paths stay as saved, and every position lands in one undo step. Nothing runs on its own.

- **Families.** Layered for directed graphs with branches, joins and cycles; tree, mind map and radial for one parent per node; force for networks; bracket and family for their domains; structured (grid, timeline, serpentine, neural) and specialized (spiral, funnel, fishbone) for explicit placement; Venn for two or three sets.
- **Safe.** The controller checks every result on its own — fixed and locked nodes unmoved, no overlaps, inside a fixed container — and a newer edit makes a running layout stale instead of overwriting it.
- **Off the main thread.** The engine has no Angular: the default executor runs in short slices, `createDiagramLayoutWorkerExecutor` runs the built-in layouts in a worker with a fallback and a timeout.

Part of `@tectra-ng/diagram` (`npm install @tectra-ng/diagram`) — its own package, `tectra-ng` does not include it yet.
