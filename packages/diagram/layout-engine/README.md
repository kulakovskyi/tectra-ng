# Diagram layout engine

`@tectra-ng/diagram/layout-engine` — the layout algorithms, the controller and the executors without Angular: they run in the browser, on the server and in a worker. `@tectra-ng/diagram/layout` re-exports all of it next to the `txDiagramLayout` directive; import this entry point directly in a worker file so the worker stays small.

```ts
import { runDiagramLayoutWorker } from '@tectra-ng/diagram/layout-engine';

addEventListener('message', (event) => runDiagramLayoutWorker(event.data, (message) => postMessage(message)));
```

## Functions
| Name | Description |
|---|---|
| prepareDiagramLayout(store, scene, options, requestId, editor?) | Captures the input of a run: top-level units with their footprints (descendants and ports included), fixed flags (pins, locks) and the connectors between them; throws an `Error` named after a diagnostic code |
| validateDiagramLayoutResult(input, result, provider) | Checks a result independent of the provider: every unit once, finite and in range, fixed units unmoved, no overlaps (the built-in Venn layout excepted), inside a fixed container |
| executeDiagramLayout(provider, input, progress) | The default executor: pulls the provider in slices of about 8 ms and yields to the browser between them |
| createDiagramLayoutWorkerExecutor(options) | An executor that runs a built-in provider in a new module worker per job: `createWorker`, `fallback`, `timeoutMs` (30,000), `metrics` |
| runDiagramLayoutWorker(request, post) | The body of a layout worker: `self.onmessage = (event) => runDiagramLayoutWorker(event.data, (message) => self.postMessage(message))` |
| createDiagramFunnelGeometry(options) | Stage outlines of a funnel from values that never grow: bounds, polygon, label box, entry and exit widths |

## Classes
| Name | Description |
|---|---|
| new DiagramLayoutController(store, scene, executor?, editor?) | `start(options?, provider?)` (cancels a running job as stale, settles with the final state), `cancel(message?, code?)`, `getSnapshot()`, `subscribe(listener)`, `dispose()`; a change of the store or the geometry while running makes the result stale instead of overwriting it |

## Constants
| Name | Description |
|---|---|
| layeredDiagramLayout | Ranks along the direction with fewer crossings (cycles, ranks, crossings, coordinates); cycles and unconnected parts allowed; port order and connector labels reserve space; 10,000 nodes |
| treeDiagramLayout | Every parent centred over its ordered subtrees; one parent per node; 10,000 nodes |
| mindMapDiagramLayout | The root's branches on two sides (`branchSides`: `primary` or `opposite` per child of a root, the rest balanced) |
| radialDiagramLayout | Generations on rings, a sector for every subtree; the direction turns the first ray |
| forceDiagramLayout | Springs on connectors, repulsion and exact separation; `force.seed` (1), `force.iterations` (150), `force.idealLength` (120), `force.convergence` (0.1); no direction; 2,000 nodes |
| bracketDiagramLayout | Entrants advance through matches (one or two inputs each) to a final; `bracket.leafOrder` lists the seed slots |
| familyDiagramLayout | `family.unions`: partners side by side with their union between them, children one generation further; the connectors must match the unions |
| structuredDiagramLayout | `structured.kind`: `grid` (rows, columns, slots), `timeline` (origin, scale, events with time and lane), `serpentine` (order, wrap), `neural` (layers, `recurrent: 'allow' \| 'reject'`) |
| specializedDiagramLayout | `specialized.kind`: `spiral` (order, clockwise), `funnel` (order), `fishbone` (tail, effect, branches with causes) |
| vennDiagramLayout | `venn.sets` (two or three equal circles), `venn.members` (24 region labels with the sets that contain them), `venn.padding` (8) |
| DIAGRAM_LAYOUT_PROVIDERS | The built-in providers by id; only these run in a worker |
| DIAGRAM_LAYOUT_LIMITS | `{ units: 10000, edges: 40000 }`, the most a run captures |
