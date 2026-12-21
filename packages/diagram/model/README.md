# Diagram model

The document and its store, without Angular: records of pages, layers, nodes and connectors, validation, a store that is the only way to change the model — atomic transactions, undo and redo, proposals the host accepts, save checkpoints — and a JSON codec with migrations. It runs in the browser, on the server and in a worker.

```ts
const store = createDiagramStore({
  nodes: [
    { id: 'request', type: 'rectangle', bounds: { x: 0, y: 0, width: 160, height: 80 } },
    { id: 'review', type: 'rectangle', bounds: { x: 240, y: 0, width: 160, height: 80 } },
  ],
  connectors: [{ id: 'flow', type: 'orthogonal', source: { kind: 'node', nodeId: 'request' }, target: { kind: 'node', nodeId: 'review' } }],
});
if (store.ok) {
  store.value.transact({ id: crypto.randomUUID(), origin: { kind: 'api' }, commands: [{ kind: 'update', collection: 'nodes', id: 'review', changes: { rotation: 15 } }] });
}
```

## Functions
| Name | Description |
|---|---|
| createDiagramModel(input) | Completes short input — adds the default page and layer, fills page, layer, rotation, ports, labels and waypoints — validates it and returns a frozen model or the diagnostics |
| validateDiagramModel(model) | Checks a complete model: schema, ids (unique in the whole model, ports and labels included), geometry and references |
| isDiagramId(value) | Whether a text is a valid id: 1–128 of `A–Z a–z 0–9 . _ : -`, starting with a letter or digit |
| createDiagramStore(input, options?) | A store for the model. `mode` `managed` (default) or `controlled`, `revision`, `historyLimit` (100), `receiptLimit` (4,096 or `lifetime`), `beforeTransaction(proposal)` to veto a change, `notationModules` (up to 16 notations whose rules every change must keep), `onObserverError` |
| applyDiagramCommands(model, commands) | Applies commands atomically without a store and returns the new model with its patches |
| invertDiagramPatches(patches) | The commands that undo the patches |
| changedDiagramIds(patches) | Ids of the records the patches touched |
| serializeDiagramModel(model) | Native JSON text of a model (schema version 1) |
| deserializeDiagramModel(text) | Reads native JSON; an explicit `schemaVersion` is required |
| createDiagramPersistenceCodec(profiles?) | Reads native JSON and application envelopes `{ format, version, payload }`, running the upgrade steps of their profile |
| inspectDiagramRecovery(model, availability) | Lists node types, symbols and extensions the application cannot render now; those records show a placeholder and keep their data |
| createDiagramScene(model, pageId, options?) | Resolves a page for drawing: node boxes and transforms (rotation about the centre, parents, containers sized by their children), visibility (hidden layers, collapsed containers), clipping, ports and connector paths. `options.measurements` / `portMeasurements` override sizes while drawing |
| updateDiagramScene(scene, model, changedIds, options?) | Resolves only the changed nodes, their subtrees and ancestors and the connectors around them again |
| diagramSceneExtent(scene, ids?) | The world box of the given records, or of everything visible |
| createDiagramCommands() | The built-in commands: `undo`, `redo`, `delete`, `duplicate`, `rotate`, `rotate-back`, `front`, `back`, `forward`, `backward`, `align-left` / `align-x` / `align-right` / `align-top` / `align-y` / `align-bottom`, `distribute-x` / `distribute-y`, `fit`, `fit-selection`, `zoom-in`, `zoom-out`, `select-all`, `select`, `pan`, `connect`, `copy`, `cut`, `paste`, `nudge-left` … `nudge-down` and their `-10` forms |
| normalizeDiagramShortcut(shortcut) / diagramShortcutOf(key) | Normal form `Mod+Alt+Shift+Key` of a shortcut and of a key press |
| captureDiagramClipboard(model, scene, ids) | Copies nodes with their subtrees and the connectors between them in world units; ends outside the copy become free points |
| serializeDiagramClipboard(fragment) / parseDiagramClipboard(text) | Clipboard text of a fragment and back, with format, version and limit checks |
| planDiagramPaste(model, scene, fragment, target) | New ids for every node, port, label, row and connector, references kept, placed on a page, layer and container at an offset (24 / 24) or a point |
| layoutDiagramPool(pool) | Header, lane and phase boxes of a pool in pool-local units; collapsed lanes are 32 units |
| queryDiagramSemanticPage(model, pageId, query?) | Searches a page without rendering it (every word, case and accent insensitive): names, labels, ports, layers, containers, connected items; `limit` 20 (at most 50), `offset`, unavailable results with a reason |
| diagramRecordName(record) | Name of a node or connector: `data.title`, its first label or its id |
| validateDiagramSymbol(definition) / validateDiagramSymbolPath(d) / validateDiagramPng(href) | Checks a symbol definition (size, graphics, paints, ports within `DIAGRAM_SYMBOL_LIMITS`), path data (absolute `M L H V C Q Z`) and PNG data URLs |
| importDiagramSymbolSvg(svg, meta) | A symbol from flat SVG (`path`, `rect`, `ellipse`, `circle`, `text`, a `0 0 w h` viewBox); groups, styles, scripts, entities and references are refused |
| createDiagramSymbolNode(definition, input) | A node of type `symbol` with the reference, the boundary and the ports `<id>-<key>`; `embed` saves the definition in the node |
| diagramSymbolReference(node) / resolveDiagramSymbol(node, registry) | The symbol reference of a node, and the definition it shows (registered, else embedded) |
| diagnostic(code, path, message) / success(value) / failure(diagnostics) | Builders of diagnostics and results for your own commands |
| diagramDataIdentity(record) | The binding identity `{ namespace, kind, id }` of a bound record, or `null` |
| diagramNotationEnvelope(record) | The notation envelope of a record (`extensions.txNotation`: module, version, data), or `null` |
| diagramNotationData(record, module) | The notation data of a record when it belongs to `module`, or `null` |
| withDiagramNotation(extensions, module, version, data) | `extensions` with a notation envelope written into them |
| checkDiagramNotationModules(modules) | Problems of a list of notation modules: at most 16, distinct non-empty ids |
| validateDiagramNotations(model, modules) | Errors of a model for its notation modules, envelope versions included |
| diagramNotationWarnings(model, modules) | Completeness warnings of a model for its notation modules |
| diagramCompartmentLayout(node) | Headings, rows and row port positions of the compartments of a node |
| routeDiagramConnector(scene, connector) | Resolves a connector record that is not saved (a preview) against a scene |
| routeDiagramConnectors(requests, obstaclesIn, fixed, options, provisional) | The router behind the scene: bounded A* on a sparse grid around obstacles, rounded corridors for Bézier, separation of parallel runs, bridges and shared buses; a failed search keeps the unrouted path with `blocked` or `budget` |
| diagramNodeShape(type) / containsDiagramShape(…) / dockDiagramShape(…) / diagramShapePolygon(…) | Outlines of nodes: rectangle, ellipse, diamond; hit test, docking point of a connector without a port, polygon |
| diagramPortPosition(port, width, height) / diagramPortDirection(point, width, height) | Node-local port position (fixed or dynamic) and its outward side |
| diagramPolylinePath(points) / diagramPathLength(path) / locateDiagramPath(path, fraction) / diagramPathEndTangent(path, end) / diagramPathBounds(path) / diagramPathData(path) / flattenDiagramPath(path) / evaluateDiagramSegment(segment, t) | Connector paths of lines and cubic spans: length, the point and tangent at a share of the length, end directions for markers, box, SVG data |
| distanceToDiagramPath(path, point) / distanceToDiagramSegment(point, from, to) | Distances for picking |
| multiplyDiagramMatrix / invertDiagramMatrix / transformDiagramPoint / transformDiagramVector / translateDiagramMatrix / rotateDiagramMatrix / nodeDiagramMatrix / transformDiagramBounds | 2D affine transforms (CSS / SVG `matrix(a, b, c, d, e, f)`) |
| boundsOfDiagramPoints / unionDiagramBounds / inflateDiagramBounds / intersectsDiagramBounds / containsDiagramPoint / diagramDistance | Boxes and distances |

