import { createDiagramPersistenceCodec, serializeDiagramModel } from './codec';
import { DIAGRAM_DATA_LIMITS, DiagramDataController, type DiagramDataMapping, diagramDataIdentity } from './data';
import { DiagramPersistenceController } from './persistence';
import { createDiagramStore } from './store';

interface Person {
  readonly id: string | number;
  readonly name: string;
  readonly team?: string | number | null;
}
interface Link {
  readonly id: string;
  readonly from: string | number;
  readonly to: string | number;
}

function store(extra = {}) {
  const created = createDiagramStore({ nodes: [{ id: 'local', type: 'note', bounds: { x: 0, y: 500, width: 100, height: 60 } }], ...extra });
  if (!created.ok) {
    throw new Error('fixture');
  }
  return created.value;
}

const mapping = (extra: Partial<DiagramDataMapping<Person, Link>> = {}): DiagramDataMapping<Person, Link> => ({
  namespace: 'people',
  pageId: 'page',
  layerId: 'layer',
  id: (row) => row.id,
  node: (row) => ({ type: 'rectangle', labels: [{ id: `label-${String(row.id).replace(/\W/g, '')}`, text: row.name, position: { x: 0, y: 0 } }] }),
  edges: { id: (edge) => edge.id, source: (edge) => edge.from, target: (edge) => edge.to },
  nodeFields: ['labels'],
  edgeFields: ['labels'],
  ...extra,
});

