import { DiagramConnections } from './connections';
import { DiagramEditor } from './editor';
import type { DiagramConnectorInput, DiagramModelInput, DiagramNodeInput } from './model.types';
import { createDiagramModel } from './normalize';
import { diagramPolylinePath, flattenDiagramPath } from './path';
import { routeDiagramConnectors } from './routing';
import { type DiagramSceneOptions, createDiagramScene, updateDiagramScene } from './scene';
import { DiagramSceneCache } from './scene-cache';
import { createDiagramStore } from './store';

const node = (id: string, x: number, y: number, extra: Partial<DiagramNodeInput> = {}): DiagramNodeInput => ({ id, type: 'rectangle', bounds: { x, y, width: 100, height: 60 }, ...extra });
const link = (id: string, source: string, target: string, extra: Partial<DiagramConnectorInput> = {}): DiagramConnectorInput => ({
  id,
  type: 'orthogonal',
  source: { kind: 'node', nodeId: source },
  target: { kind: 'node', nodeId: target },
  ...extra,
});

function scene(input: DiagramModelInput, options: DiagramSceneOptions = {}) {
  const created = createDiagramModel(input);
  if (!created.ok) {
    throw new Error(created.diagnostics.map((item) => `${item.path} ${item.message}`).join('\n'));
  }
  return createDiagramScene(created.value, 'page', options);
}

const points = (result: ReturnType<typeof scene>, id: string) => flattenDiagramPath(result.connectors.get(id)?.path ?? { segments: [] });

function clearOf(result: ReturnType<typeof scene>, id: string, nodeId: string): boolean {
  const box = result.nodes.get(nodeId)?.worldBounds;
  if (!box) {
    return false;
  }
  const list = points(result, id);
  for (let index = 1; index < list.length; index += 1) {
    const a = list[index - 1];
    const b = list[index];
    for (let t = 0; t <= 1; t += 0.05) {
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      if (x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height) {
        return false;
      }
    }
  }
  return true;
}