## Methods
| Name | Description |
|---|---|
| getSnapshot() | The current frozen model |
| revision / historySize / canUndo / canRedo | State of the store |
| getRecord(collection, id) / getOrder(collection) | A record by id, the ids of a collection in paint order |
| getIncoming(nodeId) / getOutgoing(nodeId) | Connectors that end or start at a node |
| transact({ id, origin, baseRevision?, commands }) | Applies commands atomically: `committed`, `pending` (controlled), `rejected`, `stale`, `duplicate` or `noop`; a repeated id is never applied twice |
| undo(id) / redo(id) | Reverses or repeats the last change as a new transaction; a no-op keeps the redo step, a new edit drops it |
| inspectHistory(direction) | The commands the next undo or redo would apply |
| pendingProposal / acknowledge(answer) / cancelProposal(id) | A controlled store holds each change until the host accepts (`{ transactionId, status: 'accepted', baseRevision, revision? }`) or rejects it |
| synchronize(model, revision, id) | Installs a newer authoritative model (controlled); clears history |
| createSaveCheckpoint() / acknowledgeSave(checkpoint) | The content to save, and the acknowledgement once it is stored; `isDirty` compares the content with the last acknowledged save |
| subscribeCommits / subscribeProposals / subscribeTransactions / subscribeEntity(id) | Listeners; each returns a function that unsubscribes. Observers cannot write while a commit is announced |
| dispose() | Releases listeners; later writes are rejected |

