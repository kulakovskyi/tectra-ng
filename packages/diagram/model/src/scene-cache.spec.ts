import type { DiagramNode, DiagramNodeInput } from './model.types';
import { createDiagramScene } from './scene';
import { DiagramSceneCache } from './scene-cache';
import { createDiagramStore, type DiagramStore } from './store';

const box = (id: string, x: number, y: number, extra: Partial<DiagramNodeInput> = {}): DiagramNodeInput => ({ id, type: 'task', bounds: { x, y, width: 100, height: 50 }, ...extra });

function store(): DiagramStore {
  const result = createDiagramStore({
    nodes: [
      box('a', 0, 0),
      box('b', 300, 0),
      box('round', 600, 0, { type: 'ellipse' }),
      box('frame', -100, -100, { type: 'frame', frame: true, bounds: { x: -100, y: -100, width: 1000, height: 400 } }),
      box('group', 0, 200, { type: 'container', container: { clip: true }, bounds: { x: 0, y: 200, width: 200, height: 100 } }),
      box('peek', 150, 50, { parentId: 'group' }),
    ],
    connectors: [{ id: 'ab', type: 'straight', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'b' } }],
  });
  if (!result.ok) {
    throw new Error('fixture');
  }
  return result.value;
}

const move = (id: string, x: number, y: number) => ({ kind: 'update' as const, collection: 'nodes' as const, id, changes: { bounds: { x, y, width: 100, height: 50 } } });

