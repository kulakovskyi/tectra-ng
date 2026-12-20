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
| createDiagramStore(input, options?) | A store for the model. `mode` `managed` (default) or `controlled`, `revision`, `historyLimit` (100), `receiptLimit` (4,096 or `lifetime`), `beforeTransaction(proposal)` to veto a change, `onObserverError` |
| applyDiagramCommands(model, commands) | Applies commands atomically without a store and returns the new model with its patches |
| invertDiagramPatches(patches) | The commands that undo the patches |
| changedDiagramIds(patches) | Ids of the records the patches touched |
| serializeDiagramModel(model) | Native JSON text of a model (schema version 1) |
| deserializeDiagramModel(text) | Reads native JSON; an explicit `schemaVersion` is required |
| createDiagramPersistenceCodec(profiles?) | Reads native JSON and application envelopes `{ format, version, payload }`, running the upgrade steps of their profile |
| inspectDiagramRecovery(model, availability) | Lists node types, symbols and extensions the application cannot render now; those records show a placeholder and keep their data |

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

## Constants
| Name | Description |
|---|---|
| DIAGRAM_MODEL_LIMITS | `{ textLength: 16000000, depth: 64, values: 1000000 }` — ceilings of a document |
| DIAGRAM_CODEC_LIMITS | `{ profiles: 16, steps: 32 }` |
| DIAGRAM_BUILT_IN_NODE_TYPES | Node types the package draws itself |
| DIAGRAM_RESERVED_EXTENSIONS | Extension keys the package owns (`txSymbol`, `txEmbeddedSymbol`, `txSymbolPort`, `txNotation`, `txData`) |
