import { DiagramEditor, type DiagramModelInput, type DiagramScene, DiagramSceneCache, type DiagramStore, createDiagramStore } from '@tectra-ng/diagram/model';
import { DiagramLayoutController, validateDiagramLayoutResult } from './controller';
import { executeDiagramLayout } from './executor';
import { layeredDiagramLayout } from './layered';
import type { DiagramLayoutExecutor, DiagramLayoutProvider, DiagramLayoutResult } from './layout.types';
import { prepareDiagramLayout } from './prepare';
import { treeDiagramLayout } from './tree';
import { vennDiagramLayout } from './venn';
import { layoutInput, unit } from './spec-helpers';

const MODEL: DiagramModelInput = {
  nodes: [
    { id: 'a', type: 'rectangle', bounds: { x: 0, y: 0, width: 100, height: 40 }, ports: [{ id: 'a-out', position: { x: 100, y: 20 } }] },
    { id: 'b', type: 'rectangle', bounds: { x: 0, y: 0, width: 100, height: 40 }, ports: [{ id: 'b-in', position: { x: 50, y: 0 } }] },
    { id: 'c', type: 'rectangle', bounds: { x: 300, y: 300, width: 100, height: 40 } },
    { id: 'box', type: 'rectangle', bounds: { x: 600, y: 0, width: 400, height: 300 }, container: { sizing: 'fixed', padding: 10 } },
    { id: 'inner1', type: 'rectangle', parentId: 'box', bounds: { x: 20, y: 20, width: 80, height: 30 } },
    { id: 'inner2', type: 'rectangle', parentId: 'box', bounds: { x: 20, y: 20, width: 80, height: 30 } },
    { id: 'tag', type: 'rectangle', parentId: 'box', bounds: { x: 0, y: 0, width: 20, height: 20 }, attachment: { nodeId: 'box', side: 'top', offset: 0.5 } },
    { id: 'grow', type: 'rectangle', bounds: { x: 1200, y: 0, width: 100, height: 100 }, container: { sizing: 'children' } },
    { id: 'kid', type: 'rectangle', parentId: 'grow', bounds: { x: 10, y: 10, width: 40, height: 40 } },
    { id: 'shut', type: 'rectangle', bounds: { x: 1500, y: 0, width: 100, height: 100 }, container: { collapsed: true } },
    { id: 'tucked', type: 'rectangle', parentId: 'shut', bounds: { x: 900, y: 900, width: 40, height: 40 } },
    { id: 'oval', type: 'ellipse', bounds: { x: 1800, y: 0, width: 120, height: 120 } },
    { id: 'plain', type: 'rectangle', bounds: { x: 2000, y: 0, width: 100, height: 100 }, container: {} },
    { id: 'plainKid', type: 'rectangle', parentId: 'plain', bounds: { x: 30, y: 30, width: 20, height: 20 } },
  ],
  connectors: [
    { id: 'ab', type: 'straight', source: { kind: 'node', nodeId: 'a', portId: 'a-out' }, target: { kind: 'node', nodeId: 'b' }, labels: [{ id: 'ab-label', text: 'yes\nplease', position: { x: 0.5, y: 0 }, font: { size: 10 } }] },
    { id: 'bc', type: 'straight', source: { kind: 'node', nodeId: 'b' }, target: { kind: 'node', nodeId: 'c' }, labels: [{ id: 'bc-label', text: 'go', position: { x: 0.5, y: 0 } }] },
    { id: 'cb', type: 'straight', source: { kind: 'node', nodeId: 'c' }, target: { kind: 'node', nodeId: 'b', portId: 'b-in' } },
    { id: 'loose', type: 'straight', source: { kind: 'point', point: { x: 0, y: 0 } }, target: { kind: 'node', nodeId: 'c' } },
    { id: 'within', type: 'straight', source: { kind: 'node', nodeId: 'grow' }, target: { kind: 'node', nodeId: 'kid' } },
    { id: 'in', type: 'straight', source: { kind: 'node', nodeId: 'inner1' }, target: { kind: 'node', nodeId: 'inner2' } },
  ],
};

function setup(model: DiagramModelInput = MODEL, mode: 'managed' | 'controlled' = 'managed') {
  const created = createDiagramStore(model, { mode });
  if (!created.ok) {
    throw new Error(created.diagnostics.map((entry) => entry.message).join('; '));
  }
  const store = created.value;
  const cache = new DiagramSceneCache(store, store.getSnapshot().pages[0].id);
  const editor = new DiagramEditor(store, () => cache.scene);
  return { store, cache, editor };
}

function bounds(store: DiagramStore, id: string) {
  return store.getRecord('nodes', id)?.bounds;
}

