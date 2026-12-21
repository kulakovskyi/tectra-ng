import { type DiagramNotationModule, checkDiagramNotationModules, validateDiagramNotations } from './notation';
import { type DiagramCommand, type DiagramPatch, applyDiagramCommands, changedDiagramIds, invertDiagramPatches } from './commands';
import { type DiagramDiagnostic, type DiagramResult, diagnostic, failure, success } from './diagnostics';
import { deepEqual } from './json';
import type { DiagramCollection, DiagramCollectionRecords, DiagramConnector, DiagramModel, DiagramModelInput } from './model.types';
import { createDiagramModel } from './normalize';

/** Who started a transaction. */
export interface DiagramOrigin {
  /** `user` for editor gestures, `api` for the host, `import`, `remote` (synchronised snapshots), `undo`, `redo`. */
  readonly kind: 'user' | 'api' | 'import' | 'remote' | 'undo' | 'redo';
  /** Optional id of the person or system. */
  readonly actorId?: string;
}

/** A batch of commands applied atomically. */
export interface DiagramTransaction {
  /** Unique id; a repeated id is reported as `duplicate` and never applied twice. */
  readonly id: string;
  /** Who started it. */
  readonly origin: DiagramOrigin;
  /** Revision the commands were prepared against; a different current revision makes the transaction `stale`. */
  readonly baseRevision?: number;
  /** Commands in order. */
  readonly commands: readonly DiagramCommand[];
}

/** Outcome of a transaction, an undo, a redo or an acknowledgement. */
export type DiagramTransactionStatus = 'committed' | 'pending' | 'rejected' | 'cancelled' | 'stale' | 'duplicate' | 'noop';

/** Result of a store write. */
export interface DiagramTransactionResult {
  /** Outcome. */
  readonly status: DiagramTransactionStatus;
  /** Id of the transaction. */
  readonly transactionId: string;
  /** Store revision after the write. */
  readonly revision: number;
  /** Why the write was not committed, when it was not. */
  readonly diagnostics: readonly DiagramDiagnostic[];
}

/** A validated change waiting for the host in a controlled store, or about to commit. */
export interface DiagramProposal {
  /** Transaction id. */
  readonly transactionId: string;
  /** Who started it. */
  readonly origin: DiagramOrigin;
  /** Revision it applies to. */
  readonly baseRevision: number;
  /** The model it would produce. */
  readonly model: DiagramModel;
  /** Patches from the current model. */
  readonly patches: readonly DiagramPatch[];
}

/** A committed change. */
export interface DiagramCommit extends DiagramProposal {
  /** Revision after the commit. */
  readonly revision: number;
}

/** The host's answer to a pending proposal of a controlled store. */
export type DiagramAcknowledgement =
  | { readonly transactionId: string; readonly status: 'accepted'; readonly baseRevision: number; readonly revision?: number }
  | { readonly transactionId: string; readonly status: 'rejected'; readonly baseRevision: number };

/** A snapshot to save, with the revision it belongs to. */
export interface DiagramSaveCheckpoint {
  /** Revision of the saved content. */
  readonly revision: number;
  /** The content to save. */
  readonly model: DiagramModel;
}

/** Options of `createDiagramStore`. */
export interface DiagramStoreOptions {
  /** `managed` commits valid transactions at once; `controlled` holds each as a proposal for the host. */
  readonly mode?: 'managed' | 'controlled';
  /** Starting revision, 0 by default. */
  readonly revision?: number;
  /** Undo steps kept, 100 by default; 0 keeps none. */
  readonly historyLimit?: number;
  /** Finalised transaction ids remembered to report duplicates, 4,096 by default, or `lifetime`. */
  readonly receiptLimit?: number | 'lifetime';
  /** Last check before a change applies; returning `false` or throwing rejects it (also for undo and redo). */
  readonly beforeTransaction?: (proposal: DiagramProposal) => boolean | void;
  /** Rules of notations (ER, UML, BPMN …): a change that breaks one is rejected, the starting model included. At most 16. */
  readonly notationModules?: readonly DiagramNotationModule[];
  /** Receives errors thrown by observers; by default they are reported with `reportError`. */
  readonly onObserverError?: (error: unknown) => void;
}

