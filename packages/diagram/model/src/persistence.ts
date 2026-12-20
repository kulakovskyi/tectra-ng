import { type DiagramPersistenceCodec, createDiagramPersistenceCodec, serializeDiagramModel } from './codec';
import type { DiagramDiagnostic } from './diagnostics';
import type { DiagramSaveCheckpoint, DiagramStore } from './store';

/** Stage of a persistence controller. */
export type DiagramPersistenceStatus = 'idle' | 'saving' | 'saved' | 'loading' | 'loaded' | 'imported' | 'pending' | 'error' | 'cancelled' | 'stale' | 'disposed';

/** State of a persistence controller. */
export interface DiagramPersistenceState {
  /** Current stage. */
  readonly status: DiagramPersistenceStatus;
  /** Id of the request the stage belongs to. */
  readonly requestId: number;
  /** Why it failed. */
  readonly message: string | null;
  /** Problems of the last load or import. */
  readonly diagnostics: readonly DiagramDiagnostic[];
  /** Upgrade steps the last load ran. */
  readonly migrations: readonly { readonly from: number; readonly to: number }[];
}

/** What a saver or a loader gets. */
export interface DiagramPersistenceRequest {
  /** Id of the request; a newer one supersedes it. */
  readonly requestId: number;
  /** Store revision of the content. */
  readonly revision: number;
  /** Tells the provider the request was cancelled. */
  readonly signal: { readonly aborted: boolean };
}

/** Stores text; resolve only once the exact bytes are durable (return them to have them checked). */
export type DiagramSaver = (text: string, request: DiagramPersistenceRequest) => Promise<string | void>;

/** Reads text: native JSON or an envelope of a migration profile. */
export type DiagramLoader = (request: DiagramPersistenceRequest) => Promise<string>;

/**
 * Save, load and import of a store, one operation at a time (a new one cancels the previous locally). A save marks the
 * store saved only after the saver confirms the exact bytes; edits made meanwhile stay unsaved. `retry` sends the
 * original bytes of a failed save again.
 */
export class DiagramPersistenceController {
  private current: DiagramPersistenceState = { status: 'idle', requestId: 0, message: null, diagnostics: [], migrations: [] };
  private readonly listeners = new Set<(state: DiagramPersistenceState) => void>();
  private request = 0;
  private active: { aborted: boolean } | null = null;
  private failed: { text: string; checkpoint: DiagramSaveCheckpoint; saver: DiagramSaver } | null = null;
  private readonly codec: DiagramPersistenceCodec;
  private disposed = false;
  private counter = 0;

  constructor(
    private readonly store: DiagramStore,
    codec?: DiagramPersistenceCodec,
  ) {
    this.codec = codec ?? (createDiagramPersistenceCodec() as { ok: true; value: DiagramPersistenceCodec }).value;
  }

  /** The current state. */
  get state(): DiagramPersistenceState {
    return this.current;
  }

