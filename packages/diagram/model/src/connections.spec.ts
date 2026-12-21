import { DiagramConnections, type DiagramConnectionRequest } from './connections';
import { DiagramEditor } from './editor';
import type { DiagramModelInput, DiagramNodeInput } from './model.types';
import { DiagramSceneCache } from './scene-cache';
import { createDiagramStore } from './store';

const box = (id: string, x: number, y: number, extra: Partial<DiagramNodeInput> = {}): DiagramNodeInput => ({ id, type: 'task', bounds: { x, y, width: 100, height: 60 }, ...extra });

const MODEL: DiagramModelInput = {
  layers: [
    { id: 'base', name: 'Base' },
    { id: 'frozen', name: 'Frozen', locked: true },
  ],
  nodes: [
    box('a', 0, 0, {
      layerId: 'base',
      ports: [
        { id: 'a-out', position: { x: 1, y: 0.5 }, mode: 'dynamic', direction: 'output', connectionType: 'flow' },
        { id: 'a-in', position: { x: 0, y: 0.5 }, mode: 'dynamic', direction: 'input' },
      ],
    }),
    box('b', 300, 0, {
      layerId: 'base',
      ports: [
        { id: 'b-in', position: { x: 0, y: 0.5 }, mode: 'dynamic', direction: 'input', connectionType: 'flow', capacity: 1 },
        { id: 'b-data', position: { x: 0.5, y: 1 }, mode: 'dynamic', connectionType: 'data' },
      ],
    }),
    box('c', 500, 200, { layerId: 'base', type: 'gate' }),
    box('ice', 0, 400, { layerId: 'frozen' }),
    box('note', 600, 0, { layerId: 'base', frame: true }),
    box('group', 0, 600, { layerId: 'base', type: 'container', bounds: { x: 0, y: 600, width: 400, height: 200 }, container: {} }),
    box('left', 20, 40, { layerId: 'base', parentId: 'group' }),
    box('right', 250, 40, { layerId: 'base', parentId: 'group' }),
  ],
  connectors: [
    { id: 'ab', type: 'polyline', layerId: 'base', source: { kind: 'node', nodeId: 'a', portId: 'a-out' }, target: { kind: 'node', nodeId: 'b', portId: 'b-in' }, waypoints: [{ x: 200, y: 30 }] },
    { id: 'bc', type: 'orthogonal', layerId: 'base', source: { kind: 'node', nodeId: 'b' }, target: { kind: 'node', nodeId: 'c' } },
    { id: 'curve', type: 'bezier', layerId: 'base', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'c' } },
    { id: 'line', type: 'straight', layerId: 'base', source: { kind: 'node', nodeId: 'c' }, target: { kind: 'point', point: { x: 500, y: 500 } } },
  ],
};

function setup() {
  const created = createDiagramStore(MODEL);
  if (!created.ok) {
    throw new Error(created.diagnostics.map((item) => `${item.path} ${item.message}`).join('\n'));
  }
  const store = created.value;
  const cache = new DiagramSceneCache(store, 'page');
  const editor = new DiagramEditor(store, () => cache.scene);
  const connections = new DiagramConnections(cache, editor);
  return { store, cache, editor, connections };
}

const node = (nodeId: string, portId?: string) => ({ kind: 'node' as const, nodeId, ...(portId ? { portId } : {}) });