describe('layout input', () => {
  it('captures top-level units, footprints, ports, labels and connectors between units', () => {
    const { store, cache } = setup();
    const input = prepareDiagramLayout(store, cache.scene, { direction: 'right' }, 'r1');
    expect(input.units.map((entry) => entry.id)).toEqual(['a', 'b', 'c', 'box', 'grow', 'shut', 'oval', 'plain']);
    expect(input.units.find((entry) => entry.id === 'shut')?.footprint.width).toBe(100);
    expect(input.units.find((entry) => entry.id === 'oval')?.ellipse).toBe(true);
    expect(input.units.find((entry) => entry.id === 'plain')?.rectangle).toBe(false);
    expect(prepareDiagramLayout(store, cache.scene, { parentId: 'plain' }, 'r3').container?.inner).toEqual({ x: 12, y: 12, width: 76, height: 76 });
    const up = prepareDiagramLayout(store, cache.scene, { direction: 'up' }, 'r4');
    expect(up.edges.find((edge) => edge.id === 'cb')?.targetOrder).toBeCloseTo(0.5);
    expect(input.units.find((entry) => entry.id === 'box')?.footprint.height).toBeGreaterThanOrEqual(300);
    expect(input.edges.map((edge) => edge.id)).toEqual(['ab', 'bc', 'cb']);
    expect(input.edges[1].label?.width).toBeCloseTo(23.6);
    expect(input.edges[0].sourceOrder).toBeCloseTo(0.5);
    expect(input.edges[0].label?.height).toBeCloseTo(32);
    expect(input.units.find((entry) => entry.id === 'a')?.rectangle).toBe(true);
    const down = prepareDiagramLayout(store, cache.scene, {}, 'r2');
    expect(down.edges[0].sourceOrder).toBe(1);
  });

  it('arranges the children of a container in its frame', () => {
    const { store, cache } = setup();
    const input = prepareDiagramLayout(store, cache.scene, { parentId: 'box', pinnedIds: ['inner1'] }, 'r1');
    expect(input.units.map((entry) => entry.id)).toEqual(['inner1', 'inner2']);
    expect(input.units[0]).toMatchObject({ fixed: true, footprint: { x: 20, y: 20, width: 80, height: 30 } });
    expect(input.container).toEqual({ id: 'box', inner: { x: 10, y: 10, width: 380, height: 280 } });
    expect(prepareDiagramLayout(store, cache.scene, { parentId: 'grow' }, 'r2').container).toEqual({ id: 'grow', inner: null });
  });

  it('pins a unit through its descendants and fixes locked records', () => {
    const { store, cache, editor } = setup();
    editor.configure({ constraints: new Map([['c', { locked: true }]]) });
    const input = prepareDiagramLayout(store, cache.scene, { pinnedIds: ['kid'] }, 'r1', editor);
    expect(input.units.filter((entry) => entry.fixed).map((entry) => entry.id)).toEqual(['c', 'grow']);
  });

  it('refuses scopes it cannot arrange', () => {
    const { store, cache } = setup();
    expect(() => prepareDiagramLayout(store, cache.scene, { pinnedIds: ['ghost'] }, 'r1')).toThrow('pinnedIds names ghost');
    expect(() => prepareDiagramLayout(store, cache.scene, { parentId: 'ghost' }, 'r1')).toThrow('not a visible node');
    expect(() => prepareDiagramLayout(store, cache.scene, { parentId: 'a' }, 'r1')).toThrow('not an expanded container');
    expect(() => prepareDiagramLayout(store, cache.scene, { parentId: 'shut' }, 'r1')).toThrow('not an expanded container');
    const singular = { ...cache.scene, nodes: new Map([...cache.scene.nodes].map(([id, node]) => [id, id === 'box' ? { ...node, transform: { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0 } } : node])) } as DiagramScene;
    expect(() => prepareDiagramLayout(store, singular, { parentId: 'box' }, 'r1')).toThrow('cannot be inverted');
    const crowded = { ...cache.scene, nodes: new Map(Array.from({ length: 10_001 }, (_, index) => [`n${index}`, { hidden: null, node: {} }])) } as unknown as DiagramScene;
    expect(() => prepareDiagramLayout(store, crowded, {}, 'r1')).toThrow('at most 10,000');
  });
});

