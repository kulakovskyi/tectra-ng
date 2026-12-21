import type { DiagramConnectorInput, DiagramModel, DiagramModelInput, DiagramNodeInput } from './model.types';
import { applyDiagramCommands } from './commands';
import { createDiagramModel } from './normalize';
import { createDiagramScene, diagramSceneExtent, updateDiagramScene } from './scene';

function build(input: DiagramModelInput): DiagramModel {
  const result = createDiagramModel(input);
  if (!result.ok) {
    throw new Error(result.diagnostics.map((item) => `${item.path} ${item.message}`).join('\n'));
  }
  return result.value;
}

const box = (id: string, x: number, y: number, extra: Partial<DiagramNodeInput> = {}): DiagramNodeInput => ({ id, type: 'task', bounds: { x, y, width: 100, height: 50 }, ...extra });
const link = (id: string, type: DiagramConnectorInput['type'], source: string, target: string, extra: Partial<DiagramConnectorInput> = {}): DiagramConnectorInput => ({
  id,
  type,
  source: { kind: 'node', nodeId: source },
  target: { kind: 'node', nodeId: target },
  ...extra,
});
const round = (point: { x: number; y: number }) => ({ x: Math.round(point.x), y: Math.round(point.y) });

describe('createDiagramScene', () => {
  it('places nodes, ports and docks straight and polyline connectors', () => {
    const model = build({
      nodes: [
        box('a', 0, 0, { ports: [{ id: 'a-out', position: { x: 1, y: 0.5 }, mode: 'dynamic' }] }),
        box('b', 300, 0),
        box('c', 300, 200, { type: 'ellipse' }),
      ],
      connectors: [
        link('ab', 'straight', 'a', 'b', { source: { kind: 'node', nodeId: 'a', portId: 'a-out' }, waypoints: [{ x: 1, y: 1 }] }),
        link('ac', 'polyline', 'a', 'c', { waypoints: [{ x: 50, y: 225 }] }),
        { id: 'free', type: 'straight', source: { kind: 'point', point: { x: -50, y: -50 } }, target: { kind: 'point', point: { x: -10, y: -10 } } },
      ],
    });
    const scene = createDiagramScene(model, 'page');
    const a = scene.nodes.get('a');
    expect(a?.ports[0]).toEqual({ id: 'a-out', local: { x: 100, y: 25 }, world: { x: 100, y: 25 }, direction: { x: 1, y: 0 } });
    expect(a?.worldBounds).toEqual({ x: 0, y: 0, width: 100, height: 50 });
    expect(scene.connectors.get('ab')?.path.segments).toEqual([{ kind: 'line', from: { x: 100, y: 25 }, to: { x: 300, y: 25 } }]);
    expect(scene.connectors.get('ab')?.source).toEqual({ point: { x: 100, y: 25 }, nodeId: 'a', portId: 'a-out' });
    const ac = scene.connectors.get('ac');
    expect(ac?.source.point).toEqual({ x: 50, y: 50 });
    expect(round(ac?.target.point ?? { x: 0, y: 0 })).toEqual({ x: 300, y: 225 });
    expect(scene.connectors.get('free')?.path.segments).toHaveLength(1);
    expect(scene.layerIds).toEqual(['layer']);
    expect(scene.worldBounds).toEqual({ x: -50, y: -50, width: 450, height: 300 });
    expect(diagramSceneExtent(scene, ['a', 'b'])).toEqual({ x: 0, y: 0, width: 400, height: 50 });
    expect(diagramSceneExtent(scene, ['zz'])).toBeNull();
    expect(diagramSceneExtent(scene)).toBe(scene.worldBounds);
  });

  it('moves the ends of a routed connector to where its path starts and stops', () => {
    const model = build({ nodes: [box('a', 0, 0), box('wall', 160, -40, { bounds: { x: 160, y: -40, width: 40, height: 140 } }), box('b', 260, 60)], connectors: [link('ab', 'orthogonal', 'a', 'b')] });
    const routes = new Map([['ab', { segments: [{ kind: 'line' as const, from: { x: 100, y: 10 }, to: { x: 310, y: 60 } }] }]]);
    for (const scene of [createDiagramScene(model, model.pages[0].id), createDiagramScene(model, model.pages[0].id, { routes })]) {
      const entry = scene.connectors.get('ab');
      const segments = entry?.path.segments ?? [];
      expect(entry?.source.point).toEqual(segments[0].from);
      expect(entry?.target.point).toEqual(segments[segments.length - 1].to);
    }
  });

  it('docks orthogonal connectors on the facing side and slides along bars', () => {
    const model = build({
      nodes: [box('a', 0, 0), box('right', 300, 0), box('tall', 0, 600, { bounds: { x: 0, y: 600, width: 100, height: 300 } }), box('below', 300, 1000), box('bar', 0, 300, { bounds: { x: 0, y: 300, width: 8, height: 200 } }), box('beside', 100, 340)],
      connectors: [link('across', 'orthogonal', 'a', 'right'), link('corner', 'orthogonal', 'tall', 'below'), link('fork', 'orthogonal', 'bar', 'beside')],
    });
    const scene = createDiagramScene(model, model.pages[0].id);
    const points = (id: string) => (scene.connectors.get(id)?.path.segments ?? []).flatMap((segment, index) => (index === 0 ? [segment.from, segment.to] : [segment.to]));
    expect(points('across')).toEqual([{ x: 100, y: 25 }, { x: 300, y: 25 }]);
    expect(points('corner')).toEqual([{ x: 100, y: 750 }, { x: 350, y: 750 }, { x: 350, y: 1000 }]);
    expect(points('fork')).toEqual([{ x: 8, y: 365 }, { x: 100, y: 365 }]);
  });

  it('steps out of a port and back in when the ports face the same way', () => {
    const out = (id: string, x: number, y: number) => ({ id: `${id}-out`, position: { x, y } });
    const model = build({
      nodes: [
        box('a', 0, 0, { ports: [out('a', 100, 25)] }),
        box('below', 100, 100, { ports: [out('below', 0, 25)] }),
        box('beside', 90, 0, { ports: [out('beside', 0, 25)] }),
        box('c', 300, 0, { ports: [out('c', 50, 50)] }),
        box('d', 400, 60, { ports: [out('d', 50, 0)] }),
        box('far', 700, 200, { ports: [out('far', 50, 0)] }),
      ],
      connectors: [
        link('down', 'orthogonal', 'a', 'below', { source: { kind: 'node', nodeId: 'a', portId: 'a-out' }, target: { kind: 'node', nodeId: 'below', portId: 'below-out' } }),
        link('level', 'orthogonal', 'a', 'beside', { source: { kind: 'node', nodeId: 'a', portId: 'a-out' }, target: { kind: 'node', nodeId: 'beside', portId: 'beside-out' } }),
        link('vertical', 'orthogonal', 'c', 'd', { source: { kind: 'node', nodeId: 'c', portId: 'c-out' }, target: { kind: 'node', nodeId: 'd', portId: 'd-out' } }),
        link('corner', 'orthogonal', 'a', 'far', { source: { kind: 'node', nodeId: 'a', portId: 'a-out' }, target: { kind: 'node', nodeId: 'far', portId: 'far-out' } }),
      ],
    });
    const scene = createDiagramScene(model, model.pages[0].id, { routing: { enabled: false } });
    const points = (id: string) => (scene.connectors.get(id)?.path.segments ?? []).flatMap((segment, index) => (index === 0 ? [segment.from, segment.to] : [segment.to]));
    expect(points('down')).toEqual([{ x: 100, y: 25 }, { x: 116, y: 25 }, { x: 116, y: 75 }, { x: 84, y: 75 }, { x: 84, y: 125 }, { x: 100, y: 125 }]);
    expect(points('level')).toEqual([{ x: 100, y: 25 }, { x: 116, y: 25 }, { x: 116, y: 57 }, { x: 74, y: 57 }, { x: 74, y: 25 }, { x: 90, y: 25 }]);
    expect(points('vertical')).toEqual([{ x: 350, y: 50 }, { x: 350, y: 66 }, { x: 400, y: 66 }, { x: 400, y: 44 }, { x: 450, y: 44 }, { x: 450, y: 60 }]);
    expect(points('corner')).toEqual([{ x: 100, y: 25 }, { x: 750, y: 25 }, { x: 750, y: 200 }]);
  });

  it('draws orthogonal legs and Bézier spans', () => {
    const model = build({
      nodes: [box('a', 0, 0, { ports: [{ id: 'down', position: { x: 50, y: 50 }, direction: 'output' }] }), box('b', 300, 200)],
      connectors: [
        link('h', 'orthogonal', 'a', 'b'),
        link('v', 'orthogonal', 'a', 'b', { source: { kind: 'node', nodeId: 'a', portId: 'down' } }),
        link('w', 'orthogonal', 'a', 'b', { waypoints: [{ x: 200, y: 25 }, { x: 250, y: 100 }] }),
        link('curve', 'bezier', 'a', 'b'),
        link('control', 'bezier', 'a', 'b', { controls: { control1: { x: 150, y: 0 }, control2: { x: 200, y: 250 } } }),
        link('bent', 'bezier', 'a', 'b', { waypoints: [{ x: 200, y: 100 }] }),
      ],
    });
    const scene = createDiagramScene(model, 'page');
    const points = (id: string) => scene.connectors.get(id)?.path.segments.map((segment) => round(segment.to));
    expect(points('h')).toHaveLength(3);
    expect(scene.connectors.get('h')?.path.segments.every((segment) => segment.kind === 'line' && (segment.from.x === segment.to.x || segment.from.y === segment.to.y))).toBe(true);
    expect(scene.connectors.get('v')?.path.segments[0]).toMatchObject({ from: { x: 50, y: 50 }, to: { x: 50 } });
    expect(scene.connectors.get('w')?.path.segments.every((segment) => segment.kind === 'line' && (Math.abs(segment.from.x - segment.to.x) < 1e-6 || Math.abs(segment.from.y - segment.to.y) < 1e-6))).toBe(true);
    const curve = scene.connectors.get('curve')?.path.segments[0];
    expect(curve?.kind).toBe('cubic');
    expect(scene.connectors.get('control')?.path.segments[0]).toMatchObject({ control1: { x: 150, y: 0 }, control2: { x: 200, y: 250 } });
    expect(scene.connectors.get('bent')?.path.segments).toHaveLength(2);
  });

  it('applies rotation, parents, children sizing and clipping', () => {
    const model = build({
      nodes: [
        box('group', 100, 100, { type: 'container', rotation: 90, container: { sizing: 'children', padding: 10, minWidth: 300, clip: true } }),
        box('child', 20, 120, { parentId: 'group' }),
        box('free', 0, 400, { container: { sizing: 'children' } }),
        box('fixed', 0, 600, { container: { minWidth: 1000 } }),
      ],
    });
    const scene = createDiagramScene(model, 'page');
    const group = scene.nodes.get('group');
    expect(group?.sizeSource).toBe('children');
    expect(group?.localBounds).toEqual({ x: 0, y: 0, width: 300, height: 180 });
    expect(group?.childIds).toEqual(['child']);
    const child = scene.nodes.get('child');
    expect(child?.depth).toBe(1);
    expect(child?.clip).toHaveLength(4);
    expect(round(child?.worldBounds ?? { x: 0, y: 0 })).toEqual({ x: 5, y: 95 });
    expect(scene.nodes.get('free')?.sizeSource).toBe('model');
    expect(scene.nodes.get('fixed')?.localBounds.width).toBe(100);
    expect(group?.order).toBeLessThan(child?.order ?? 0);
  });

  it('hides hidden layers and collapsed content and docks on the collapsed owner', () => {
    const model = build({
      layers: [
        { id: 'base', name: 'Base' },
        { id: 'off', name: 'Off', visible: false },
      ],
      nodes: [
        box('group', 0, 0, { layerId: 'base', type: 'container', container: { collapsed: true } }),
        box('inside', 10, 10, { layerId: 'base', parentId: 'group' }),
        box('inside-2', 10, 10, { layerId: 'base', parentId: 'group', ports: [{ id: 'p', position: { x: 0, y: 0 } }] }),
        box('outside', 400, 0, { layerId: 'base' }),
        box('ghost', 400, 300, { layerId: 'off' }),
        box('ghost-child', 0, 0, { layerId: 'base', parentId: 'ghost' }),
      ],
      connectors: [
        link('out', 'straight', 'inside', 'outside', { layerId: 'base', source: { kind: 'node', nodeId: 'inside-2', portId: 'p' } }),
        link('internal', 'straight', 'inside', 'inside-2', { layerId: 'base' }),
        link('to-ghost', 'straight', 'outside', 'ghost', { layerId: 'base' }),
        link('on-off', 'straight', 'outside', 'group', { layerId: 'off' }),
        link('nested', 'straight', 'inside', 'outside', { layerId: 'base', parentId: 'inside' }),
        link('under-ghost', 'straight', 'outside', 'outside', { layerId: 'base', parentId: 'ghost' }),
      ],
    });
    const scene = createDiagramScene(model, 'page');
    expect(scene.nodes.get('inside')?.hidden).toBe('collapse');
    expect(scene.nodes.get('inside')?.collapsedBy).toBe('group');
    expect(scene.nodes.get('ghost')?.hidden).toBe('layer');
    expect(scene.nodes.get('ghost-child')?.hidden).toBe('layer');
    expect(scene.connectors.get('out')?.source).toMatchObject({ nodeId: 'group', proxied: true });
    expect(scene.connectors.get('out')?.hidden).toBeNull();
    expect(scene.connectors.get('internal')?.hidden).toBe('collapse');
    expect(scene.connectors.get('to-ghost')?.hidden).toBe('layer');
    expect(scene.connectors.get('on-off')?.hidden).toBe('layer');
    expect(scene.connectors.get('nested')?.hidden).toBe('collapse');
    expect(scene.connectors.get('under-ghost')?.hidden).toBe('layer');
    expect(scene.nodes.get('ghost')?.order).toBeGreaterThan(scene.nodes.get('outside')?.order ?? 0);
  });

  it('uses measurements and ignores other pages', () => {
    const model = build({
      pages: [
        { id: 'p1', name: 'One' },
        { id: 'p2', name: 'Two' },
      ],
      nodes: [box('a', 0, 0, { pageId: 'p1', ports: [{ id: 'port', position: { x: 1, y: 1 }, mode: 'dynamic' }] }), box('far', 0, 0, { pageId: 'p2' })],
      connectors: [{ id: 'far-link', type: 'straight', pageId: 'p2', source: { kind: 'node', nodeId: 'far' }, target: { kind: 'point', point: { x: 1, y: 1 } } }],
    });
    const scene = createDiagramScene(model, 'p1', { measurements: new Map([['a', { width: 200, height: 80 }]]), portMeasurements: new Map([['port', { x: 5, y: 6 }]]) });
    expect(scene.nodes.get('a')?.sizeSource).toBe('measurement');
    expect(scene.nodes.get('a')?.localBounds.width).toBe(200);
    expect(scene.nodes.get('a')?.ports[0].local).toEqual({ x: 5, y: 6 });
    expect(scene.nodes.has('far')).toBe(false);
    expect(scene.connectors.size).toBe(0);
    expect(createDiagramScene(model, 'missing').worldBounds).toBeNull();
  });

  it('docks at the centre of a node whose transform cannot be inverted', () => {
    const model = build({ nodes: [box('a', 0, 0), box('b', 300, 0)], connectors: [link('ab', 'straight', 'a', 'b')] });
    const scene = createDiagramScene(model, 'page');
    const flat = { ...scene.nodes.get('a'), transform: { a: 0, b: 0, c: 0, d: 0, e: 7, f: 8 } } as never;
    const nodes = new Map(scene.nodes);
    nodes.set('a', flat);
    const updated = updateDiagramScene({ ...scene, nodes }, model, new Set(['ab']));
    expect(updated.connectors.get('ab')?.source.point).toEqual({ x: 7, y: 8 });
  });
});

