import type { DiagramCommand } from './commands';
import type { DiagramModelInput, DiagramNode } from './model.types';
import { createDiagramStore, type DiagramStore, type DiagramStoreOptions } from './store';

const input: DiagramModelInput = {
  nodes: [
    { id: 'a', type: 'task', bounds: { x: 0, y: 0, width: 10, height: 10 } },
    { id: 'b', type: 'task', bounds: { x: 50, y: 0, width: 10, height: 10 } },
  ],
  connectors: [{ id: 'ab', type: 'straight', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'b' } }],
};

function store(options: DiagramStoreOptions = {}): DiagramStore {
  const result = createDiagramStore(input, options);
  if (!result.ok) {
    throw new Error('fixture');
  }
  return result.value;
}

function move(id: string, x: number): DiagramCommand[] {
  return [{ kind: 'update', collection: 'nodes', id, changes: { bounds: { x, y: 0, width: 10, height: 10 } } }];
}

function x(target: DiagramStore, id = 'a'): number | undefined {
  return target.getRecord('nodes', id)?.bounds.x;
}

const user = { kind: 'user' } as const;

describe('diagram store', () => {
  it('commits transactions, indexes records and connectors', () => {
    const target = store();
    expect(target.mode).toBe('managed');
    expect(target.getOrder('nodes')).toEqual(['a', 'b']);
    expect(target.getOutgoing('a').map((item) => item.id)).toEqual(['ab']);
    expect(target.getIncoming('b').map((item) => item.id)).toEqual(['ab']);
    expect(target.getIncoming('a')).toEqual([]);
    expect(target.getOutgoing('b')).toEqual([]);
    const result = target.transact({ id: 't1', origin: user, commands: move('a', 20) });
    expect(result).toEqual({ status: 'committed', transactionId: 't1', revision: 1, diagnostics: [] });
    expect(x(target)).toBe(20);
    expect(target.getRecord('nodes', 'zz')).toBeUndefined();
    expect(target.getSnapshot().nodes[0].bounds.x).toBe(20);
  });

  it('reports noop, stale, duplicate and rejected writes', () => {
    const target = store();
    expect(target.transact({ id: 'n', origin: user, commands: move('a', 0) }).status).toBe('noop');
    expect(target.transact({ id: 's', origin: user, baseRevision: 3, commands: move('a', 1) }).status).toBe('stale');
    expect(target.transact({ id: 'r', origin: user, commands: [{ kind: 'remove', collection: 'nodes', id: 'a' }] }).status).toBe('rejected');
    expect(target.transact({ id: 'r', origin: user, commands: move('a', 1) }).status).toBe('duplicate');
    expect(target.transact({ id: '', origin: user, commands: [] }).status).toBe('rejected');
    expect(target.transact(undefined as never).status).toBe('rejected');
    expect(target.revision).toBe(0);
  });

  it('undoes and redoes, keeps redo after a noop and drops it after a new edit', () => {
    const target = store({ historyLimit: 2 });
    expect(target.canUndo).toBe(false);
    expect(target.undo('u0').diagnostics[0].code).toBe('history-unavailable');
    expect(target.redo('r0').diagnostics[0].code).toBe('history-unavailable');
    target.transact({ id: 't1', origin: user, commands: move('a', 10) });
    target.transact({ id: 't2', origin: user, commands: move('a', 20) });
    target.transact({ id: 't3', origin: user, commands: move('a', 30) });
    expect(target.historySize).toBe(2);
    expect(target.inspectHistory('undo')).toEqual([{ kind: 'replace', collection: 'nodes', record: expect.objectContaining({ id: 'a' }) }]);
    expect(target.inspectHistory('redo')).toBeNull();
    expect(target.undo('u1').status).toBe('committed');
    expect(x(target)).toBe(20);
    expect(target.undo('u2').status).toBe('committed');
    expect(x(target)).toBe(10);
    expect(target.canUndo).toBe(false);
    expect(target.canRedo).toBe(true);
    target.transact({ id: 'n', origin: user, commands: move('a', 10) });
    expect(target.canRedo).toBe(true);
    expect(target.redo('r1').status).toBe('committed');
    expect(x(target)).toBe(20);
    target.transact({ id: 't4', origin: user, commands: move('b', 99) });
    expect(target.canRedo).toBe(false);
    expect(target.revision).toBe(7);
  });

  it('keeps no history with a zero limit', () => {
    const target = store({ historyLimit: 0 });
    target.transact({ id: 't1', origin: user, commands: move('a', 10) });
    expect(target.canUndo).toBe(false);
  });

  it('lets beforeTransaction veto writes, also undo', () => {
    let allow = true;
    const target = store({ beforeTransaction: (proposal) => (proposal.origin.kind === 'undo' ? allow : undefined) });
    target.transact({ id: 't1', origin: user, commands: move('a', 10) });
    allow = false;
    expect(target.undo('u1').diagnostics[0].code).toBe('proposal-rejected');
    expect(x(target)).toBe(10);
    const throwing = store({
      beforeTransaction: () => {
        throw new Error('no');
      },
    });
    expect(throwing.transact({ id: 't', origin: user, commands: move('a', 1) }).status).toBe('rejected');
  });

  it('rejects writes from observers and isolates their errors', () => {
    const errors: unknown[] = [];
    const target = store({ onObserverError: (error) => errors.push(error) });
    const nested: string[] = [];
    target.subscribeCommits(() => {
      nested.push(target.transact({ id: 'inner', origin: user, commands: move('b', 5) }).status);
      throw new Error('observer');
    });
    target.transact({ id: 't1', origin: user, commands: move('a', 10) });
    expect(nested).toEqual(['rejected']);
    expect(errors).toHaveLength(1);
    expect(x(target, 'b')).toBe(50);
  });

  it('reports observer errors through reportError by default', () => {
    const reported: unknown[] = [];
    vi.stubGlobal('reportError', (error: unknown) => reported.push(error));
    const target = store();
    target.subscribeTransactions(() => {
      throw new Error('x');
    });
    target.transact({ id: 't1', origin: user, commands: move('a', 1) });
    vi.unstubAllGlobals();
    expect(reported).toHaveLength(1);
  });

  it('notifies commits, transactions and entities, and unsubscribes', () => {
    const target = store();
    const commits: number[] = [];
    const results: string[] = [];
    const entity: (number | null)[] = [];
    const stopCommits = target.subscribeCommits((commit) => commits.push(commit.revision));
    target.subscribeTransactions((result) => results.push(result.status));
    const stopEntity = target.subscribeEntity('a', (record) => entity.push(record ? (record as DiagramNode).bounds.x : null));
    const stopOther = target.subscribeEntity('a', () => undefined);
    stopOther();
    target.subscribeEntity('zz', () => undefined)();
    target.transact({ id: 't1', origin: user, commands: move('a', 10) });
    target.transact({ id: 't2', origin: user, commands: move('b', 10) });
    target.transact({ id: 't3', origin: user, commands: [{ kind: 'remove', collection: 'connectors', id: 'ab' }, { kind: 'remove', collection: 'nodes', id: 'a' }] });
    stopCommits();
    stopEntity();
    target.transact({ id: 't4', origin: user, commands: move('b', 20) });
    expect(commits).toEqual([1, 2, 3]);
    expect(results).toEqual(['committed', 'committed', 'committed', 'committed']);
    expect(entity).toEqual([10, null]);
  });

  it('holds proposals in controlled mode until the host answers', () => {
    const target = store({ mode: 'controlled' });
    const proposals: (string | null)[] = [];
    target.subscribeProposals((proposal) => proposals.push(proposal?.transactionId ?? null));
    expect(target.transact({ id: 'p1', origin: user, commands: move('a', 10) }).status).toBe('pending');
    expect(x(target)).toBe(0);
    expect(target.pendingProposal?.model.nodes[0].bounds.x).toBe(10);
    expect(target.canUndo).toBe(false);
    expect(target.transact({ id: 'p2', origin: user, commands: move('b', 10) }).diagnostics[0].code).toBe('busy');
    expect(target.acknowledge({ transactionId: 'other', status: 'accepted', baseRevision: 0 }).status).toBe('stale');
    expect(target.acknowledge({ transactionId: 'p1', status: 'accepted', baseRevision: 0, revision: 0 }).status).toBe('stale');
    expect(target.acknowledge({ transactionId: 'p1', status: 'accepted', baseRevision: 0, revision: 5 }).status).toBe('committed');
    expect(target.revision).toBe(5);
    expect(x(target)).toBe(10);
    expect(target.acknowledge({ transactionId: 'p1', status: 'accepted', baseRevision: 5 }).status).toBe('duplicate');
    target.transact({ id: 'p3', origin: user, commands: move('a', 30) });
    expect(target.acknowledge({ transactionId: 'p3', status: 'rejected', baseRevision: 5 }).status).toBe('rejected');
    expect(x(target)).toBe(10);
    target.transact({ id: 'p4', origin: user, commands: move('a', 40) });
    expect(target.cancelProposal('nope').status).toBe('stale');
    expect(target.cancelProposal('p4').status).toBe('cancelled');
    expect(proposals).toEqual(['p1', null, 'p3', null, 'p4', null]);
    expect(target.undo('u1').status).toBe('pending');
    expect(target.acknowledge({ transactionId: 'u1', status: 'accepted', baseRevision: 5 }).status).toBe('committed');
    expect(x(target)).toBe(0);
    expect(target.canRedo).toBe(true);
  });

  it('refuses acknowledgements and snapshots in managed mode', () => {
    const target = store();
    expect(target.acknowledge({ transactionId: 'x', status: 'accepted', baseRevision: 0 }).diagnostics[0].code).toBe('ownership-mode');
    expect(target.synchronize(input, 1, 's').diagnostics[0].code).toBe('ownership-mode');
  });

  it('synchronises newer snapshots and clears history and proposals', () => {
    const target = store({ mode: 'controlled' });
    target.transact({ id: 'p1', origin: user, commands: move('a', 10) });
    target.acknowledge({ transactionId: 'p1', status: 'accepted', baseRevision: 0 });
    target.transact({ id: 'p2', origin: user, commands: move('a', 20) });
    const remote = { ...input, nodes: [{ ...input.nodes[0], bounds: { x: 70, y: 0, width: 10, height: 10 } }, input.nodes[1]] };
    expect(target.synchronize(remote, 0, 'old').status).toBe('stale');
    expect(target.synchronize({ nodes: 'x' } as never, 9, 'bad').status).toBe('rejected');
    expect(target.synchronize(remote, 9, 's1').status).toBe('committed');
    expect(target.revision).toBe(9);
    expect(x(target)).toBe(70);
    expect(target.pendingProposal).toBeNull();
    expect(target.canUndo).toBe(false);
    expect(target.acknowledge({ transactionId: 'p2', status: 'accepted', baseRevision: 1 }).status).toBe('duplicate');
    expect(target.synchronize(remote, 9, 's2').status).toBe('noop');
    expect(target.synchronize(input, 9, 's3').status).toBe('stale');
    expect(target.synchronize(remote, 9, 's1').status).toBe('duplicate');
    expect(target.synchronize(target.getSnapshot(), 12, 's4').status).toBe('committed');
    expect(target.revision).toBe(12);
  });

  it('tracks save checkpoints and dirty state', () => {
    const target = store();
    const other = store();
    expect(target.isDirty).toBe(false);
    target.transact({ id: 't1', origin: user, commands: move('a', 10) });
    expect(target.isDirty).toBe(true);
    const checkpoint = target.createSaveCheckpoint();
    target.transact({ id: 't2', origin: user, commands: move('a', 20) });
    expect(target.acknowledgeSave(other.createSaveCheckpoint())).toBe(false);
    expect(target.acknowledgeSave(checkpoint)).toBe(true);
    expect(target.acknowledgedSaveRevision).toBe(1);
    expect(target.isDirty).toBe(true);
    target.undo('u1');
    expect(target.isDirty).toBe(false);
    const latest = target.createSaveCheckpoint();
    target.redo('r1');
    expect(target.acknowledgeSave(latest)).toBe(true);
    expect(target.acknowledgeSave(checkpoint)).toBe(false);
    expect(target.acknowledgeSave(Object.freeze({ ...latest }))).toBe(false);
  });

  it('forgets the oldest receipts past the limit', () => {
    const target = store({ receiptLimit: 1 });
    target.transact({ id: 't1', origin: user, commands: move('a', 10) });
    target.transact({ id: 't2', origin: user, commands: move('a', 20) });
    expect(target.transact({ id: 't1', origin: user, commands: move('a', 30) }).status).toBe('committed');
    const lifetime = store({ receiptLimit: 'lifetime' });
    lifetime.transact({ id: 't1', origin: user, commands: move('a', 10) });
    expect(lifetime.transact({ id: 't1', origin: user, commands: move('a', 30) }).status).toBe('duplicate');
  });

  it('rejects everything after dispose', () => {
    const target = store({ mode: 'controlled' });
    target.transact({ id: 'p1', origin: user, commands: move('a', 10) });
    const stop = target.subscribeCommits(() => undefined);
    target.dispose();
    stop();
    expect(target.disposed).toBe(true);
    expect(target.pendingProposal).toBeNull();
    expect(target.transact({ id: 't', origin: user, commands: move('a', 1) }).diagnostics[0].code).toBe('disposed');
    expect(target.undo('u').diagnostics[0].code).toBe('disposed');
    expect(target.acknowledge({ transactionId: 'p1', status: 'accepted', baseRevision: 0 }).diagnostics[0].code).toBe('disposed');
    expect(target.synchronize(input, 3, 's').diagnostics[0].code).toBe('disposed');
    expect(target.acknowledgeSave(target.createSaveCheckpoint())).toBe(false);
    expect(target.subscribeCommits(() => undefined)()).toBeUndefined();
  });

  it('validates options and the model', () => {
    const codes = (options: DiagramStoreOptions) => {
      const result = createDiagramStore(input, options);
      return result.ok ? [] : result.diagnostics.map((item) => item.path);
    };
    expect(codes({ mode: 'free' as never, revision: -1, historyLimit: 1.5, receiptLimit: 0 })).toEqual([
      '/options/mode',
      '/options/revision',
      '/options/historyLimit',
      '/options/receiptLimit',
    ]);
    expect(createDiagramStore({ nodes: 'x' } as never).ok).toBe(false);
    const started = createDiagramStore(input, { revision: 40 });
    expect(started.ok && started.value.revision).toBe(40);
  });

  it('commits a layout of many nodes as one transaction quickly', () => {
    const nodes = Array.from({ length: 5000 }, (_, index) => ({ id: `n${index}`, type: 'task', bounds: { x: index, y: 0, width: 10, height: 10 } }));
    const connectors = Array.from({ length: 4999 }, (_, index) => ({ id: `c${index}`, type: 'straight' as const, source: { kind: 'node' as const, nodeId: `n${index}` }, target: { kind: 'node' as const, nodeId: `n${index + 1}` } }));
    const created = createDiagramStore({ nodes, connectors });
    if (!created.ok) {
      throw new Error('fixture');
    }
    const target = created.value;
    const started = performance.now();
    const result = target.transact({
      id: 'layout',
      origin: user,
      commands: nodes.map((node, index) => ({ kind: 'update', collection: 'nodes', id: node.id, changes: { bounds: { x: index * 2, y: 5, width: 10, height: 10 } } })),
    });
    expect(result.status).toBe('committed');
    expect(target.undo('undo-layout').status).toBe('committed');
    expect(performance.now() - started).toBeLessThan(2000);
    expect(target.getIncoming('n1').map((item) => item.id)).toEqual(['c0']);
  });
});