describe('DiagramDataController', () => {
  it('creates, updates and removes bound records as one step each', () => {
    const target = store();
    const data = new DiagramDataController(target, mapping());
    const states: string[] = [];
    data.subscribe((state) => states.push(state.status));
    const first = data.refresh({ nodes: [{ id: 'ada', name: 'Ada' }, { id: 7, name: 'Bob' }], edges: [{ id: 'l1', from: 'ada', to: 7 }] });
    expect(first.status).toBe('committed');
    const ada = data.recordId('ada');
    expect(ada).toBe('people.n.sada');
    expect(data.recordId(7)).toBe('people.n.i7');
    expect(data.recordId('a b', 'edge')).toBe('people.e.sa:20b');
    expect(data.recordId('x'.repeat(200)).length).toBeLessThanOrEqual(128);
    expect(target.getRecord('nodes', ada)).toMatchObject({ type: 'rectangle', data: { people: { id: 'ada', name: 'Ada' } }, extensions: { txData: { namespace: 'people', kind: 'node', id: 'ada' } } });
    expect(target.getRecord('connectors', data.recordId('l1', 'edge'))).toMatchObject({ source: { nodeId: ada }, target: { nodeId: 'people.n.i7' } });
    expect(diagramDataIdentity(target.getRecord('nodes', ada) as never)).toEqual({ namespace: 'people', kind: 'node', id: 'ada' });
    expect(diagramDataIdentity({ extensions: { txData: { namespace: 'x', kind: 'odd', id: 1 } } })).toBeNull();
    target.transact({ id: 'move', origin: { kind: 'user' }, commands: [{ kind: 'update', collection: 'nodes', id: ada, changes: { bounds: { x: 999, y: 0, width: 160, height: 72 } } }] });
    const kept = target.getRecord('nodes', 'people.n.i7');
    expect(data.refresh({ nodes: [{ id: 'ada', name: 'Ada' }, { id: 7, name: 'Bob' }], edges: [{ id: 'l1', from: 'ada', to: 7 }] }).status).toBe('noop');
    expect(data.refresh({ nodes: [{ id: 'ada', name: 'Ada Lovelace' }, { id: 7, name: 'Bob' }], edges: [{ id: 'l1', from: 7, to: 'ada' }] }).status).toBe('committed');
    expect(target.getRecord('nodes', ada)).toMatchObject({ bounds: { x: 999 }, labels: [{ text: 'Ada Lovelace' }] });
    expect(target.getRecord('nodes', 'people.n.i7')).toBe(kept);
    expect(target.getRecord('connectors', data.recordId('l1', 'edge'))?.source).toEqual({ kind: 'node', nodeId: 'people.n.i7' });
    expect(data.refresh({ nodes: [{ id: 'ada', name: 'Ada Lovelace' }] }).status).toBe('committed');
    expect(target.getRecord('nodes', 'people.n.i7')).toBeUndefined();
    expect(target.getRecord('connectors', data.recordId('l1', 'edge'))).toBeUndefined();
    expect(target.getRecord('nodes', 'local')).toBeDefined();
    expect(states).toContain('noop');
  });

  it('builds hierarchies by containment or by connectors and checks them', () => {
    const target = store();
    const data = new DiagramDataController(target, mapping({ parentId: (row) => row.team, node: (row) => ({ type: row.team ? 'rectangle' : 'container', container: row.team ? undefined : {} }), nodeFields: ['type', 'container', 'rotation', 'ports', 'bounds'] }));
    expect(data.refresh({ nodes: [{ id: 'design', name: 'Design' }, { id: 'ada', name: 'Ada', team: 'design' }] }).status).toBe('committed');
    expect(target.getRecord('nodes', data.recordId('ada'))?.parentId).toBe(data.recordId('design'));
    expect(data.refresh({ nodes: [{ id: 'design', name: 'Design' }, { id: 'ops', name: 'Ops' }, { id: 'ada', name: 'Ada', team: 'ops' }] }).status).toBe('committed');
    expect(target.getRecord('nodes', data.recordId('ada'))?.parentId).toBe(data.recordId('ops'));
    expect(data.refresh({ nodes: [{ id: 'ada', name: 'Ada', team: 'nobody' }] }).message).toBe('A parent row is missing.');
    expect(data.refresh({ nodes: [{ id: 'a', name: 'A', team: 'b' }, { id: 'b', name: 'B', team: 'a' }] }).message).toBe('The hierarchy has a cycle.');
    const deep = Array.from({ length: 40 }, (_, index) => ({ id: `d${index}`, name: 'x', team: index ? `d${index - 1}` : null }));
    expect(data.refresh({ nodes: deep }).diagnostics[0].code).toBe('resource-limit');
    const linked = store();
    const tree = new DiagramDataController(linked, mapping({ namespace: 'tree', hierarchy: 'connectors', parentId: (row) => row.team, edges: undefined, hierarchyConnector: () => ({ type: 'straight' }) }));
    expect(tree.refresh({ nodes: [{ id: 'lead', name: 'Lead' }, { id: 'ada', name: 'Ada', team: 'lead' }] }).status).toBe('committed');
    expect(linked.getRecord('connectors', tree.recordId('ada', 'hierarchy'))).toMatchObject({ type: 'straight', source: { nodeId: tree.recordId('lead') } });
    expect(linked.getRecord('nodes', tree.recordId('ada'))?.parentId).toBeUndefined();
    const plain = new DiagramDataController(store(), mapping({ namespace: 'plain', hierarchy: 'connectors', parentId: (row) => row.team, edges: undefined }));
    expect(plain.refresh({ nodes: [{ id: 'lead', name: 'Lead' }, { id: 'ada', name: 'Ada', team: 'lead' }] }).status).toBe('committed');
  });

  it('refuses bad snapshots atomically', () => {
    const target = store();
    expect(() => new DiagramDataController(target, mapping({ namespace: '1bad' }))).toThrow(/namespace/);
    const data = new DiagramDataController(target, mapping());
    expect(data.refresh({ nodes: [{ id: '', name: 'x' }] }).message).toBe('A row has no valid id.');
    expect(data.refresh({ nodes: [{ id: 'a', name: 'x' }, { id: 'a', name: 'y' }] }).diagnostics[0].code).toBe('duplicate-id');
    expect(data.refresh({ nodes: [{ id: 'a', name: 'x' }], edges: [{ id: 'e', from: 'a', to: 'z' }] }).message).toBe('An edge has no valid id or an end is missing.');
    expect(data.refresh({ nodes: [{ id: 'a', name: 'x' }, { id: 'b', name: 'y' }], edges: [{ id: 'e', from: 'a', to: 'b' }, { id: 'e', from: 'b', to: 'a' }] }).diagnostics[0].code).toBe('duplicate-id');
    expect(data.refresh({ nodes: Array.from({ length: DIAGRAM_DATA_LIMITS.nodes + 1 }, (_, index) => ({ id: index, name: 'x' })) }).diagnostics[0].code).toBe('resource-limit');
    expect(new DiagramDataController(target, mapping({ namespace: 'other', layerId: 'missing' })).refresh({ nodes: [] }).message).toBe('The page or layer of the binding does not exist.');
    target.transact({ id: 'squat', origin: { kind: 'api' }, commands: [{ kind: 'add', collection: 'nodes', record: { id: 'people.n.ssquat', type: 'rectangle', pageId: 'page', layerId: 'layer', bounds: { x: 0, y: 0, width: 1, height: 1 }, rotation: 0, ports: [], labels: [] } }] });
    expect(data.refresh({ nodes: [{ id: 'squat', name: 'x' }] }).diagnostics[0].code).toBe('duplicate-id');
    data.refresh({ nodes: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], edges: [{ id: 'e', from: 'a', to: 'b' }] });
    target.transact({ id: 'squat-edge', origin: { kind: 'api' }, commands: [{ kind: 'add', collection: 'connectors', record: { id: 'people.e.sf', type: 'straight', pageId: 'page', layerId: 'layer', source: { kind: 'node', nodeId: 'local' }, target: { kind: 'node', nodeId: data.recordId('a') }, waypoints: [], labels: [] } }] });
    expect(data.refresh({ nodes: [{ id: 'b', name: 'B' }] }).message).toBe('A removed row is still used by a record outside the binding.');
    expect(data.refresh({ nodes: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], edges: [{ id: 'f', from: 'a', to: 'b' }] }).diagnostics[0].code).toBe('duplicate-id');
    target.transact({ id: 'relayer', origin: { kind: 'api' }, commands: [{ kind: 'add', collection: 'layers', record: { id: 'side', name: 'Side', pageId: 'page' } }, { kind: 'update', collection: 'nodes', id: data.recordId('b'), changes: { layerId: 'side' } }] });
    expect(data.refresh({ nodes: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] }).message).toBe('A bound record was moved out of its page or layer.');
  });

  it('loads latest-wins, cancels, retries and stays out of the way of proposals', async () => {
    const target = store();
    const data = new DiagramDataController(target, mapping());
    expect((await data.retryLoad()).message).toBe('Nothing to retry.');
    let resolveFirst: (value: { nodes: Person[] }) => void = () => undefined;
    const first = data.load(() => new Promise((resolve) => (resolveFirst = resolve)));
    const second = data.load(async () => ({ nodes: [{ id: 'new', name: 'New' }] }));
    expect((await second).status).toBe('committed');
    resolveFirst({ nodes: [] });
    expect((await first).status).toBe('committed');
    expect(target.getRecord('nodes', data.recordId('new'))).toBeDefined();
    const stale = data.load(async ({ signal }) => {
      target.transact({ id: 'edit', origin: { kind: 'user' }, commands: [{ kind: 'update', collection: 'nodes', id: 'local', changes: { data: { x: 1 } } }] });
      return { nodes: signal.aborted ? [] : [] };
    });
    expect((await stale).status).toBe('stale');
    expect((await data.load(async () => Promise.reject(new Error('offline')))).message).toBe('offline');
    expect((await data.load(async () => Promise.reject('down'))).message).toBe('down');
    const waiting = data.load(() => new Promise(() => undefined));
    data.cancel();
    expect(data.state.status).toBe('cancelled');
    data.cancel();
    void waiting;
    const failing = data.load(() => Promise.reject(new Error('late')));
    data.cancel();
    expect((await failing).status).toBe('cancelled');
    expect((await data.retryLoad()).status).toBe('error');
    const controlled = createDiagramStore({ nodes: [] }, { mode: 'controlled' });
    if (!controlled.ok) {
      throw new Error('fixture');
    }
    const held = new DiagramDataController(controlled.value, mapping());
    expect(held.refresh({ nodes: [{ id: 'a', name: 'A' }] }).status).toBe('pending');
    expect(held.refresh({ nodes: [{ id: 'b', name: 'B' }] }).message).toBe('A proposal is waiting for the host.');
    data.dispose();
    expect(data.refresh({ nodes: [] }).status).toBe('disposed');
  });

  it('writes mutations once per key', async () => {
    const data = new DiagramDataController(store(), mapping());
    let calls = 0;
    const writer = async () => {
      calls += 1;
    };
    const first = data.mutate({ id: 'm1', kind: 'create', payload: { name: 'Ada' } }, writer);
    expect(data.mutate({ id: 'm1', kind: 'create', payload: { name: 'Ada' } }, writer)).toBe(first);
    expect((await first).remoteAcknowledged).toBe(true);
    expect((await data.mutate({ id: 'm1', kind: 'create', payload: { name: 'Bob' } }, writer)).message).toBe('The key was used with another payload.');
    expect(calls).toBe(1);
    expect((await data.mutate({ id: 'm2', kind: 'remove', payload: null }, async () => Promise.reject(new Error('denied')))).message).toBe('denied');
    expect((await data.mutate({ id: 'm3', kind: 'remove', payload: null }, async () => Promise.reject('nope'))).message).toBe('nope');
    for (let index = 0; index < DIAGRAM_DATA_LIMITS.mutationKeys + 1; index += 1) {
      void data.mutate({ id: `k${index}`, kind: 'update', payload: index }, writer);
    }
    expect(calls).toBeGreaterThan(1000);
  });
});