describe('connector routing', () => {
  it('keeps clear paths and routes around nodes in the way', () => {
    const clear = scene({ nodes: [node('a', 0, 0), node('b', 300, 0)], connectors: [link('ab', 'a', 'b')] });
    expect(clear.connectors.get('ab')?.routing).toEqual({ status: 'settled', issues: [] });
    expect(points(clear, 'ab')).toEqual([
      { x: 100, y: 30 },
      { x: 300, y: 30 },
    ]);
    const blocked = scene({ nodes: [node('a', 0, 0), node('wall', 160, -40, { bounds: { x: 160, y: -40, width: 60, height: 140 } }), node('b', 300, 0)], connectors: [link('ab', 'a', 'b')] });
    expect(blocked.connectors.get('ab')?.routing?.status).toBe('settled');
    expect(clearOf(blocked, 'ab', 'wall')).toBe(true);
    const list = points(blocked, 'ab');
    expect(list[0]).toEqual({ x: 100, y: 30 });
    expect(list[list.length - 1]).toEqual({ x: 300, y: 30 });
    expect(list.every((point, index) => index === 0 || point.x === list[index - 1].x || point.y === list[index - 1].y)).toBe(true);
  });

  it('rounds routed paths and keeps their bends for editing', () => {
    const input = { nodes: [node('a', 0, 0), node('wall', 160, -40, { bounds: { x: 160, y: -40, width: 60, height: 140 } }), node('b', 300, 0)], connectors: [link('ab', 'a', 'b', { cornerRadius: 12 })] };
    const created = createDiagramModel(input);
    const model = created.ok ? created.value : (undefined as never);
    const first = createDiagramScene(model, model.pages[0].id);
    const entry = first.connectors.get('ab');
    expect(entry?.path.segments.some((segment) => segment.kind === 'cubic')).toBe(true);
    expect(entry?.corners?.[0]).toEqual({ x: 100, y: 30 });
    expect(entry?.corners?.every((point, index, list) => index === 0 || point.x === list[index - 1].x || point.y === list[index - 1].y)).toBe(true);
    const again = updateDiagramScene(first, model, new Set(['wall']));
    expect(again.connectors.get('ab')).toBe(entry);
    const external = scene(input, { routes: new Map([['ab', diagramPolylinePath([{ x: 100, y: 30 }, { x: 130, y: 30 }, { x: 130, y: 120 }, { x: 300, y: 120 }])]]) });
    expect(external.connectors.get('ab')?.corners).toHaveLength(4);
  });

  it('leaves ports on their side and keeps manual bends as anchors', () => {
    const result = scene(
      {
        nodes: [
          node('a', 0, 0, { ports: [{ id: 'a-out', position: { x: 0.5, y: 0 }, mode: 'dynamic' }] }),
          node('wall', 160, -60, { bounds: { x: 160, y: -60, width: 40, height: 180 } }),
          node('b', 300, 0),
        ],
        connectors: [link('ab', 'a', 'b', { source: { kind: 'node', nodeId: 'a', portId: 'a-out' } }), link('bent', 'a', 'b', { waypoints: [{ x: 250, y: 200 }] })],
      },
      { routing: { portSides: new Map([['a-out', 'top']]) } },
    );
    const ab = points(result, 'ab');
    expect(ab[0]).toEqual({ x: 50, y: 0 });
    expect(ab[1].x).toBe(50);
    expect(ab[1].y).toBeLessThan(0);
    expect(clearOf(result, 'ab', 'wall')).toBe(true);
    const bent = points(result, 'bent');
    expect(bent.some((point, index) => index > 0 && point.y === 200 && bent[index - 1].y === 200 && Math.min(point.x, bent[index - 1].x) <= 250 && Math.max(point.x, bent[index - 1].x) >= 250)).toBe(true);
  });

  it('turns ports of rotated nodes and docks bodies on the side facing out', () => {
    const result = scene(
      {
        nodes: [node('a', 0, 0, { rotation: 90, ports: [{ id: 'p', position: { x: 1, y: 0.5 }, mode: 'dynamic' }] }), node('wall', 140, -60, { bounds: { x: 140, y: -60, width: 40, height: 140 } }), node('b', 300, 0)],
        connectors: [link('ab', 'a', 'b', { source: { kind: 'node', nodeId: 'a', portId: 'p' } }), link('body', 'b', 'a')],
      },
      { routing: { portSides: new Map([['p', 'right']]) } },
    );
    const ab = points(result, 'ab');
    expect(ab[1].x).toBeCloseTo(ab[0].x);
    expect(ab[1].y).toBeGreaterThan(ab[0].y);
    expect(clearOf(result, 'body', 'wall')).toBe(true);
  });

  it('reports blocked ends and exhausted budgets with the unrouted path', () => {
    const boxed = scene({
      nodes: [node('a', 0, 0), node('cage', -30, -30, { bounds: { x: -30, y: -30, width: 40, height: 40 } }), node('wall', 150, -400, { bounds: { x: 150, y: -400, width: 40, height: 900 } }), node('b', 300, 0)],
      connectors: [link('ab', 'a', 'b', { source: { kind: 'node', nodeId: 'a' } })],
    });
    expect(boxed.connectors.get('ab')?.routing).toMatchObject({ status: 'fallback' });
    const budget = scene({ nodes: [node('a', 0, 0), node('wall', 160, -40, { bounds: { x: 160, y: -40, width: 60, height: 140 } }), node('b', 300, 0)], connectors: [link('ab', 'a', 'b')] }, { routing: { maxStates: 2 } });
    expect(budget.connectors.get('ab')?.routing).toEqual({ status: 'fallback', issues: ['budget'] });
    const walled = scene(
      { nodes: [node('a', 0, 0), node('wall', 160, -400, { bounds: { x: 160, y: -400, width: 60, height: 900 } }), node('b', 300, 0)], connectors: [link('ab', 'a', 'b')] },
      { routing: { searchMargin: 20 } },
    );
    expect(walled.connectors.get('ab')?.routing).toEqual({ status: 'fallback', issues: ['blocked'] });
  });

  it('curves automatic Bézier connectors through a clear corridor and keeps explicit controls', () => {
    const result = scene({
      nodes: [node('a', 0, 0), node('wall', 160, -40, { bounds: { x: 160, y: -40, width: 60, height: 140 } }), node('b', 300, 0)],
      connectors: [
        link('curve', 'a', 'b', { type: 'bezier' }),
        link('fixed', 'a', 'b', { type: 'bezier', controls: { control1: { x: 150, y: 30 }, control2: { x: 250, y: 30 } } }),
        link('line', 'a', 'b', { type: 'straight' }),
      ],
    });
    const curve = result.connectors.get('curve');
    expect(curve?.routing?.status).toBe('settled');
    expect(curve?.path.segments.some((segment) => segment.kind === 'cubic')).toBe(true);
    expect(clearOf(result, 'curve', 'wall')).toBe(true);
    expect(result.connectors.get('fixed')?.routing).toBeNull();
    expect(result.connectors.get('line')?.routing).toBeNull();
  });

  it('separates parallel runs and bridges crossings', () => {
    const result = scene({
      nodes: [
        node('a', 0, 0),
        node('a2', 0, 100),
        node('wall', 160, -60, { bounds: { x: 160, y: -60, width: 60, height: 280 } }),
        node('b', 300, 0),
        node('b2', 300, 100),
      ],
      connectors: [link('one', 'a', 'b'), link('two', 'a2', 'b2')],
    });
    const one = points(result, 'one');
    const two = points(result, 'two');
    const runs = (list: typeof one) => list.slice(1, -1).map((point) => `${point.x},${point.y}`);
    expect(runs(one).filter((point) => runs(two).includes(point))).toEqual([]);
    const crossing = scene({
      nodes: [node('top', 0, -300), node('bottom', 0, 300), node('left', -300, 0), node('right', 300, 0)],
      connectors: [link('down', 'top', 'bottom', { type: 'straight' }), link('across', 'left', 'right')],
    });
    const hop = crossing.connectors.get('across')?.path.segments.find((segment) => segment.kind === 'cubic');
    expect(hop).toMatchObject({ from: { x: 45, y: 30 }, to: { x: 55, y: 30 } });
    expect(scene({ nodes: [node('top', 0, -300), node('bottom', 0, 300), node('left', -300, 0), node('right', 300, 0)], connectors: [link('down', 'top', 'bottom', { type: 'straight' }), link('across', 'left', 'right')] }, { routing: { bridgeRadius: 0 } }).connectors.get('across')?.path.segments).toHaveLength(1);
  });

  it('draws shared buses for trees and falls back when the tree does not fit', () => {
    const tree: DiagramModelInput = {
      nodes: [node('lead', 200, 0), node('one', 0, 200), node('two', 200, 200), node('three', 400, 200)],
      connectors: [link('l1', 'lead', 'one'), link('l2', 'lead', 'two'), link('l3', 'lead', 'three')],
    };
    const down = scene(tree, { routing: { bus: {} } });
    expect(down.connectors.get('l1')?.routing).toEqual({ status: 'bus', issues: [] });
    expect(points(down, 'l1')).toEqual([
      { x: 250, y: 60 },
      { x: 250, y: 130 },
      { x: 50, y: 130 },
      { x: 50, y: 200 },
    ]);
    expect(points(down, 'l2')).toEqual([
      { x: 250, y: 60 },
      { x: 250, y: 200 },
    ]);
    const near = scene(tree, { routing: { bus: { alignment: 0, connectorIds: ['l1', 'l3'] } } });
    expect(points(near, 'l3')[1]).toEqual({ x: 250, y: 70 });
    expect(near.connectors.get('l2')?.routing?.status).toBe('settled');
    const right = scene(
      { nodes: [node('lead', 0, 100), node('one', 300, 0), node('two', 300, 200)], connectors: [link('l1', 'lead', 'one'), link('l2', 'lead', 'two')] },
      { routing: { bus: { direction: 'right', alignment: 2 } } },
    );
    expect(points(right, 'l1')[1].x).toBe(290);
    const up = scene({ nodes: [node('lead', 200, 300), node('one', 0, 0), node('two', 400, 0)], connectors: [link('l1', 'lead', 'one'), link('l2', 'lead', 'two')] }, { routing: { bus: { direction: 'up' } } });
    expect(points(up, 'l1')[0]).toEqual({ x: 250, y: 300 });
    const left = scene({ nodes: [node('lead', 400, 100), node('one', 0, 0), node('two', 0, 200)], connectors: [link('l1', 'lead', 'one'), link('l2', 'lead', 'two')] }, { routing: { bus: { direction: 'left' } } });
    expect(points(left, 'l1')[0]).toEqual({ x: 400, y: 130 });
    const tight = scene({ nodes: [node('lead', 200, 0), node('one', 0, 40), node('two', 400, 40)], connectors: [link('l1', 'lead', 'one'), link('l2', 'lead', 'two')] }, { routing: { bus: {} } });
    expect(tight.connectors.get('l1')?.routing?.issues).toContain('bus-constraint');
    const twoParents = scene(
      { nodes: [node('p1', 0, 0), node('p2', 300, 0), node('c', 150, 300)], connectors: [link('x', 'p1', 'c'), link('y', 'p2', 'c')] },
      { routing: { bus: {} } },
    );
    expect(twoParents.connectors.get('x')?.routing?.issues).toContain('bus-constraint');
    const loop = scene({ nodes: [node('p', 0, 0), node('q', 300, 300)], connectors: [link('x', 'p', 'q'), link('y', 'q', 'p')] }, { routing: { bus: {} } });
    expect(loop.connectors.get('x')?.routing?.issues).toContain('bus-constraint');
    const plain = scene(tree, { routing: { enabled: false, bus: { connectorIds: [] } } });
    expect(plain.connectors.get('l1')?.routing).toEqual({ status: 'settled', issues: [] });
    const off = scene(tree, { routing: { enabled: false } });
    expect(off.connectors.get('l1')?.routing).toBeNull();
    const failed = scene({ nodes: [node('p1', 0, 0), node('p2', 300, 0), node('c', 150, 300)], connectors: [link('x', 'p1', 'c'), link('y', 'p2', 'c')] }, { routing: { enabled: false, bus: {} } });
    expect(failed.connectors.get('x')?.routing).toEqual({ status: 'fallback', issues: ['bus-constraint'] });
  });

  it('uses application routes and path type overrides', () => {
    const route = { segments: [{ kind: 'line' as const, from: { x: 100, y: 30 }, to: { x: 300, y: 30 } }] };
    const result = scene(
      { nodes: [node('a', 0, 0), node('b', 300, 0)], connectors: [link('ab', 'a', 'b', { type: 'polyline' }), link('kind', 'a', 'b', { type: 'polyline' })] },
      { routes: new Map([['ab', route]]), connectorKinds: new Map([['kind', 'orthogonal']]) },
    );
    expect(result.connectors.get('ab')).toMatchObject({ path: route, routing: { status: 'external', issues: [] } });
    expect(result.connectors.get('kind')?.routing?.status).toBe('settled');
    const created = createDiagramStore({ nodes: [node('a', 0, 0), node('b', 300, 0)], connectors: [link('ab', 'a', 'b', { type: 'polyline' })] });
    if (!created.ok) {
      throw new Error('fixture');
    }
    const cache = new DiagramSceneCache(created.value, 'page', { routes: new Map([['ab', route]]) });
    const connections = new DiagramConnections(cache, new DiagramEditor(created.value, () => cache.scene));
    expect(connections.handles('ab').map((handle) => handle.kind)).toEqual(['source', 'target']);
    expect(connections.availability({ kind: 'path', id: 'ab', waypoints: [{ x: 1, y: 1 }] }).diagnostics[0].message).toBe('The application owns the route of this connector.');
  });

  it('routes provisionally while previews are shown and later when deferred', () => {
    const created = createDiagramStore({ nodes: [node('a', 0, 0), node('wall', 160, -40, { bounds: { x: 160, y: -40, width: 60, height: 140 } }), node('b', 300, 0)], connectors: [link('ab', 'a', 'b')] });
    if (!created.ok) {
      throw new Error('fixture');
    }
    const store = created.value;
    const cache = new DiagramSceneCache(store, 'page');
    expect(cache.scene.connectors.get('ab')?.routing?.status).toBe('settled');
    cache.setPreviews(new Map([['b', { bounds: { x: 320, y: 0, width: 100, height: 60 }, rotation: 0 }]]));
    expect(cache.scene.connectors.get('ab')?.routing).toEqual({ status: 'provisional', issues: ['provisional'] });
    expect(cache.routingPending).toBe(false);
    cache.clearPreviews();
    expect(cache.scene.connectors.get('ab')?.routing?.status).toBe('settled');
    cache.setSceneSettings({ routing: { deferred: true } });
    expect(cache.sceneSettings.routing?.deferred).toBe(true);
    expect(cache.routingPending).toBe(true);
    cache.setPreviews(new Map([['b', { bounds: { x: 320, y: 0, width: 100, height: 60 }, rotation: 0 }]]));
    cache.settleRouting();
    expect(cache.routingPending).toBe(true);
    cache.clearPreviews();
    cache.settleRouting();
    expect(cache.routingPending).toBe(false);
    expect(cache.scene.connectors.get('ab')?.routing?.status).toBe('settled');
    cache.settleRouting();
    store.transact({ id: 'move', origin: { kind: 'user' }, commands: [{ kind: 'update', collection: 'nodes', id: 'b', changes: { bounds: { x: 310, y: 0, width: 100, height: 60 } } }] });
    expect(cache.routingPending).toBe(true);
    const settledBefore = cache.scene.connectors.get('ab');
    cache.settleRouting();
    expect(cache.scene.connectors.get('ab')).not.toBe(settledBefore);
    store.transact({ id: 'far', origin: { kind: 'user' }, commands: [{ kind: 'update', collection: 'nodes', id: 'a', changes: { data: { note: 'x' } } }] });
    cache.dispose();
    expect(cache.routingPending).toBe(false);
    cache.setSceneSettings({});
  });

  it('reuses routes far from a change', () => {
    const created = createDiagramStore({
      nodes: [node('a', 0, 0), node('wall', 160, -40, { bounds: { x: 160, y: -40, width: 60, height: 140 } }), node('b', 300, 0), node('far', 5000, 5000), node('far2', 5300, 5000)],
      connectors: [link('ab', 'a', 'b'), link('ff', 'far', 'far2')],
    });
    if (!created.ok) {
      throw new Error('fixture');
    }
    const cache = new DiagramSceneCache(created.value, 'page');
    const before = cache.scene.connectors.get('ab');
    created.value.transact({ id: 'nudge', origin: { kind: 'user' }, commands: [{ kind: 'update', collection: 'nodes', id: 'far2', changes: { bounds: { x: 5310, y: 5000, width: 100, height: 60 } } }] });
    expect(cache.scene.connectors.get('ab')).toBe(before);
    cache.dispose();
  });

  it('routes nothing when asked for provisional paths', () => {
    const base = { segments: [{ kind: 'line' as const, from: { x: 0, y: 0 }, to: { x: 10, y: 0 } }] };
    const results = routeDiagramConnectors(
      [{ id: 'x', type: 'orthogonal', base, waypoints: [], explicitControls: false, source: { point: { x: 0, y: 0 } }, target: { point: { x: 10, y: 0 } }, ignore: new Set() }],
      () => [],
      [],
      {},
      true,
    );
    expect(results.get('x')).toEqual({ path: base, routing: { status: 'provisional', issues: ['provisional'] } });
    const free = routeDiagramConnectors(
      [{ id: 'x', type: 'orthogonal', base, waypoints: [], explicitControls: false, source: { point: { x: 0, y: 0 } }, target: { point: { x: 10, y: 0 } }, ignore: new Set() }],
      () => [{ id: 'block', bounds: { x: 2, y: -5, width: 4, height: 10 } }],
      [],
      { clearance: Number.NaN, maxObstacles: 0 },
      false,
    );
    expect(free.get('x')?.routing.status).not.toBe('provisional');
  });

  it('routes free ends, nested connectors and vertical runs', () => {
    const base = (from: { x: number; y: number }, to: { x: number; y: number }) => ({ segments: [{ kind: 'line' as const, from, to }] });
    const wall = { id: 'wall', bounds: { x: 40, y: -50, width: 20, height: 100 } };
    const free = routeDiagramConnectors(
      [
        { id: 'free', type: 'orthogonal', base: base({ x: 0, y: 0 }, { x: 100, y: 0 }), waypoints: [], explicitControls: false, source: { point: { x: 0, y: 0 }, direction: { x: 0, y: 0 } }, target: { point: { x: 100, y: 0 } }, ignore: new Set() },
        { id: 'down', type: 'orthogonal', base: base({ x: 0, y: -200 }, { x: 0, y: 200 }), waypoints: [], explicitControls: false, source: { point: { x: 0, y: -200 } }, target: { point: { x: 0, y: 200 } }, ignore: new Set() },
        { id: 'curve', type: 'bezier', base: base({ x: 0, y: 0 }, { x: 100, y: 0 }), waypoints: [], explicitControls: false, source: { point: { x: 0, y: 0 } }, target: { point: { x: 100, y: 0 } }, ignore: new Set() },
      ],
      () => [wall],
      [],
      {},
      false,
    );
    expect(free.get('free')?.routing.status).toBe('settled');
    expect(free.get('down')?.routing.status).toBe('settled');
    expect(free.get('curve')?.path.segments.some((segment) => segment.kind === 'cubic')).toBe(true);
    const parallel = routeDiagramConnectors(
      [0, 1].map((index) => ({
        id: `v${index}`,
        type: 'orthogonal' as const,
        base: base({ x: 0, y: 0 }, { x: 0, y: 300 }),
        waypoints: [],
        explicitControls: false,
        source: { point: { x: index * 2, y: 0 }, direction: { x: 0, y: 1 } },
        target: { point: { x: index * 2, y: 300 }, direction: { x: 0, y: -1 } },
        ignore: new Set<string>(),
      })),
      () => [{ id: 'block', bounds: { x: -40, y: 120, width: 80, height: 60 } }],
      [],
      { separation: 6 },
      false,
    );
    const xs = (id: string) => flattenDiagramPath(parallel.get(id)?.path ?? { segments: [] }).map((point) => point.x);
    expect(new Set([...xs('v0'), ...xs('v1')]).size).toBeGreaterThan(2);
    const nested = scene({
      nodes: [node('group', 0, 0, { type: 'container', bounds: { x: 0, y: 0, width: 600, height: 300 }, container: {} }), node('a', 20, 20, { parentId: 'group' }), node('wall', 200, 0, { parentId: 'group', bounds: { x: 200, y: 0, width: 40, height: 200 } }), node('b', 400, 20, { parentId: 'group' })],
      connectors: [link('ab', 'a', 'b', { parentId: 'group' }), link('loose', 'a', 'b', { target: { kind: 'point', point: { x: 900, y: 50 } } })],
    }, { routes: new Map([['missing', { segments: [] }]]) });
    expect(nested.connectors.get('ab')?.routing?.status).toBe('settled');
    expect(clearOf(nested, 'ab', 'wall')).toBe(true);
    expect(nested.connectors.get('loose')?.routing?.status).toBe('settled');
  });
});