describe('DiagramSceneCache', () => {
  it('picks bodies, connectors, frame borders and respects clipping', () => {
    const cache = new DiagramSceneCache(store(), 'page');
    expect(cache.pick({ x: 50, y: 25 })).toEqual({ kind: 'node', id: 'a' });
    expect(cache.pick({ x: 200, y: 26 })).toEqual({ kind: 'connector', id: 'ab' });
    expect(cache.pick({ x: 602, y: 2 })).toBeNull();
    expect(cache.pick({ x: -100, y: 0 })).toEqual({ kind: 'node', id: 'frame' });
    expect(cache.pick({ x: 450, y: 150 })).toBeNull();
    expect(cache.pick({ x: 170, y: 270 })).toEqual({ kind: 'node', id: 'peek' });
    expect(cache.pick({ x: 230, y: 270 })).toBeNull();
    expect(cache.pick({ x: 20, y: 220 })).toEqual({ kind: 'node', id: 'group' });
    expect(cache.query({ x: 0, y: 0, width: 400, height: 60 })).toEqual({ nodes: ['a', 'b', 'frame'], connectors: ['ab'] });
    cache.dispose();
  });

  it('follows commits incrementally and rebuilds on structural changes', () => {
    const target = store();
    const cache = new DiagramSceneCache(target, 'page');
    const scenes: number[] = [];
    const stop = cache.subscribe((scene) => scenes.push(scene.nodes.size));
    const before = cache.scene;
    target.transact({ id: 't1', origin: { kind: 'user' }, commands: [move('a', 0, 100)] });
    expect(cache.scene.nodes.get('b')).toBe(before.nodes.get('b'));
    expect(cache.scene.connectors.get('ab')?.source.point.y).toBeCloseTo(108.333, 2);
    expect(cache.pick({ x: 50, y: 125 })).toEqual({ kind: 'node', id: 'a' });
    expect(cache.pick({ x: 50, y: 25 })).toBeNull();
    target.transact({ id: 't2', origin: { kind: 'user' }, commands: [{ kind: 'add', collection: 'nodes', record: { ...(cache.scene.nodes.get('a')?.node as DiagramNode), id: 'c', bounds: { x: 0, y: 500, width: 10, height: 10 } } }] });
    expect(cache.scene.nodes.has('c')).toBe(true);
    target.transact({ id: 't3', origin: { kind: 'user' }, commands: [{ kind: 'update', collection: 'nodes', id: 'peek', changes: { parentId: undefined } }] });
    expect(cache.scene.nodes.get('peek')?.depth).toBe(0);
    target.transact({ id: 't4', origin: { kind: 'user' }, commands: [{ kind: 'update', collection: 'layers', id: 'layer', changes: { visible: false } }] });
    expect(cache.query({ x: -1000, y: -1000, width: 5000, height: 5000 })).toEqual({ nodes: [], connectors: [] });
    stop();
    target.transact({ id: 't5', origin: { kind: 'user' }, commands: [{ kind: 'reorder', collection: 'nodes', ids: [...target.getOrder('nodes')].reverse() }] });
    expect(scenes).toEqual([6, 7, 7, 7]);
    cache.dispose();
    target.transact({ id: 't6', origin: { kind: 'user' }, commands: [move('b', 1, 1)] });
    expect(cache.scene.nodes.get('b')?.worldBounds.x).toBe(300);
  });

  it('applies measurements without touching the model', () => {
    const target = store();
    const cache = new DiagramSceneCache(target, 'page');
    cache.setMeasurement('a', { width: 200, height: 50 });
    cache.setMeasurement('a', { width: 200, height: 50 });
    expect(cache.scene.nodes.get('a')?.localBounds.width).toBe(200);
    expect(cache.pick({ x: 180, y: 10 })).toEqual({ kind: 'node', id: 'a' });
    cache.setMeasurement('a', null);
    cache.setMeasurement('a', null);
    expect(cache.scene.nodes.get('a')?.localBounds.width).toBe(100);
    cache.setPortMeasurement('p', 'a', { x: 1, y: 1 });
    cache.setPortMeasurement('p', 'a', null);
    expect(target.getRecord('nodes', 'a')?.bounds.width).toBe(100);
    cache.dispose();
    cache.setMeasurement('b', { width: 1, height: 1 });
    expect(cache.scene.nodes.get('b')?.localBounds.width).toBe(100);
  });

  it('updates only the moved node, its connectors and the one it lands on, faster than a full scene', () => {
    const nodes = Array.from({ length: 3000 }, (_, index) => box(`n${index}`, (index % 60) * 150, Math.floor(index / 60) * 100));
    const connectors = Array.from({ length: 2999 }, (_, index) => ({ id: `c${index}`, type: 'orthogonal' as const, source: { kind: 'node' as const, nodeId: `n${index}` }, target: { kind: 'node' as const, nodeId: `n${index + 1}` } }));
    const created = createDiagramStore({ nodes, connectors });
    if (!created.ok) {
      throw new Error('fixture');
    }
    const cache = new DiagramSceneCache(created.value, 'page');
    const before = cache.scene;
    const fastest = (runs: number, work: (run: number) => void) =>
      Math.min(
        ...Array.from({ length: runs }, (_, run) => {
          const started = performance.now();
          work(run);
          return performance.now() - started;
        }),
      );
    const update = fastest(20, (step) => created.value.transact({ id: `drag-${step}`, origin: { kind: 'user' }, commands: [move('n100', step * 3, 0)] }));
    const rebuild = fastest(3, () => createDiagramScene(created.value.getSnapshot(), 'page'));
    expect(update).toBeLessThan(rebuild);
    expect([...cache.scene.nodes].filter(([id, node]) => before.nodes.get(id) !== node).map(([id]) => id)).toEqual(['n100']);
    expect([...cache.scene.connectors].filter(([id, connector]) => before.connectors.get(id) !== connector).map(([id]) => id)).toEqual(['c0', 'c99', 'c100']);
    expect(cache.pick({ x: 57 + 50, y: 25 })).toEqual({ kind: 'node', id: 'n100' });
    cache.dispose();
  }, 60_000);

  it('selects by area: node boxes and crossing connector paths', () => {
    const cache = new DiagramSceneCache(store(), 'page');
    expect(cache.area({ x: 180, y: 0, width: 40, height: 60 })).toEqual({ nodes: ['frame'], connectors: ['ab'] });
    expect(cache.area({ x: 120, y: 20, width: 20, height: 20 })).toEqual({ nodes: ['frame'], connectors: ['ab'] });
    expect(cache.area({ x: 120, y: 30, width: 20, height: 20 })).toEqual({ nodes: ['frame'], connectors: [] });
    expect(cache.area({ x: 180, y: 0, width: 40, height: 20 })).toEqual({ nodes: ['frame'], connectors: [] });
    expect(cache.area({ x: 40, y: 10, width: 10, height: 10 }).nodes).toEqual(['a', 'frame']);
    cache.dispose();
  });
});