/** Owner of a diagram model: the only way to change it, with history, proposals and save checkpoints. */
export interface DiagramStore {
  /** Acceptance mode. */
  readonly mode: 'managed' | 'controlled';
  /** Revision of the current model; grows by one per commit (a synchronised snapshot may jump). */
  readonly revision: number;
  /** Undo steps available. */
  readonly historySize: number;
  /** Whether an undo can run now. */
  readonly canUndo: boolean;
  /** Whether a redo can run now. */
  readonly canRedo: boolean;
  /** The proposal waiting for the host, if any. */
  readonly pendingProposal: DiagramProposal | null;
  /** Revision of the last acknowledged save. */
  readonly acknowledgedSaveRevision: number;
  /** Whether the content differs from the last acknowledged save. */
  readonly isDirty: boolean;
  /** Whether `dispose` was called. */
  readonly disposed: boolean;
  /** The current model (frozen). */
  getSnapshot(): DiagramModel;
  /** A record of a collection by id. */
  getRecord<C extends DiagramCollection>(collection: C, id: string): DiagramCollectionRecords[C] | undefined;
  /** Ids of a collection in order. */
  getOrder(collection: DiagramCollection): readonly string[];
  /** Connectors that end at the node. */
  getIncoming(nodeId: string): readonly DiagramConnector[];
  /** Connectors that start at the node. */
  getOutgoing(nodeId: string): readonly DiagramConnector[];
  /** Applies a transaction. */
  transact(transaction: DiagramTransaction): DiagramTransactionResult;
  /** Reverses the last committed transaction as a new transaction with the given id. */
  undo(id: string, origin?: DiagramOrigin): DiagramTransactionResult;
  /** Applies the last undone transaction again. */
  redo(id: string, origin?: DiagramOrigin): DiagramTransactionResult;
  /** The commands an undo or redo would apply now, or `null`. */
  inspectHistory(direction: 'undo' | 'redo'): readonly DiagramCommand[] | null;
  /** Accepts or rejects the pending proposal (controlled mode). */
  acknowledge(acknowledgement: DiagramAcknowledgement): DiagramTransactionResult;
  /** Withdraws the pending proposal. */
  cancelProposal(transactionId: string): DiagramTransactionResult;
  /** Installs a newer authoritative model from the host (controlled mode); clears history. */
  synchronize(model: DiagramModelInput | DiagramModel, revision: number, transactionId: string, origin?: DiagramOrigin): DiagramTransactionResult;
  /** The current content and revision to save. */
  createSaveCheckpoint(): DiagramSaveCheckpoint;
  /** Marks a checkpoint of this store as durably saved; older or foreign checkpoints are refused. */
  acknowledgeSave(checkpoint: DiagramSaveCheckpoint): boolean;
  /** Called after every commit. Returns a function that unsubscribes. */
  subscribeCommits(listener: (commit: DiagramCommit) => void): () => void;
  /** Called when a proposal starts waiting and when it settles (`null`). */
  subscribeProposals(listener: (proposal: DiagramProposal | null) => void): () => void;
  /** Called with the result of every write. */
  subscribeTransactions(listener: (result: DiagramTransactionResult) => void): () => void;
  /** Called when a record with the id changes, with the new record or `null` when removed. */
  subscribeEntity(id: string, listener: (record: DiagramCollectionRecords[DiagramCollection] | null) => void): () => void;
  /** Releases listeners; later writes are rejected. */
  dispose(): void;
}

interface HistoryEntry {
  readonly undo: readonly DiagramCommand[];
  readonly redo: readonly DiagramCommand[];
}

type HistoryMode = 'record' | 'undo' | 'redo' | 'none';

interface Pending {
  readonly proposal: DiagramProposal;
  readonly history: HistoryMode;
}

type CollectionIndex = Map<string, DiagramCollectionRecords[DiagramCollection]>;

const COLLECTIONS: readonly DiagramCollection[] = ['pages', 'layers', 'nodes', 'connectors'];

class Store implements DiagramStore {
  readonly mode: 'managed' | 'controlled';
  private model: DiagramModel;
  private current: number;
  private savedRevision: number;
  private savedModel: DiagramModel;
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private pending: Pending | null = null;
  private readonly receipts = new Set<string>();
  private readonly checkpoints = new WeakSet<DiagramSaveCheckpoint>();
  private readonly commitListeners = new Set<(commit: DiagramCommit) => void>();
  private readonly proposalListeners = new Set<(proposal: DiagramProposal | null) => void>();
  private readonly transactionListeners = new Set<(result: DiagramTransactionResult) => void>();
  private readonly entityListeners = new Map<string, Set<(record: DiagramCollectionRecords[DiagramCollection] | null) => void>>();
  private index: Record<DiagramCollection, CollectionIndex> | null = null;
  private edges: { incoming: Map<string, DiagramConnector[]>; outgoing: Map<string, DiagramConnector[]> } | null = null;
  private writing = false;
  private dirty: { model: DiagramModel; saved: DiagramModel; value: boolean } | null = null;
  private closed = false;
  private readonly historyLimit: number;
  private readonly receiptLimit: number;

