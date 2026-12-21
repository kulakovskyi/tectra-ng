import type { DiagramCommand, DiagramEditor, DiagramScene, DiagramStore } from '@tectra-ng/diagram/model';
import { executeDiagramLayout } from './executor';
import { layeredDiagramLayout } from './layered';
import type { DiagramLayoutDiagnostic, DiagramLayoutExecutor, DiagramLayoutInput, DiagramLayoutJob, DiagramLayoutOptions, DiagramLayoutProvider, DiagramLayoutResult, DiagramLayoutState } from './layout.types';
import { prepareDiagramLayout } from './prepare';
import { LAYOUT_COORDINATE_LIMIT, LayoutError, firstOverlap, layoutDiagnostic } from './support';
import { vennDiagramLayout } from './venn';

const IDLE: DiagramLayoutState = Object.freeze({ status: 'idle', diagnostics: [] });
let counter = 0;

function diagnosticOf(reason: unknown): DiagramLayoutDiagnostic {
  if (reason instanceof LayoutError) {
    return layoutDiagnostic(reason.code, reason.message, reason.ids);
  }
  const name = reason instanceof Error ? reason.name : '';
  const code = name === 'cancelled' || name === 'stale' || name === 'budget' || name === 'constraint' || name === 'unsupported' || name === 'invalid-input' ? name : 'execution';
  return layoutDiagnostic(code, reason instanceof Error ? reason.message : 'The layout failed.');
}

/** Checks a provider result against its input, independent of the provider; returns the first problem or `null`. */
export function validateDiagramLayoutResult(input: DiagramLayoutInput, result: DiagramLayoutResult, provider: DiagramLayoutProvider): DiagramLayoutDiagnostic | null {
  if (result.version !== 1 || result.requestId !== input.requestId) {
    return layoutDiagnostic('execution', 'The result belongs to another request.');
  }
  const positions = new Map<string, { x: number; y: number }>();
  for (const position of result.positions) {
    if (positions.has(position.id)) {
      return layoutDiagnostic('execution', `The result places ${position.id} twice.`, [position.id]);
    }
    if (!Number.isFinite(position.x) || !Number.isFinite(position.y) || Math.abs(position.x) > LAYOUT_COORDINATE_LIMIT || Math.abs(position.y) > LAYOUT_COORDINATE_LIMIT) {
      return layoutDiagnostic('execution', `The result places ${position.id} out of range.`, [position.id]);
    }
    positions.set(position.id, position);
  }
  for (const unit of input.units) {
    const at = positions.get(unit.id);
    if (!at) {
      return layoutDiagnostic('execution', `The result does not place ${unit.id}.`, [unit.id]);
    }
    if (unit.fixed && (Math.abs(at.x - unit.footprint.x) > 0.5 || Math.abs(at.y - unit.footprint.y) > 0.5)) {
      return layoutDiagnostic('constraint', `The result moves ${unit.id}, which is fixed.`, [unit.id]);
    }
  }
  if (positions.size !== input.units.length) {
    return layoutDiagnostic('execution', 'The result places nodes that are not in the scope.');
  }
  const units = new Set(input.units.map((unit) => unit.id));
  const edges = new Set(input.edges.map((edge) => edge.id));
  const reversed = result.reversedEdges ?? [];
  if (new Set(reversed).size !== reversed.length || reversed.some((id) => !edges.has(id))) {
    return layoutDiagnostic('execution', 'The result names connectors it should not.');
  }
  if (provider !== vennDiagramLayout) {
    const pair = firstOverlap(input.units, positions);
    if (pair && units.has(pair[0])) {
      return layoutDiagnostic('constraint', 'Two nodes would overlap.', pair);
    }
  }
  const inner = input.container?.inner;
  if (inner) {
    for (const unit of input.units) {
      const at = positions.get(unit.id) as { x: number; y: number };
      if (at.x < inner.x - 0.5 || at.y < inner.y - 0.5 || at.x + unit.footprint.width > inner.x + inner.width + 0.5 || at.y + unit.footprint.height > inner.y + inner.height + 0.5) {
        return layoutDiagnostic('constraint', 'The arrangement does not fit in the container.', [unit.id]);
      }
    }
  }
  return null;
}

/**
 * Runs layouts on a store: captures the input, runs a provider through an executor, checks the result and commits every
 * moved position as one transaction (one undo step). A newer edit makes a running layout stale instead of overwriting it.
 */
export class DiagramLayoutController {
  private state: DiagramLayoutState = IDLE;
  private readonly listeners = new Set<(state: DiagramLayoutState) => void>();
  private job: DiagramLayoutJob | null = null;
  private readonly stopped = new Map<number, DiagramLayoutState>();
  private current = 0;
  private disposed = false;

  constructor(
    private readonly store: DiagramStore,
    private readonly scene: () => DiagramScene,
    private readonly executor: DiagramLayoutExecutor = executeDiagramLayout,
    private readonly editor: DiagramEditor | null = null,
  ) {}

  /** The current state. */
  getSnapshot(): DiagramLayoutState {
    return this.state;
  }