describe('layout result checks', () => {
  const input = layoutInput([unit('a'), unit('b', 0, 100, 100, 40, { fixed: true })], [['a', 'b']]);
  const good: DiagramLayoutResult = {
    version: 1,
    requestId: 'r1',
    positions: [
      { id: 'a', x: 0, y: 0 },
      { id: 'b', x: 0, y: 100 },
    ],
    diagnostics: [],
  };

  it('accepts a sound result and explains what is wrong with others', () => {
    expect(validateDiagramLayoutResult(input, good, layeredDiagramLayout)).toBeNull();
    const check = (result: Partial<DiagramLayoutResult>, target = input, provider: DiagramLayoutProvider = layeredDiagramLayout) => validateDiagramLayoutResult(target, { ...good, ...result }, provider)?.message;
    expect(check({ requestId: 'other' })).toContain('another request');
    expect(check({ positions: [good.positions[0], good.positions[0]] })).toContain('twice');
    expect(check({ positions: [{ id: 'a', x: Number.NaN, y: 0 }, good.positions[1]] })).toContain('out of range');
    expect(check({ positions: [good.positions[1]] })).toContain('does not place a');
    expect(check({ positions: [good.positions[0], { id: 'b', x: 5, y: 100 }] })).toContain('fixed');
    expect(check({ positions: [...good.positions, { id: 'z', x: 900, y: 0 }] })).toContain('not in the scope');
    expect(check({ reversedEdges: ['nope'] })).toContain('connectors');
    expect(check({ positions: [{ id: 'a', x: 0, y: 90 }, good.positions[1]] })).toContain('overlap');
    expect(check({ positions: [{ id: 'a', x: 0, y: 90 }, good.positions[1]] }, input, vennDiagramLayout)).toBeUndefined();
    expect(check({}, { ...input, container: { id: 'box', inner: { x: 0, y: 0, width: 50, height: 50 } } })).toContain('container');
  });
});