  constructor(
    model: DiagramModel,
    private readonly options: DiagramStoreOptions,
  ) {
    this.mode = options.mode ?? 'managed';
    this.model = model;
    this.current = options.revision ?? 0;
    this.savedRevision = this.current;
    this.savedModel = model;
    this.historyLimit = options.historyLimit ?? 100;
    this.receiptLimit = options.receiptLimit === 'lifetime' ? Number.POSITIVE_INFINITY : (options.receiptLimit ?? 4096);
  }

  get revision(): number {
    return this.current;
  }

  get historySize(): number {
    return this.undoStack.length;
  }

  get canUndo(): boolean {
    return !this.closed && !this.pending && this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return !this.closed && !this.pending && this.redoStack.length > 0;
  }

  get pendingProposal(): DiagramProposal | null {
    return this.pending?.proposal ?? null;
  }

  get acknowledgedSaveRevision(): number {
    return this.savedRevision;
  }

  get isDirty(): boolean {
    if (this.dirty?.model !== this.model || this.dirty.saved !== this.savedModel) {
      this.dirty = { model: this.model, saved: this.savedModel, value: this.model !== this.savedModel && !deepEqual(this.model, this.savedModel) };
    }
    return this.dirty.value;
  }

  get disposed(): boolean {
    return this.closed;
  }

  getSnapshot(): DiagramModel {
    return this.model;
  }

  getRecord<C extends DiagramCollection>(collection: C, id: string): DiagramCollectionRecords[C] | undefined {
    return this.records()[collection]?.get(id) as DiagramCollectionRecords[C] | undefined;
  }

  getOrder(collection: DiagramCollection): readonly string[] {
    return (this.model[collection] ?? []).map((record) => record.id);
  }

  getIncoming(nodeId: string): readonly DiagramConnector[] {
    return this.connections().incoming.get(nodeId) ?? [];
  }

  getOutgoing(nodeId: string): readonly DiagramConnector[] {
    return this.connections().outgoing.get(nodeId) ?? [];
  }

  private records(): Record<DiagramCollection, CollectionIndex> {
    if (!this.index) {
      const index = {} as Record<DiagramCollection, CollectionIndex>;
      for (const name of COLLECTIONS) {
        index[name] = new Map(this.model[name].map((record) => [record.id, record]));
      }
      this.index = index;
    }
    return this.index;
  }

  private connections(): { incoming: Map<string, DiagramConnector[]>; outgoing: Map<string, DiagramConnector[]> } {
    if (!this.edges) {
      const incoming = new Map<string, DiagramConnector[]>();
      const outgoing = new Map<string, DiagramConnector[]>();
      for (const connector of this.model.connectors) {
        if (connector.source.kind === 'node') {
          outgoing.set(connector.source.nodeId, [...(outgoing.get(connector.source.nodeId) ?? []), connector]);
        }
        if (connector.target.kind === 'node') {
          incoming.set(connector.target.nodeId, [...(incoming.get(connector.target.nodeId) ?? []), connector]);
        }
      }
      this.edges = { incoming, outgoing };
    }
    return this.edges;
  }

  transact(transaction: DiagramTransaction): DiagramTransactionResult {
    return this.write(transaction, 'record');
  }

  undo(id: string, origin: DiagramOrigin = { kind: 'undo' }): DiagramTransactionResult {
    return this.travel(id, origin, 'undo');
  }

  redo(id: string, origin: DiagramOrigin = { kind: 'redo' }): DiagramTransactionResult {
    return this.travel(id, origin, 'redo');
  }

  inspectHistory(direction: 'undo' | 'redo'): readonly DiagramCommand[] | null {
    const stack = direction === 'undo' ? this.undoStack : this.redoStack;
    const entry = stack[stack.length - 1];
    return entry ? entry[direction] : null;
  }