| new DiagramSceneCache(store, pageId) | A scene of one page that follows the store: edits of existing records update only what they touch, structural changes rebuild it |
| scene | The current scene |
| query(bounds) | Visible node and connector ids whose boxes overlap an area, in paint order (an R-tree answers it) |
| pick(point, tolerance?) | The topmost node body or connector at a world point; frames are picked on their border, clipped content only inside its container |
| setMeasurement(nodeId, size) / setPortMeasurement(portId, nodeId, point) | Runtime sizes from the DOM, never saved |
| setSceneSettings(settings) | Routing options, application-owned `routes` and `connectorKinds` overrides; the scene is resolved again |
| settleRouting() | Runs deferred routing for the current state while `routingPending` is set |
| subscribe(listener) | Called with every new scene |
| new DiagramCommandRegistry(context) | Commands of a canvas: `register(definition, replace?)`, `state(id)`, `execute(id)`, `configureShortcuts(map)`, `match(key)`, `runShortcut(key)`, `has(id)`, `ids()` |
| new DiagramConnections(cache, editor) | Connection editing: rules, gestures with a preview, handles, the approval lane |
| new DiagramStructure(cache, editor) | Structure commands: `execute(command)`, `availability(command)` |
| new DiagramSwimlanes(store, editor) | Swimlane commands: `execute(command)`, `availability(command)`, `poolOf(id)` |
| new DiagramSymbolRegistry() | Symbols for diagrams: `register(definition, replace?)` returns a lease (a stale lease never removes a replacement), `get(id)`, `snapshot()`, `subscribe(listener)`, `dispose()` |
| new DiagramDataController(store, mapping) | Binds rows to nodes and connectors: `refresh({ nodes, edges })` (a complete snapshot of the namespace, one undo step or `noop`), `load(loader)` latest-wins, `retryLoad()`, `mutate(mutation, writer)` with idempotency keys, `recordId(businessId, kind)`, `cancel()`, `dispose()`, `state`, `subscribe(listener)` |
| new DiagramPersistenceController(store, codec?) | `save(saver)` (marks the store saved after the exact bytes are confirmed), `retry()`, `load(loader)`, `import(text)` (one undoable import, migrations through the codec), `cancel()`, `dispose()`, `state`, `subscribe(listener)` |
| new DiagramSpatialIndex() | A dynamic R-tree of ids: `set(id, bounds)`, `remove(id)`, `search(bounds)`, `clear()`, `size` |

## Constants
| Name | Description |
|---|---|
| DIAGRAM_IDENTITY | The identity transform |
| DIAGRAM_MODEL_LIMITS | `{ textLength: 16000000, depth: 64, values: 1000000 }` — ceilings of a document |
| DIAGRAM_CODEC_LIMITS | `{ profiles: 16, steps: 32 }` |
| DIAGRAM_CLIPBOARD_LIMITS | `{ textLength: 8000000, nodes: 1000, connectors: 4000 }` — ceilings of clipboard content |
| DIAGRAM_COLLAPSED_LANE_SIZE | 32, the size of a collapsed lane |
| DIAGRAM_SYMBOL_LIMITS | `{ graphics: 256, ports: 64, pathLength: 32768, pathCommands: 1024, dimension: 4096, coordinate: 65536, pngBytes: 1048576, svgLength: 131072, registrations: 512 }` |
| DIAGRAM_NOTATION_KEY | `txNotation`, the key of notation envelopes in `extensions` |
| DIAGRAM_COMPARTMENT_LAYOUT | `{ title: 28, subtitle: 16, row: 24, padding: 4 }`, sizes of compartment layout |
| DIAGRAM_DATA_LIMITS | `{ nodes: 1000, edges: 4000, depth: 32, mutationKeys: 1000 }` |
| DIAGRAM_CLIPBOARD_FORMAT | `tectra.diagram.fragment`, the format tag of clipboard text |
| DIAGRAM_BUILT_IN_NODE_TYPES | Node types the package draws itself |
| DIAGRAM_RESERVED_EXTENSIONS | Extension keys the package owns (`txSymbol`, `txEmbeddedSymbol`, `txSymbolPort`, `txNotation`, `txData`) |