  /** Called on every state change; returns the unsubscribe function. */
  subscribe(listener: (state: DiagramPersistenceState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Saves the current content through the saver. */
  save(saver: DiagramSaver): Promise<DiagramPersistenceState> {
    const blocked = this.blocked();
    if (blocked) {
      return Promise.resolve(blocked);
    }
    const checkpoint = this.store.createSaveCheckpoint();
    const text = serializeDiagramModel(checkpoint.model);
    if (!text.ok) {
      return Promise.resolve(this.set({ status: 'error', message: text.diagnostics[0]?.message ?? null, diagnostics: text.diagnostics }));
    }
    return this.send(text.value, checkpoint, saver);
  }

  /** Sends the bytes of the last failed save again. */
  retry(): Promise<DiagramPersistenceState> {
    const failed = this.failed;
    if (!failed) {
      return Promise.resolve(this.set({ status: 'error', message: 'Nothing to retry.' }));
    }
    return this.send(failed.text, failed.checkpoint, failed.saver);
  }

  /** Loads text through the loader and replaces the model as one undoable import. */
  load(loader: DiagramLoader): Promise<DiagramPersistenceState> {
    const blocked = this.blocked();
    if (blocked) {
      return Promise.resolve(blocked);
    }
    const { token, requestId } = this.start('loading');
    const revision = this.store.revision;
    return loader({ requestId, revision, signal: token }).then(
      (text) => {
        if (token.aborted) {
          return this.current;
        }
        this.active = null;
        if (this.store.revision !== revision) {
          return this.set({ status: 'stale', message: 'The diagram changed while loading.' });
        }
        return this.apply(text, 'loaded');
      },
      (error: unknown) => this.fail(token, error),
    );
  }

  /** Replaces the model with text (native JSON or an envelope) as one undoable import. */
  import(text: string): DiagramPersistenceState {
    const blocked = this.blocked();
    if (blocked) {
      return blocked;
    }
    this.cancel();
    return this.apply(text, 'imported');
  }

  /** Stops waiting for the provider; its answer is ignored. */
  cancel(): void {
    if (this.active) {
      this.active.aborted = true;
      this.active = null;
      this.set({ status: 'cancelled', message: null });
    }
  }

  /** Stops the controller. */
  dispose(): void {
    this.cancel();
    this.disposed = true;
    this.set({ status: 'disposed', message: null });
    this.listeners.clear();
  }

  private blocked(): DiagramPersistenceState | null {
    if (this.disposed) {
      return this.set({ status: 'disposed', message: 'The controller is disposed.' });
    }
    if (this.store.pendingProposal) {
      return this.set({ status: 'error', message: 'A proposal is waiting for the host.' });
    }
    return null;
  }

  private start(status: 'saving' | 'loading'): { token: { aborted: boolean }; requestId: number } {
    if (this.active) {
      this.active.aborted = true;
    }
    this.request += 1;
    const token = { aborted: false };
    this.active = token;
    this.set({ status, message: null, requestId: this.request, diagnostics: [], migrations: [] });
    return { token, requestId: this.request };
  }

  private send(text: string, checkpoint: DiagramSaveCheckpoint, saver: DiagramSaver): Promise<DiagramPersistenceState> {
    const { token, requestId } = this.start('saving');
    return saver(text, { requestId, revision: checkpoint.revision, signal: token }).then(
      (stored) => {
        if (token.aborted) {
          return this.current;
        }
        this.active = null;
        if (typeof stored === 'string' && stored !== text) {
          this.failed = { text, checkpoint, saver };
          return this.set({ status: 'error', message: 'The stored bytes differ from the saved text.' });
        }
        this.failed = null;
        this.store.acknowledgeSave(checkpoint);
        return this.set({ status: 'saved', message: null });
      },
      (error: unknown) => {
        this.failed = { text, checkpoint, saver };
        return this.fail(token, error);
      },
    );
  }

  private fail(token: { aborted: boolean }, error: unknown): DiagramPersistenceState {
    if (token.aborted) {
      return this.current;
    }
    this.active = null;
    return this.set({ status: 'error', message: error instanceof Error ? error.message : String(error) });
  }

  private apply(text: string, status: 'loaded' | 'imported'): DiagramPersistenceState {
    const decoded = this.codec.decode(text);
    if (!decoded.ok) {
      return this.set({ status: 'error', message: decoded.diagnostics[0]?.message ?? null, diagnostics: decoded.diagnostics });
    }
    this.counter += 1;
    const result = this.store.transact({ id: `tx-diagram-import-${this.counter}-${Date.now().toString(36)}`, origin: { kind: 'import' }, commands: [{ kind: 'replace-model', model: decoded.value.model }] });
    if (result.status === 'committed' || result.status === 'noop') {
      return this.set({ status, message: null, diagnostics: [], migrations: decoded.value.migrations });
    }
    if (result.status === 'pending') {
      return this.set({ status: 'pending', message: null, migrations: decoded.value.migrations });
    }
    return this.set({ status: 'error', message: result.diagnostics[0]?.message ?? result.status, diagnostics: result.diagnostics });
  }

  private set(changes: Partial<DiagramPersistenceState>): DiagramPersistenceState {
    this.current = { ...this.current, ...changes };
    for (const listener of [...this.listeners]) {
      listener(this.current);
    }
    return this.current;
  }
}