  private travel(id: string, origin: DiagramOrigin, direction: 'undo' | 'redo'): DiagramTransactionResult {
    const stack = direction === 'undo' ? this.undoStack : this.redoStack;
    const entry = stack[stack.length - 1];
    if (!entry) {
      return this.closed
        ? this.result(id, 'rejected', [diagnostic('disposed', '', 'The store is disposed.')])
        : this.result(id, 'rejected', [diagnostic('history-unavailable', '', `There is nothing to ${direction}.`)]);
    }
    return this.write({ id, origin, commands: entry[direction] }, direction);
  }

  private write(transaction: DiagramTransaction, history: HistoryMode): DiagramTransactionResult {
    const id = transaction?.id;
    if (typeof id !== 'string' || id.length === 0) {
      return this.result('', 'rejected', [diagnostic('invalid-command', '/id', 'A transaction needs a non-empty id.')]);
    }
    if (this.closed) {
      return this.result(id, 'rejected', [diagnostic('disposed', '', 'The store is disposed.')]);
    }
    if (this.writing) {
      return this.result(id, 'rejected', [diagnostic('busy', '', 'The store is applying another change.')]);
    }
    if (this.receipts.has(id)) {
      return this.settle(id, 'duplicate', [diagnostic('invalid-command', '/id', 'A transaction with this id was already finalised.')], false);
    }
    if (this.pending) {
      return this.result(id, 'rejected', [diagnostic('busy', '', 'Another proposal is waiting for the host.')]);
    }
    if (transaction.baseRevision !== undefined && transaction.baseRevision !== this.current) {
      return this.settle(id, 'stale', [diagnostic('stale-revision', '/baseRevision', 'The model changed since the transaction was prepared.')], true);
    }
    const applied = applyDiagramCommands(this.model, transaction.commands);
    if (!applied.ok) {
      return this.settle(id, 'rejected', applied.diagnostics, true);
    }
    if (applied.value.patches.length === 0) {
      return this.settle(id, 'noop', [], true);
    }
    const proposal: DiagramProposal = { transactionId: id, origin: transaction.origin, baseRevision: this.current, model: applied.value.model, patches: applied.value.patches };
    const veto = this.check(proposal);
    if (veto) {
      return this.settle(id, 'rejected', [veto], true);
    }
    if (this.mode === 'controlled') {
      this.pending = { proposal, history };
      this.notify(this.proposalListeners, proposal);
      return this.result(id, 'pending', []);
    }
    return this.commit(proposal, history, this.current + 1);
  }

  private check(proposal: DiagramProposal): DiagramDiagnostic | null {
    const notation = validateDiagramNotations(proposal.model, this.options.notationModules ?? [])[0];
    if (notation) {
      return notation;
    }
    const before = this.options.beforeTransaction;
    if (!before) {
      return null;
    }
    this.writing = true;
    try {
      return before(proposal) === false ? diagnostic('proposal-rejected', '', 'The change was refused before it applied.') : null;
    } catch {
      return diagnostic('proposal-rejected', '', 'The check before the change failed.');
    } finally {
      this.writing = false;
    }
  }

  private commit(proposal: DiagramProposal, history: HistoryMode, revision: number): DiagramTransactionResult {
    this.model = proposal.model;
    this.current = revision;
    this.index = null;
    this.edges = null;
    this.remember(proposal.transactionId);
    this.recordHistory(proposal, history);
    const commit: DiagramCommit = { ...proposal, revision };
    this.writing = true;
    try {
      this.notify(this.commitListeners, commit);
      this.notifyEntities(proposal.patches);
    } finally {
      this.writing = false;
    }
    return this.result(proposal.transactionId, 'committed', []);
  }

  private recordHistory(proposal: DiagramProposal, history: HistoryMode): void {
    if (history === 'record') {
      this.redoStack = [];
      this.push(this.undoStack, { undo: invertDiagramPatches(proposal.patches), redo: forwardCommands(proposal.patches) });
    } else if (history === 'undo') {
      const undone = this.undoStack.pop();
      if (undone) {
        this.redoStack.push(undone);
      }
    } else if (history === 'redo') {
      const redone = this.redoStack.pop();
      if (redone) {
        this.push(this.undoStack, redone);
      }
    }
  }

  private push(stack: HistoryEntry[], entry: HistoryEntry): void {
    if (this.historyLimit <= 0) {
      return;
    }
    stack.push(entry);
    while (stack.length > this.historyLimit) {
      stack.shift();
    }
  }