describe('updateDiagramScene', () => {
  it('resolves changed nodes, their subtrees, ancestors and connectors again and keeps the rest', () => {
    const before = build({
      nodes: [
        box('group', 0, 0, { type: 'container', container: { sizing: 'children', clip: true, padding: 0 } }),
        box('inner', 0, 0, { parentId: 'group', type: 'container' }),
        box('leaf', 10, 10, { parentId: 'inner' }),
        box('other', 500, 0),
        box('lonely', 900, 0),
      ],
      connectors: [link('leaf-other', 'straight', 'leaf', 'other'), link('far', 'straight', 'other', 'lonely')],
    });
    const scene = createDiagramScene(before, 'page');
    const changed = applyDiagramCommands(before, [{ kind: 'update', collection: 'nodes', id: 'inner', changes: { bounds: { x: 200, y: 0, width: 100, height: 50 } } }]);
    if (!changed.ok) {
      throw new Error('fixture');
    }
    const after = changed.value.model;
    const updated = updateDiagramScene(scene, after, new Set(['inner', 'missing']));
    expect(updated.nodes.get('leaf')?.worldBounds.x).toBe(210);
    expect(updated.nodes.get('group')?.localBounds.width).toBe(300);
    expect(updated.nodes.get('other')).toBe(scene.nodes.get('other'));
    expect(updated.connectors.get('far')).toBe(scene.connectors.get('far'));
    expect(updated.connectors.get('leaf-other')).not.toBe(scene.connectors.get('leaf-other'));
    expect(updated.nodes.get('leaf')?.order).toBe(scene.nodes.get('leaf')?.order);
    expect(updated.nodes.get('leaf')?.clip?.[1].x).toBe(300);
    const fresh = createDiagramScene(after, 'page');
    expect(updated.nodes.get('group')?.worldBounds).toEqual(fresh.nodes.get('group')?.worldBounds);
  });
});
