# Diagram layouts

`@tectra-ng/diagram/layout` — automatic layouts for `tx-diagram`: layered, tree, mind map, radial, force, bracket, family, structured (grid, timeline, serpentine, neural), specialized (spiral, funnel, fishbone) and Venn. A run moves the top-level nodes of the active page (or of one expanded container), never resizes anything, keeps connector paths and commits every position as one undo step. The engine runs on the main thread in short slices or in a worker.

```ts
import { TxDiagramLayout, TxDiagramLayoutSettings, layeredDiagramLayout, treeDiagramLayout } from '@tectra-ng/diagram/layout';
```

## Inputs — tx-diagram[txDiagramLayout]
| Name | Description |
|---|---|
| txDiagramLayout | Options of the next run (`DiagramLayoutOptions`): `direction`, `rankGap`, `nodeGap`, `componentGap`, `incremental`, `pinnedIds`, `parentId` and the block of the chosen family; a change cancels a running layout as stale |
| provider | The algorithm, `layeredDiagramLayout` by default |
| executor | Runs the provider: `executeDiagramLayout` (main thread, short slices) or `createDiagramLayoutWorkerExecutor(…)` |

## Methods — tx-diagram[txDiagramLayout]
| Name | Description |
|---|---|
| run() | Runs once; settles with the final state, `undefined` before the diagram has a store |
| cancel() | Stops a running layout |
| state | Signal of `DiagramLayoutState`: `idle`, `running` (with `progress`), `committed`, `noop`, `pending`, `cancelled` or `failed` with diagnostics |
| running | Signal: a layout is running |

## Inputs — tx-diagram-layout-settings
| Name | Description |
|---|---|
| for | The `txDiagramLayout` directive it drives |
| providers | Layouts to choose from; layered, tree, mind map, radial and force by default |
| provider | Two-way: the chosen layout |
| options | Two-way: the options it edits (direction, gaps, keep the current order) |
| delegateRun | Emits `runRequested` instead of running, so the host can run and then fit |

## Outputs — tx-diagram-layout-settings
| Name | Description |
|---|---|
| runRequested | Run was pressed while `delegateRun` is on |

The layouts, the controller and the executors come from `@tectra-ng/diagram/layout-engine` (no Angular, safe in a worker and on the server) and are re-exported here.

## Constants
| Name | Description |
|---|---|
| TX_DIAGRAM_LAYOUT_CHOICES | Default `providers` of `tx-diagram-layout-settings` |

## Accessibility

A layout is one undo step and leaves focus where it was. `tx-diagram-layout-settings` is made of labelled kit fields and reports running, done and failed through a polite `status` region.