  /** Called on every state change; returns the disposer. */
  subscribe(listener: (state: DiagramLayoutState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Starts a run; a running one is cancelled as stale. Settles with the final state. */
  async start(options: DiagramLayoutOptions = {}, provider: DiagramLayoutProvider = layeredDiagramLayout): Promise<DiagramLayoutState> {
    if (this.disposed) {
      return this.state;
    }
    if (this.job) {
      this.stop(layoutDiagnostic('stale', 'A newer layout run replaced this one.'));
    }
    counter += 1;
    const token = ++this.current;
    const requestId = `tx-layout-${counter}`;
    let input: DiagramLayoutInput;
    try {
      input = prepareDiagramLayout(this.store, this.scene(), options, requestId, this.editor);
    } catch (reason) {
      return this.set({ status: 'failed', requestId, diagnostics: [diagnosticOf(reason)] });
    }
    this.set({ status: 'running', requestId, diagnostics: [] });
    let job: DiagramLayoutJob;
    try {
      job = this.executor(provider, input, (progress) => {
        if (token === this.current && this.state.status === 'running') {
          this.set({ status: 'running', requestId, diagnostics: [], progress });
        }
      });
    } catch (reason) {
      return this.set({ status: 'failed', requestId, diagnostics: [diagnosticOf(reason)] });
    }
    this.job = job;
    let result: DiagramLayoutResult;
    try {
      result = await job.result;
    } catch (reason) {
      if (token !== this.current) {
        return this.settled(token);
      }
      this.job = null;
      const diagnostic = diagnosticOf(reason);
      return this.set({ status: diagnostic.code === 'cancelled' ? 'cancelled' : 'failed', requestId, diagnostics: [diagnostic] });
    }
    if (token !== this.current) {
      return this.settled(token);
    }
    this.job = null;
    return this.apply(input, result, provider);
  }

  /** Stops a running layout; positions it already committed stay. */
  cancel(message = 'The layout was cancelled.', code: 'cancelled' | 'stale' = 'cancelled'): void {
    if (this.job) {
      this.stop(layoutDiagnostic(code, message));
    }
  }

  /** Stops listening and cancels a running layout. */
  dispose(): void {
    this.cancel();
    this.disposed = true;
    this.listeners.clear();
  }

  private stop(diagnostic: DiagramLayoutDiagnostic): void {
    const job = this.job as DiagramLayoutJob;
    this.job = null;
    const state: DiagramLayoutState = { status: 'cancelled', requestId: this.state.requestId, diagnostics: [diagnostic] };
    this.stopped.set(this.current, state);
    this.current += 1;
    job.result.catch(() => undefined);
    job.cancel();
    this.set(state);
  }

  private settled(token: number): DiagramLayoutState {
    const state = this.stopped.get(token) as DiagramLayoutState;
    this.stopped.delete(token);
    return state;
  }

  private apply(input: DiagramLayoutInput, result: DiagramLayoutResult, provider: DiagramLayoutProvider): DiagramLayoutState {
    const requestId = input.requestId;
    if (result.diagnostics.length > 0) {
      return this.set({ status: 'failed', requestId, diagnostics: result.diagnostics });
    }
    const problem = validateDiagramLayoutResult(input, result, provider);
    if (problem) {
      return this.set({ status: 'failed', requestId, diagnostics: [problem] });
    }
    const stale = layoutDiagnostic('stale', 'The diagram changed while the layout ran; run it again.');
    if (this.store.revision !== input.revision) {
      return this.set({ status: 'failed', requestId, diagnostics: [stale] });
    }
    let now: DiagramLayoutInput;
    try {
      now = prepareDiagramLayout(this.store, this.scene(), input.options, requestId, this.editor);
    } catch {
      return this.set({ status: 'failed', requestId, diagnostics: [stale] });
    }
    const before = new Map(input.units.map((unit) => [unit.id, unit]));
    const changed =
      now.units.length !== input.units.length ||
      now.units.some((unit) => {
        const old = before.get(unit.id);
        return !old || Math.abs(old.footprint.x - unit.footprint.x) > 0.5 || Math.abs(old.footprint.y - unit.footprint.y) > 0.5 || Math.abs(old.footprint.width - unit.footprint.width) > 0.5 || Math.abs(old.footprint.height - unit.footprint.height) > 0.5 || old.fixed !== unit.fixed;
      });
    if (changed) {
      return this.set({ status: 'failed', requestId, diagnostics: [stale] });
    }
    const commands: DiagramCommand[] = [];
    for (const position of result.positions) {
      const unit = before.get(position.id) as (typeof input.units)[number];
      const dx = position.x - unit.footprint.x;
      const dy = position.y - unit.footprint.y;
      if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) {
        continue;
      }
      const node = this.store.getRecord('nodes', position.id);
      if (node) {
        commands.push({ kind: 'update', collection: 'nodes', id: node.id, changes: { bounds: { ...node.bounds, x: node.bounds.x + dx, y: node.bounds.y + dy } } });
      }
    }
    const reversedEdges = result.reversedEdges;
    if (commands.length === 0) {
      return this.set({ status: 'noop', requestId, diagnostics: [], ...(reversedEdges ? { reversedEdges } : {}) });
    }
    const transaction = this.store.transact({ id: requestId, origin: { kind: 'user' }, baseRevision: input.revision, commands });
    if (transaction.status === 'noop') {
      return this.set({ status: 'noop', requestId, diagnostics: [] });
    }
    if (transaction.status === 'committed' || transaction.status === 'pending') {
      return this.set({ status: transaction.status, requestId, diagnostics: [], transaction: transaction.transactionId, ...(reversedEdges ? { reversedEdges } : {}) });
    }
    return this.set({
      status: 'failed',
      requestId,
      diagnostics: transaction.status === 'stale' ? [stale] : transaction.diagnostics.map((entry) => layoutDiagnostic('constraint', entry.message)),
    });
  }

  private set(state: DiagramLayoutState): DiagramLayoutState {
    this.state = state;
    for (const listener of [...this.listeners]) {
      listener(state);
    }
    return state;
  }
}