describe('DiagramConnections', () => {
  it('creates records with defaults, generated ids and a shared parent', () => {
    const { connections } = setup();
    const record = connections.create(node('a'), node('c'));
    expect(record).toMatchObject({ id: 'a-c', type: 'polyline', pageId: 'page', layerId: 'base', waypoints: [], labels: [], targetDecorator: { kind: 'arrow', size: 8 } });
    expect(connections.execute({ kind: 'create', connector: record })).toMatchObject({ status: 'committed', createdIds: ['a-c'] });
    expect(connections.create(node('a'), node('c')).id).toBe('a-c-2');
    expect(connections.create(node('a'), { kind: 'point', point: { x: 1, y: 2 } }, 'bezier', 'free')).toMatchObject({ id: 'free', type: 'bezier', target: { kind: 'point', point: { x: 1, y: 2 } } });
    expect(connections.create({ kind: 'point', point: { x: 0, y: 0 } }, { kind: 'point', point: { x: 5, y: 5 } }).id).toBe('connector');
    const inner = connections.create(node('left'), node('right'));
    expect(inner.parentId).toBe('group');
    expect(connections.create(node('left'), { kind: 'point', point: { x: 10, y: 610 } }).source).toEqual(node('left'));
    connections.configure({ connectorDefaults: { strokeDash: [4, 4] } });
    expect(connections.create(node('a'), node('b'))).toMatchObject({ strokeDash: [4, 4] });
    expect(connections.create(node('a'), node('b')).targetDecorator).toBeUndefined();
    expect(connections.rules.connectorDefaults?.strokeDash).toEqual([4, 4]);
  });

  it('checks ends, ports and permissions', () => {
    const { connections, editor } = setup();
    const create = (source: Parameters<DiagramConnections['create']>[0], target: Parameters<DiagramConnections['create']>[1]) => connections.availability({ kind: 'create', connector: connections.create(source, target) });
    const reason = (result: ReturnType<typeof create>) => result.diagnostics[0]?.message;
    expect(create(node('a'), node('c')).available).toBe(true);
    expect(reason(create(node('a'), { kind: 'point', point: { x: 0, y: 0 } }))).toBe('A connector end must attach to a node.');
    connections.configure({ allowDangling: true });
    expect(create(node('a'), { kind: 'point', point: { x: 0, y: 0 } }).available).toBe(true);
    expect(reason(create(node('a'), node('missing')))).toBe('The node is not on this page.');
    expect(reason(create(node('a'), node('note')))).toBe('Frames take no connections.');
    expect(reason(create(node('a'), node('ice')))).toBe('The layer is locked.');
    expect(reason(create(node('a', 'nope'), node('c')))).toBe('The port does not exist.');
    expect(reason(create(node('a', 'a-in'), node('c')))).toBe('An input port cannot start a connector.');
    expect(reason(create(node('c'), node('a', 'a-out')))).toBe('An output port cannot end a connector.');
    expect(reason(create(node('a', 'a-out'), node('b', 'b-data')))).toBe('The ports carry different connection types.');
    expect(reason(create(node('c'), node('b', 'b-in')))).toBe('The port is full.');
    editor.configure({ constraints: new Map([['c', { connect: false }]]) });
    expect(reason(create(node('a'), node('c')))).toBe('The record does not allow this edit.');
    editor.configure({});
    const duplicate = connections.create(node('a'), node('c'), 'polyline', 'ab');
    expect(connections.availability({ kind: 'create', connector: duplicate }).diagnostics[0].code).toBe('duplicate-id');
  });

  it('applies topology rules', () => {
    const { connections } = setup();
    const reason = (source: string, target: string) => connections.availability({ kind: 'create', connector: connections.create(node(source), node(target)) }).diagnostics[0]?.message;
    expect(reason('c', 'c')).toBeUndefined();
    connections.configure({ allowSelfLoops: false, allowCycles: false, nodeTypes: new Map([['gate', []], ['task', ['task', 'gate']]]), nodeCapacities: new Map([['a', 2]]) });
    expect(reason('c', 'c')).toBe('A node cannot connect to itself.');
    expect(reason('c', 'a')).toBe('A gate node cannot connect to a task node.');
    connections.configure({ nodeCapacities: new Map([['a', 2]]) });
    expect(reason('b', 'a')).toBe('The node takes no more connections.');
    connections.configure({ allowCycles: false });
    expect(reason('c', 'a')).toBe('The connection would close a cycle.');
    expect(reason('a', 'b')).toBeUndefined();
    expect(connections.availability({ kind: 'reconnect', id: 'bc', end: 'target', endpoint: node('a') }).diagnostics[0]?.message).toBe('The connection would close a cycle.');
  });

  it('frees or clears a full port by policy', () => {
    const { connections, store, cache } = setup();
    const connector = connections.create(node('c'), node('b', 'b-in'));
    connections.configure({ occupiedPort: 'detach', allowDangling: true });
    const end = cache.scene.connectors.get('ab')?.target.point;
    expect(connections.execute({ kind: 'create', connector }).status).toBe('committed');
    expect(store.getRecord('connectors', 'ab')?.target).toEqual({ kind: 'point', point: end });
    store.undo('undo-detach');
    connections.configure({ occupiedPort: 'delete' });
    expect(connections.execute({ kind: 'create', connector }).status).toBe('committed');
    expect(store.getRecord('connectors', 'ab')).toBeUndefined();
    store.undo('undo-delete');
    const loop = { ...connections.create(node('b', 'b-in'), node('b', 'b-in')), id: 'loop' };
    expect(connections.availability({ kind: 'create', connector: loop }).diagnostics[0]?.message).toBe('An input port cannot start a connector.');
  });

  it('reconnects, edits paths, markers, adornments and ports', () => {
    const { connections, store, editor } = setup();
    expect(connections.execute({ kind: 'reconnect', id: 'bc', end: 'target', endpoint: node('a', 'a-in') }).status).toBe('committed');
    expect(store.getRecord('connectors', 'bc')?.target).toEqual(node('a', 'a-in'));
    expect(connections.execute({ kind: 'reconnect', id: 'missing', end: 'target', endpoint: node('a') }).diagnostics[0].code).toBe('invalid-reference');
    expect(connections.execute({ kind: 'reconnect', id: 'ab', end: 'target', endpoint: node('b', 'b-in') }).status).toBe('noop');
    expect(connections.execute({ kind: 'path', id: 'ab', type: 'orthogonal' }).status).toBe('committed');
    expect(store.getRecord('connectors', 'ab')?.waypoints).toEqual([{ x: 200, y: 30 }]);
    expect(connections.execute({ kind: 'path', id: 'ab' }).status).toBe('noop');
    expect(connections.getSnapshot().status).toBe('idle');
    expect(connections.execute({ kind: 'path', id: 'ab', controls: { control1: { x: 0, y: 0 }, control2: { x: 1, y: 1 } } }).diagnostics[0].message).toBe('Explicit controls need a Bézier connector without bends.');
    expect(connections.execute({ kind: 'path', id: 'curve', controls: { control1: { x: 150, y: 0 }, control2: { x: 250, y: 300 } } }).status).toBe('committed');
    expect(store.getRecord('connectors', 'curve')?.controls).toEqual({ control1: { x: 150, y: 0 }, control2: { x: 250, y: 300 } });
    expect(connections.execute({ kind: 'path', id: 'curve', controls: null }).status).toBe('committed');
    expect(store.getRecord('connectors', 'curve')?.controls).toBeUndefined();
    expect(connections.execute({ kind: 'path', id: 'missing' }).diagnostics[0].code).toBe('invalid-reference');
    expect(connections.execute({ kind: 'decorate', id: 'ab', end: 'source', decorator: { kind: 'diamond', size: 12 } }).status).toBe('committed');
    expect(store.getRecord('connectors', 'ab')?.sourceDecorator).toEqual({ kind: 'diamond', size: 12 });
    expect(connections.execute({ kind: 'decorate', id: 'ab', end: 'target', decorator: { kind: 'arrow', size: 8 } }).status).toBe('committed');
    expect(connections.execute({ kind: 'decorate', id: 'ab', end: 'target', decorator: null }).status).toBe('committed');
    expect(store.getRecord('connectors', 'ab')?.targetDecorator).toBeUndefined();
    const adornment = { outline: [{ x: -4, y: -4 }, { x: 4, y: -4 }, { x: 0, y: 4 }], fill: 'surface' as const };
    expect(connections.execute({ kind: 'adorn', id: 'ab', adornment }).status).toBe('committed');
    expect(connections.execute({ kind: 'adorn', id: 'ab', adornment: null }).status).toBe('committed');
    expect(connections.execute({ kind: 'adorn', id: 'missing', adornment: null }).status).toBe('rejected');
    expect(connections.execute({ kind: 'port', nodeId: 'c', port: { id: 'c-in', position: { x: 0, y: 30 } } }).status).toBe('committed');
    expect(connections.execute({ kind: 'port', nodeId: 'c', port: { id: 'c-in', position: { x: 0, y: 20 } } }).status).toBe('committed');
    expect(store.getRecord('nodes', 'c')?.ports).toEqual([{ id: 'c-in', position: { x: 0, y: 20 } }]);
    expect(connections.execute({ kind: 'port', nodeId: 'c', portId: 'c-in', port: null }).status).toBe('committed');
    expect(connections.execute({ kind: 'port', nodeId: 'c', portId: 'c-in', port: null }).diagnostics[0].code).toBe('invalid-reference');
    expect(connections.execute({ kind: 'port', nodeId: 'b', portId: 'b-in', port: null }).diagnostics[0].message).toBe('Connectors still use the port.');
    expect(connections.execute({ kind: 'port', nodeId: 'missing', portId: 'x', port: null }).diagnostics[0].code).toBe('invalid-reference');
    editor.configure({ constraints: new Map([['ab', { locked: true }], ['c', { ports: false }]]) });
    for (const command of [
      { kind: 'reconnect', id: 'ab', end: 'source', endpoint: node('a') },
      { kind: 'path', id: 'ab', waypoints: [] },
      { kind: 'decorate', id: 'ab', end: 'source', decorator: null },
      { kind: 'port', nodeId: 'c', port: { id: 'p', position: { x: 0, y: 0 } } },
    ] as const) {
      expect(connections.execute(command).status).toBe('rejected');
    }
  });

  it('runs composite edits as one transaction', () => {
    const { connections, store } = setup();
    const size = store.historySize;
    const result = connections.execute({
      kind: 'composite',
      commands: [
        { kind: 'create', connector: connections.create(node('a'), node('c'), 'straight', 'one') },
        { kind: 'decorate', id: 'ab', end: 'source', decorator: { kind: 'circle', size: 6 } },
      ],
    });
    expect(result).toMatchObject({ status: 'committed', createdIds: ['one'] });
    expect(store.historySize).toBe(size + 1);
    expect(connections.execute({ kind: 'composite', commands: [{ kind: 'path', id: 'missing' }] }).status).toBe('rejected');
  });

  it('asks the host and handles answers, stale replies and cancellation', () => {
    const { connections, store } = setup();
    const requests: DiagramConnectionRequest[] = [];
    connections.configure({ requireApproval: true, onApprovalRequest: (request) => requests.push(request) });
    const statuses: string[] = [];
    const stop = connections.subscribe((snapshot) => statuses.push(snapshot.status));
    const first = connections.execute({ kind: 'create', connector: connections.create(node('a'), node('c'), 'polyline', 'asked') });
    expect(first.status).toBe('pending-approval');
    expect(requests).toHaveLength(1);
    expect(store.getRecord('connectors', 'asked')).toBeUndefined();
    expect(connections.resolve('other', true).status).toBe('stale');
    expect(connections.resolve(first.request?.id ?? '', false).status).toBe('rejected');
    expect(connections.getSnapshot().diagnostics[0].code).toBe('proposal-rejected');
    const second = connections.execute({ kind: 'create', connector: connections.create(node('a'), node('c'), 'polyline', 'asked') });
    expect(connections.resolve(second.request?.id ?? '', true)).toMatchObject({ status: 'committed', createdIds: ['asked'] });
    const third = connections.execute({ kind: 'decorate', id: 'ab', end: 'source', decorator: null });
    store.transact({ id: 'host-edit', origin: { kind: 'api' }, commands: [{ kind: 'update', collection: 'nodes', id: 'c', changes: { type: 'gate-2' } }] });
    expect(connections.getSnapshot().status).toBe('stale');
    expect(connections.resolve(third.request?.id ?? '', true).status).toBe('stale');
    const fourth = connections.execute({ kind: 'create', connector: connections.create(node('a'), node('b'), 'polyline', 'later') });
    connections.configure({ requireApproval: true, allowSelfLoops: false });
    expect(connections.getSnapshot().status).toBe('stale');
    expect(connections.resolve(fourth.request?.id ?? '', true).status).toBe('stale');
    const fifth = connections.execute({ kind: 'create', connector: connections.create(node('c'), node('c'), 'polyline', 'loop') });
    expect(fifth.status).toBe('rejected');
    const sixth = connections.execute({ kind: 'create', connector: connections.create(node('a'), node('c'), 'polyline', 'held') });
    store.transact({ id: 'quiet', origin: { kind: 'api' }, commands: [{ kind: 'add', collection: 'connectors', record: connections.create(node('a'), node('c'), 'polyline', 'held') }] });
    expect(connections.resolve(sixth.request?.id ?? '', true).status).toBe('stale');
    const seventh = connections.execute({ kind: 'create', connector: connections.create(node('a'), node('c'), 'polyline', 'late') });
    connections.configure({ requireApproval: true, nodeTypes: new Map([['task', []]]) });
    expect(seventh.status).toBe('pending-approval');
    const eighth = connections.execute({ kind: 'create', connector: connections.create(node('c'), node('a'), 'polyline', 'late') });
    connections.configure({ requireApproval: true, nodeTypes: new Map([['task', []]]), allowSelfLoops: true });
    expect(connections.resolve(eighth.request?.id ?? '', true).status).toBe('stale');
    connections.configure({ requireApproval: true });
    const ninth = connections.execute({ kind: 'create', connector: connections.create(node('a'), node('c'), 'polyline', 'ninth') });
    connections.cancel();
    expect(connections.getSnapshot().status).toBe('cancelled');
    expect(connections.resolve(ninth.request?.id ?? '', true).status).toBe('stale');
    stop();
    connections.dispose();
    expect(statuses).toContain('committed');
  });

  it('rechecks an accepted request against the rules of the moment', () => {
    const { connections, editor } = setup();
    connections.configure({ requireApproval: true });
    const request = connections.execute({ kind: 'create', connector: connections.create(node('a'), node('c'), 'polyline', 'held') });
    editor.configure({ readOnly: true });
    expect(connections.resolve(request.request?.id ?? '', true).diagnostics[0].message).toBe('The diagram is read-only.');
  });

  it('previews and finishes creation gestures', () => {
    const { connections, store } = setup();
    expect(connections.update(node('c'))).toBeNull();
    expect(connections.begin({ kind: 'create', source: node('a', 'a-out'), type: 'orthogonal' })).toBe(true);
    expect(connections.active).toEqual({ kind: 'create', source: node('a', 'a-out'), type: 'orthogonal' });
    const preview = connections.update({ kind: 'point', point: { x: 200, y: 200 } });
    expect(preview).toMatchObject({ valid: false, replaces: null });
    expect(preview?.connector.target.point).toEqual({ x: 200, y: 200 });
    expect(connections.getSnapshot().status).toBe('preview');
    expect(connections.update(node('c'))?.valid).toBe(true);
    const result = connections.finish();
    expect(result.status).toBe('committed');
    expect(store.getRecord('connectors', result.createdIds[0])?.type).toBe('orthogonal');
    expect(connections.begin({ kind: 'create', source: node('a') })).toBe(true);
    expect(connections.finish({ kind: 'point', point: { x: 900, y: 900 } }).status).toBe('rejected');
    expect(connections.begin({ kind: 'create', source: node('a') })).toBe(true);
    expect(connections.finish().status).toBe('cancelled');
    expect(connections.begin({ kind: 'create', source: node('ice') })).toBe(false);
    expect(connections.getSnapshot().status).toBe('rejected');
    connections.begin({ kind: 'create', source: node('a') });
    connections.update(node('c'));
    connections.cancel();
    expect(connections.getSnapshot()).toMatchObject({ status: 'cancelled', preview: null });
    connections.cancel();
    connections.configure({ requireApproval: true });
    connections.begin({ kind: 'create', source: node('a') });
    expect(connections.finish(node('c')).status).toBe('pending-approval');
    expect(connections.getSnapshot().preview).not.toBeNull();
  });

  it('previews reconnection and handle gestures', () => {
    const { connections, store, editor } = setup();
    expect(connections.begin({ kind: 'reconnect', id: 'missing', end: 'target' })).toBe(false);
    expect(connections.begin({ kind: 'handle', id: 'ab', handleId: 'nope' })).toBe(false);
    expect(connections.begin({ kind: 'reconnect', id: 'bc', end: 'target' })).toBe(true);
    expect(connections.update({ kind: 'point', point: { x: 10, y: 10 } })?.valid).toBe(false);
    expect(connections.update(node('a'))).toMatchObject({ valid: true, replaces: 'bc' });
    expect(connections.finish().status).toBe('committed');
    expect(store.getRecord('connectors', 'bc')?.target).toEqual(node('a'));
    expect(connections.begin({ kind: 'handle', id: 'ab', handleId: 'waypoint:0' })).toBe(true);
    expect(connections.update(node('c'))).toBeNull();
    connections.update({ kind: 'point', point: { x: 210, y: 80 } });
    expect(connections.finish().status).toBe('committed');
    expect(store.getRecord('connectors', 'ab')?.waypoints).toEqual([{ x: 210, y: 80 }]);
    editor.configure({ readOnly: true });
    expect(connections.begin({ kind: 'handle', id: 'ab', handleId: 'waypoint:0' })).toBe(false);
  });

  it('puts segment handles on the bends of a rounded connector', () => {
    const created = createDiagramStore({
      nodes: [box('p', 0, 0), box('q', 300, 200)],
      connectors: [{ id: 'pq', type: 'orthogonal', cornerRadius: 16, source: { kind: 'node', nodeId: 'p' }, target: { kind: 'node', nodeId: 'q' } }],
    });
    const store = created.ok ? created.value : (undefined as never);
    const cache = new DiagramSceneCache(store, store.getSnapshot().pages[0].id);
    const connections = new DiagramConnections(cache, new DiagramEditor(store, () => cache.scene));
    const segment = connections.handles('pq').find((handle) => handle.kind === 'segment');
    const corners = cache.scene.connectors.get('pq')?.corners ?? [];
    const index = segment?.index ?? 0;
    expect(segment?.point).toEqual({ x: (corners[index].x + corners[index + 1].x) / 2, y: (corners[index].y + corners[index + 1].y) / 2 });
    expect(cache.scene.connectors.get('pq')?.path.segments.some((entry) => entry.kind === 'cubic')).toBe(true);
    cache.dispose();
  });

  it('lists handles and turns them into edits', () => {
    const { connections, store, cache } = setup();
    expect(connections.handles('missing')).toEqual([]);
    const polyline = connections.handles('ab');
    expect(polyline.map((handle) => handle.id)).toEqual(['source', 'target', 'waypoint:0', 'insert:0', 'insert:1']);
    expect(connections.handleCommand('ab', 'insert:1', { x: 250, y: 60 })).toEqual({ kind: 'path', id: 'ab', waypoints: [{ x: 200, y: 30 }, { x: 250, y: 60 }] });
    expect(connections.handleCommand('ab', 'source', { x: 5, y: 5 })).toEqual({ kind: 'reconnect', id: 'ab', end: 'source', endpoint: { kind: 'point', point: { x: 5, y: 5 } } });
    expect(connections.handleCommand('ab', 'nope', { x: 0, y: 0 })).toBeNull();
    expect(connections.removeHandleCommand('ab', 'waypoint:0')).toEqual({ kind: 'path', id: 'ab', waypoints: [] });
    expect(connections.removeHandleCommand('ab', 'source')).toBeNull();
    const orthogonal = connections.handles('bc');
    const segment = orthogonal.find((handle) => handle.kind === 'segment');
    expect(segment).toMatchObject({ id: 'segment:1', axis: 'y', point: { x: 450, y: 130 } });
    expect(connections.handleCommand('bc', 'segment:1', { x: 0, y: 150 })).toEqual({ kind: 'path', id: 'bc', waypoints: [{ x: 350, y: 150 }, { x: 550, y: 150 }] });
    const snapped = connections.handleCommand('bc', 'segment:1', { x: 0, y: 64 }, 6);
    expect(snapped).toEqual({ kind: 'path', id: 'bc', waypoints: [{ x: 550, y: 60 }] });
    expect(connections.execute(snapped as NonNullable<typeof snapped>).status).toBe('committed');
    expect(cache.scene.connectors.get('bc')?.connector.waypoints).toEqual([{ x: 550, y: 60 }]);
    const curve = connections.handles('curve');
    expect(curve.map((handle) => handle.kind)).toEqual(['source', 'target', 'control1', 'control2']);
    expect(connections.handleCommand('curve', 'control2', { x: 400, y: 400 })).toMatchObject({ kind: 'path', type: 'bezier', waypoints: [], controls: { control2: { x: 400, y: 400 } } });
    expect(connections.handleCommand('curve', 'control1', { x: 1, y: 1 })).toMatchObject({ controls: { control1: { x: 1, y: 1 } } });
    expect(connections.handles('line').map((handle) => handle.kind)).toEqual(['source', 'target']);
    store.transact({ id: 'bent', origin: { kind: 'api' }, commands: [{ kind: 'update', collection: 'connectors', id: 'curve', changes: { waypoints: [{ x: 200, y: 300 }] } }] });
    expect(connections.handles('curve').map((handle) => handle.kind)).toContain('waypoint');
  });

  it('converts and resets paths', () => {
    const { connections } = setup();
    expect(connections.convertCommand('ab', 'orthogonal')).toEqual({ kind: 'path', id: 'ab', type: 'orthogonal', waypoints: [{ x: 200, y: 30 }], controls: null });
    expect(connections.convertCommand('ab', 'bezier')).toEqual({ kind: 'path', id: 'ab', type: 'bezier', waypoints: [], controls: null });
    expect(connections.convertCommand('ab', 'polyline')).toBeNull();
    expect(connections.convertCommand('missing', 'polyline')).toBeNull();
    expect(connections.resetCommand('ab')).toEqual({ kind: 'path', id: 'ab', waypoints: [], controls: null });
    expect(connections.resetCommand('bc')).toBeNull();
    expect(connections.resetCommand('missing')).toBeNull();
  });

  it('finds the end under a point', () => {
    const { connections } = setup();
    expect(connections.endpointAt({ x: 104, y: 30 }, 10)).toEqual(node('a', 'a-out'));
    expect(connections.endpointAt({ x: 98, y: 30 }, 10, { ports: false })).toEqual(node('a'));
    expect(connections.endpointAt({ x: 50, y: 30 }, 0)).toEqual(node('a'));
    expect(connections.endpointAt({ x: 620, y: 30 }, 0)).toEqual({ kind: 'point', point: { x: 620, y: 30 } });
    expect(connections.endpointAt({ x: 2000, y: 2000 }, 10)).toEqual({ kind: 'point', point: { x: 2000, y: 2000 } });
  });
});