describe('layout controller', () => {
  it('commits every moved position as one undo step and reports noop next time', async () => {
    const { store, cache, editor } = setup();
    const controller = new DiagramLayoutController(store, () => cache.scene, executeDiagramLayout, editor);
    const states: string[] = [];
    controller.subscribe((state) => states.push(state.status));
    const result = await controller.start({}, layeredDiagramLayout);
    expect(result.status).toBe('committed');
    expect(states[0]).toBe('running');
    expect(bounds(store, 'b')?.y).toBeGreaterThan(bounds(store, 'a')?.y ?? 0);
    expect(controller.getSnapshot()).toBe(result);
    expect((await controller.start({}, layeredDiagramLayout)).status).toBe('noop');
    store.undo('undo-layout');
    expect(bounds(store, 'b')).toEqual({ x: 0, y: 0, width: 100, height: 40 });
    controller.dispose();
    expect((await controller.start()).status).toBe('noop');
  });

  it('reports failures of the input, the provider and the executor', async () => {
    const { store, cache } = setup();
    const controller = new DiagramLayoutController(store, () => cache.scene);
    expect((await controller.start({ pinnedIds: ['ghost'] })).diagnostics[0].code).toBe('invalid-input');
    expect((await controller.start({}, treeDiagramLayout)).diagnostics[0].message).toContain('one parent');
    const broken: DiagramLayoutExecutor = () => {
      throw new Error('no executor');
    };
    expect((await new DiagramLayoutController(store, () => cache.scene, broken).start()).diagnostics[0]).toEqual({ code: 'execution', message: 'no executor' });
    const budget: DiagramLayoutExecutor = () => {
      const error = new Error('too much');
      error.name = 'budget';
      return { result: Promise.reject(error), cancel: () => undefined };
    };
    expect((await new DiagramLayoutController(store, () => cache.scene, budget).start()).diagnostics[0].code).toBe('budget');
    const odd: DiagramLayoutExecutor = () => ({ result: Promise.reject('odd'), cancel: () => undefined });
    expect((await new DiagramLayoutController(store, () => cache.scene, odd).start()).diagnostics[0]).toEqual({ code: 'execution', message: 'The layout failed.' });
    const refusing: DiagramLayoutProvider = { ...layeredDiagramLayout, id: 'refusing', create: (input) => (function* () { yield* []; return { version: 1 as const, requestId: input.requestId, positions: [], diagnostics: [{ code: 'constraint' as const, message: 'nope' }] }; })() };
    expect((await controller.start({}, refusing)).diagnostics[0].message).toBe('nope');
    const wrong: DiagramLayoutProvider = { ...layeredDiagramLayout, id: 'wrong', create: (input) => (function* () { yield* []; return { version: 1 as const, requestId: input.requestId, positions: [], diagnostics: [] }; })() };
    expect((await controller.start({}, wrong)).diagnostics[0].message).toContain('does not place');
  });

  it('marks a result stale when the store or the geometry changed while it ran', async () => {
    const { store, cache } = setup();
    let release: () => void = () => undefined;
    const slow: DiagramLayoutExecutor = (provider, input, progress) => {
      const job = executeDiagramLayout(provider, input, progress);
      return { result: new Promise<DiagramLayoutResult>((resolve) => (release = () => void job.result.then(resolve))), cancel: job.cancel };
    };
    const controller = new DiagramLayoutController(store, () => cache.scene, slow);
    const edited = controller.start();
    store.transact({ id: 'edit', origin: { kind: 'user' }, commands: [{ kind: 'update', collection: 'nodes', id: 'c', changes: { bounds: { x: 900, y: 900, width: 100, height: 40 } } }] });
    release();
    expect((await edited).diagnostics[0].code).toBe('stale');
    const measured = controller.start();
    cache.setMeasurement('a', { width: 300, height: 300 });
    release();
    expect((await measured).diagnostics[0].code).toBe('stale');
    cache.setMeasurement('a', null);
  });

  it('fails as stale when the scope disappears and when the store refuses', async () => {
    const { store, cache } = setup();
    let scene: DiagramScene = cache.scene;
    let release: () => void = () => undefined;
    const slow: DiagramLayoutExecutor = (provider, input, progress) => {
      const job = executeDiagramLayout(provider, input, progress);
      return { result: new Promise<DiagramLayoutResult>((resolve) => (release = () => void job.result.then(resolve))), cancel: job.cancel };
    };
    const controller = new DiagramLayoutController(store, () => scene, slow);
    const gone = controller.start({ parentId: 'box' });
    scene = { ...scene, nodes: new Map([...scene.nodes].filter(([id]) => id !== 'box')) };
    release();
    expect((await gone).diagnostics[0].code).toBe('stale');
  });

  it('cancels a run, replaces a running one and leaves a controlled store pending', async () => {
    const { store, cache } = setup();
    const controller = new DiagramLayoutController(store, () => cache.scene);
    const first = controller.start();
    controller.cancel();
    expect((await first).status).toBe('cancelled');
    controller.cancel();
    const older = controller.start();
    const newer = controller.start();
    expect((await older).status).toBe('cancelled');
    expect((await newer).status).toBe('committed');
    const late = controller.start({}, { ...layeredDiagramLayout, create: (input) => (function* () { yield { phase: 'x', completed: 0, total: 1 }; return layeredDiagramLayout.create(input).next().value as DiagramLayoutResult; })() });
    controller.dispose();
    expect((await late).status).toBe('cancelled');
    const controlled = setup(MODEL, 'controlled');
    expect((await new DiagramLayoutController(controlled.store, () => controlled.cache.scene).start()).status).toBe('pending');
  });

  it('keeps a result that the store rejects from becoming a commit', async () => {
    const { store, cache } = setup();
    const refusing = { ...store, revision: store.revision, getOrder: store.getOrder.bind(store), getRecord: store.getRecord.bind(store), transact: () => ({ status: 'rejected' as const, transactionId: 'x', revision: store.revision, diagnostics: [{ code: 'invalid-command' as const, path: '', message: 'Read-only.' }] }) } as unknown as DiagramStore;
    expect((await new DiagramLayoutController(refusing, () => cache.scene).start()).diagnostics[0].message).toBe('Read-only.');
    const stale = { ...refusing, transact: () => ({ status: 'stale' as const, transactionId: 'x', revision: 1, diagnostics: [] }) } as unknown as DiagramStore;
    expect((await new DiagramLayoutController(stale, () => cache.scene).start()).diagnostics[0].code).toBe('stale');
    const noop = { ...refusing, transact: () => ({ status: 'noop' as const, transactionId: 'x', revision: 1, diagnostics: [] }) } as unknown as DiagramStore;
    expect((await new DiagramLayoutController(noop, () => cache.scene).start()).status).toBe('noop');
  });

  it('reports reversed connectors of a cycle', async () => {
    const { store, cache } = setup({
      nodes: ['p', 'q'].map((id, index) => ({ id, type: 'rectangle', bounds: { x: index * 10, y: 0, width: 50, height: 30 } })),
      connectors: [
        { id: 'pq', type: 'straight', source: { kind: 'node', nodeId: 'p' }, target: { kind: 'node', nodeId: 'q' } },
        { id: 'qp', type: 'straight', source: { kind: 'node', nodeId: 'q' }, target: { kind: 'node', nodeId: 'p' } },
      ],
    });
    const controller = new DiagramLayoutController(store, () => cache.scene);
    expect((await controller.start()).reversedEdges).toEqual(['qp']);
    expect((await controller.start()).reversedEdges).toEqual(['qp']);
  });
});