  acknowledge(acknowledgement: DiagramAcknowledgement): DiagramTransactionResult {
    const id = acknowledgement?.transactionId ?? '';
    if (this.closed) {
      return this.result(id, 'rejected', [diagnostic('disposed', '', 'The store is disposed.')]);
    }
    if (this.mode !== 'controlled') {
      return this.result(id, 'rejected', [diagnostic('ownership-mode', '', 'Only a controlled store takes acknowledgements.')]);
    }
    if (this.receipts.has(id)) {
      return this.result(id, 'duplicate', []);
    }
    const pending = this.pending;
    if (!pending || pending.proposal.transactionId !== id || acknowledgement.baseRevision !== this.current) {
      return this.result(id, 'stale', [diagnostic('stale-revision', '', 'The acknowledgement does not match the pending proposal.')]);
    }
    this.pending = null;
    if (acknowledgement.status === 'rejected') {
      this.notify(this.proposalListeners, null);
      return this.settle(id, 'rejected', [diagnostic('proposal-rejected', '', 'The host rejected the change.')], true);
    }
    const revision = acknowledgement.revision ?? this.current + 1;
    if (!Number.isSafeInteger(revision) || revision <= this.current) {
      this.pending = pending;
      return this.result(id, 'stale', [diagnostic('stale-revision', '/revision', 'An accepted revision must be newer than the current one.')]);
    }
    this.notify(this.proposalListeners, null);
    return this.commit(pending.proposal, pending.history, revision);
  }

  cancelProposal(transactionId: string): DiagramTransactionResult {
    if (!this.pending || this.pending.proposal.transactionId !== transactionId) {
      return this.result(transactionId, 'stale', [diagnostic('stale-revision', '', 'No pending proposal has this id.')]);
    }
    this.pending = null;
    this.notify(this.proposalListeners, null);
    return this.settle(transactionId, 'cancelled', [], true);
  }

  synchronize(input: DiagramModelInput | DiagramModel, revision: number, transactionId: string, origin: DiagramOrigin = { kind: 'remote' }): DiagramTransactionResult {
    if (this.closed) {
      return this.result(transactionId, 'rejected', [diagnostic('disposed', '', 'The store is disposed.')]);
    }
    if (this.mode !== 'controlled') {
      return this.result(transactionId, 'rejected', [diagnostic('ownership-mode', '', 'Only a controlled store synchronises snapshots.')]);
    }
    if (this.receipts.has(transactionId)) {
      return this.result(transactionId, 'duplicate', []);
    }
    const created = createDiagramModel(input);
    if (!created.ok) {
      return this.settle(transactionId, 'rejected', created.diagnostics, true);
    }
    const same = deepEqual(created.value, this.model);
    if (!Number.isSafeInteger(revision) || revision < this.current || (revision === this.current && !same)) {
      return this.result(transactionId, 'stale', [diagnostic('stale-revision', '', 'The snapshot is not newer than the current model.')]);
    }
    if (same && revision === this.current) {
      return this.result(transactionId, 'noop', []);
    }
    if (this.pending) {
      const withdrawn = this.pending.proposal.transactionId;
      this.pending = null;
      this.remember(withdrawn);
      this.notify(this.proposalListeners, null);
    }
    this.undoStack = [];
    this.redoStack = [];
    const proposal: DiagramProposal = {
      transactionId,
      origin,
      baseRevision: this.current,
      model: created.value,
      patches: same ? [] : [{ kind: 'model', before: this.model, after: created.value }],
    };
    return this.commit(proposal, 'none', revision);
  }

  createSaveCheckpoint(): DiagramSaveCheckpoint {
    const checkpoint = Object.freeze({ revision: this.current, model: this.model });
    this.checkpoints.add(checkpoint);
    return checkpoint;
  }

  acknowledgeSave(checkpoint: DiagramSaveCheckpoint): boolean {
    if (this.closed || !this.checkpoints.has(checkpoint) || checkpoint.revision < this.savedRevision) {
      return false;
    }
    this.savedRevision = checkpoint.revision;
    this.savedModel = checkpoint.model;
    return true;
  }

  subscribeCommits(listener: (commit: DiagramCommit) => void): () => void {
    return this.listen(this.commitListeners, listener);
  }

  subscribeProposals(listener: (proposal: DiagramProposal | null) => void): () => void {
    return this.listen(this.proposalListeners, listener);
  }

  subscribeTransactions(listener: (result: DiagramTransactionResult) => void): () => void {
    return this.listen(this.transactionListeners, listener);
  }