describe('DiagramPersistenceController', () => {
  it('saves exact bytes, retries failed saves and marks the store saved', async () => {
    const target = store();
    const files = new DiagramPersistenceController(target);
    target.transact({ id: 'edit', origin: { kind: 'user' }, commands: [{ kind: 'update', collection: 'nodes', id: 'local', changes: { data: { a: 1 } } }] });
    expect(target.isDirty).toBe(true);
    let saved = '';
    expect((await files.save(async (text) => void (saved = text))).status).toBe('saved');
    expect(target.isDirty).toBe(false);
    expect(JSON.parse(saved).schemaVersion).toBe(1);
    target.transact({ id: 'edit-2', origin: { kind: 'user' }, commands: [{ kind: 'update', collection: 'nodes', id: 'local', changes: { data: { a: 2 } } }] });
    let attempts = 0;
    expect((await files.save(async (text) => (attempts++ === 0 ? 'other bytes' : text))).message).toBe('The stored bytes differ from the saved text.');
    expect(target.isDirty).toBe(true);
    expect((await files.retry()).status).toBe('saved');
    expect((await files.retry()).message).toBe('Nothing to retry.');
    expect((await files.save(async () => Promise.reject(new Error('disk full')))).message).toBe('disk full');
    expect((await files.retry()).message).toBe('disk full');
    const slow = files.save(() => new Promise(() => undefined));
    files.cancel();
    expect(files.state.status).toBe('cancelled');
    void slow;
    const late = files.save(() => Promise.reject(new Error('late')));
    files.cancel();
    expect((await late).status).toBe('cancelled');
    const done = files.save(async (text) => text);
    expect((await done).status).toBe('saved');
  });

  it('loads and imports native JSON and migrated envelopes', async () => {
    const target = store();
    const codec = createDiagramPersistenceCodec([{ format: 'app.diagram', currentVersion: 2, steps: [{ from: 1, to: 2, migrate: (payload) => payload }] }]);
    if (!codec.ok) {
      throw new Error('codec');
    }
    const files = new DiagramPersistenceController(target, codec.value);
    const other = createDiagramStore({ nodes: [{ id: 'imported', type: 'rectangle', bounds: { x: 0, y: 0, width: 10, height: 10 } }] });
    if (!other.ok) {
      throw new Error('fixture');
    }
    const native = serializeDiagramModel(other.value.getSnapshot());
    const text = native.ok ? native.value : '';
    expect(files.import(text).status).toBe('imported');
    expect(target.getRecord('nodes', 'imported')).toBeDefined();
    expect(target.canUndo).toBe(true);
    expect(files.import('{').status).toBe('error');
    const envelope = JSON.stringify({ format: 'app.diagram', version: 1, payload: JSON.parse(text) });
    expect((await files.load(async () => envelope))).toMatchObject({ status: 'loaded', migrations: [{ from: 1, to: 2 }] });
    expect((await files.load(async () => Promise.reject(new Error('404')))).message).toBe('404');
    const stale = files.load(async () => {
      target.transact({ id: 'meanwhile', origin: { kind: 'user' }, commands: [{ kind: 'update', collection: 'nodes', id: 'imported', changes: { data: { x: 1 } } }] });
      return text;
    });
    expect((await stale).status).toBe('stale');
    const slow = files.load(() => new Promise(() => undefined));
    files.cancel();
    void slow;
    const late = files.load(async () => text);
    files.cancel();
    expect((await late).status).toBe('cancelled');
    const states: string[] = [];
    const stop = files.subscribe((state) => states.push(state.status));
    files.import(text);
    stop();
    expect(states).toEqual(['imported']);
    const controlled = createDiagramStore({ nodes: [] }, { mode: 'controlled' });
    if (!controlled.ok) {
      throw new Error('fixture');
    }
    const held = new DiagramPersistenceController(controlled.value);
    expect(held.import(text).status).toBe('pending');
    expect(held.import(text).message).toBe('A proposal is waiting for the host.');
    expect((await held.save(async () => undefined)).message).toBe('A proposal is waiting for the host.');
    expect((await held.load(async () => text)).message).toBe('A proposal is waiting for the host.');
    const rejecting = createDiagramStore({ nodes: [] }, { beforeTransaction: () => false });
    if (!rejecting.ok) {
      throw new Error('fixture');
    }
    expect(new DiagramPersistenceController(rejecting.value).import(text).status).toBe('error');
    files.dispose();
    expect(files.import(text).status).toBe('disposed');
  });
});