  subscribeEntity(id: string, listener: (record: DiagramCollectionRecords[DiagramCollection] | null) => void): () => void {
    const listeners = this.entityListeners.get(id) ?? new Set();
    this.entityListeners.set(id, listeners);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        this.entityListeners.delete(id);
      }
    };
  }

  dispose(): void {
    this.closed = true;
    this.pending = null;
    this.commitListeners.clear();
    this.proposalListeners.clear();
    this.transactionListeners.clear();
    this.entityListeners.clear();
  }

  private listen<T>(listeners: Set<T>, listener: T): () => void {
    if (this.closed) {
      return () => undefined;
    }
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  private notify<T>(listeners: Set<(value: T) => void>, value: T): void {
    for (const listener of [...listeners]) {
      try {
        listener(value);
      } catch (error) {
        this.report(error);
      }
    }
  }

  private notifyEntities(patches: readonly DiagramPatch[]): void {
    if (this.entityListeners.size === 0) {
      return;
    }
    const records = this.records();
    for (const id of changedDiagramIds(patches)) {
      const listeners = this.entityListeners.get(id);
      if (listeners) {
        const record = COLLECTIONS.map((name) => records[name].get(id)).find((item) => item !== undefined) ?? null;
        this.notify(listeners, record);
      }
    }
  }

  private report(error: unknown): void {
    if (this.options.onObserverError) {
      this.options.onObserverError(error);
    } else {
      globalThis.reportError?.(error);
    }
  }

  private remember(id: string): void {
    this.receipts.add(id);
    while (this.receipts.size > this.receiptLimit) {
      const oldest = this.receipts.values().next().value as string;
      this.receipts.delete(oldest);
    }
  }

  private settle(id: string, status: DiagramTransactionStatus, diagnostics: readonly DiagramDiagnostic[], remember: boolean): DiagramTransactionResult {
    if (remember) {
      this.remember(id);
    }
    return this.result(id, status, diagnostics);
  }

  private result(transactionId: string, status: DiagramTransactionStatus, diagnostics: readonly DiagramDiagnostic[]): DiagramTransactionResult {
    const result: DiagramTransactionResult = { status, transactionId, revision: this.current, diagnostics };
    if (!this.closed) {
      this.notify(this.transactionListeners, result);
    }
    return result;
  }
}

function forwardCommands(patches: readonly DiagramPatch[]): DiagramCommand[] {
  return invertDiagramPatches(invertPatchList(patches));
}

function invertPatchList(patches: readonly DiagramPatch[]): DiagramPatch[] {
  return patches.map((patch) => {
    switch (patch.kind) {
      case 'record':
        return { ...patch, before: patch.after, after: patch.before };
      case 'order':
      case 'metadata':
      case 'model':
        return { ...patch, before: patch.after, after: patch.before } as DiagramPatch;
    }
  }).reverse();
}

/**
 * Creates a store for a model (short input is completed first). Returns the diagnostics instead when the model or the
 * options are invalid.
 */
export function createDiagramStore(input: DiagramModelInput | DiagramModel, options: DiagramStoreOptions = {}): DiagramResult<DiagramStore> {
  const issues: DiagramDiagnostic[] = [];
  if (options.mode !== undefined && options.mode !== 'managed' && options.mode !== 'controlled') {
    issues.push(diagnostic('invalid-value', '/options/mode', 'The mode is managed or controlled.'));
  }
  if (options.revision !== undefined && (!Number.isSafeInteger(options.revision) || options.revision < 0)) {
    issues.push(diagnostic('invalid-value', '/options/revision', 'The revision is a non-negative whole number.'));
  }
  if (options.historyLimit !== undefined && (!Number.isSafeInteger(options.historyLimit) || options.historyLimit < 0)) {
    issues.push(diagnostic('invalid-value', '/options/historyLimit', 'The history limit is a non-negative whole number.'));
  }
  const receipts = options.receiptLimit;
  if (receipts !== undefined && receipts !== 'lifetime' && (!Number.isSafeInteger(receipts) || receipts < 1)) {
    issues.push(diagnostic('invalid-value', '/options/receiptLimit', 'The receipt limit is a positive whole number or lifetime.'));
  }
  issues.push(...checkDiagramNotationModules(options.notationModules ?? []));
  if (issues.length > 0) {
    return failure(issues);
  }
  const model = createDiagramModel(input);
  if (!model.ok) {
    return model;
  }
  const notation = validateDiagramNotations(model.value, options.notationModules ?? []);
  return notation.length > 0 ? failure(notation) : success(new Store(model.value, options));
}

