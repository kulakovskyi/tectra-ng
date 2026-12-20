import { DIAGRAM_CLIPBOARD_LIMITS, captureDiagramClipboard, parseDiagramClipboard, planDiagramPaste, serializeDiagramClipboard } from './clipboard';
import type { DiagramModelInput } from './model.types';
import { DiagramSceneCache } from './scene-cache';
import { createDiagramStore } from './store';

const MODEL: DiagramModelInput = {
  layers: [
    { id: 'base', name: 'Base' },
    { id: 'frozen', name: 'Frozen', locked: true },
  ],
  nodes: [
    { id: 'group', type: 'container', layerId: 'base', bounds: { x: 100, y: 100, width: 300, height: 200 }, container: {} },
    {
      id: 'a',
      type: 'rectangle',
      layerId: 'base',
      parentId: 'group',
      bounds: { x: 20, y: 20, width: 100, height: 60 },
      ports: [{ id: 'a-out', position: { x: 1, y: 0.5 }, mode: 'dynamic' }],
      labels: [{ id: 'a-label', text: 'A', position: { x: 0, y: 0 } }],
      compartments: [{ id: 'a-rows', rows: [{ id: 'a-row', text: 'x', rightPortId: 'a-out' }] }],
    },
    { id: 'b', type: 'rectangle', layerId: 'base', parentId: 'group', bounds: { x: 180, y: 20, width: 100, height: 60 } },
    { id: 'c', type: 'rectangle', layerId: 'base', bounds: { x: 600, y: 100, width: 100, height: 60 } },
    { id: 'frame', type: 'rectangle', layerId: 'base', frame: true, bounds: { x: 900, y: 0, width: 100, height: 100 } },
  ],
  connectors: [
    { id: 'ab', type: 'polyline', layerId: 'base', parentId: 'group', source: { kind: 'node', nodeId: 'a', portId: 'a-out' }, target: { kind: 'node', nodeId: 'b' }, waypoints: [{ x: 150, y: 50 }], labels: [{ id: 'ab-label', text: 'go', position: { x: 0, y: 0 } }] },
    { id: 'bc', type: 'bezier', layerId: 'base', source: { kind: 'node', nodeId: 'b' }, target: { kind: 'node', nodeId: 'c' }, controls: { control1: { x: 450, y: 150 }, control2: { x: 550, y: 150 } } },
    { id: 'free', type: 'straight', layerId: 'base', parentId: 'group', source: { kind: 'point', point: { x: 0, y: 0 } }, target: { kind: 'node', nodeId: 'a' } },
  ],
};

function setup() {
  const created = createDiagramStore(MODEL);
  if (!created.ok) {
    throw new Error(created.diagnostics.map((item) => item.message).join('\n'));
  }
  const cache = new DiagramSceneCache(created.value, 'page');
  return { store: created.value, cache, model: () => created.value.getSnapshot() };
}

describe('diagram clipboard', () => {
  it('captures subtrees, inner connectors and free ends in world units', () => {
    const { cache, model } = setup();
    expect(captureDiagramClipboard(model(), cache.scene, [])).toBeNull();
    const group = captureDiagramClipboard(model(), cache.scene, ['group']);
    expect(group?.nodes.map((node) => node.id)).toEqual(['group', 'a', 'b']);
    expect(group?.connectors.map((connector) => connector.id)).toEqual(['ab', 'free']);
    expect(group?.connectors[0].parentId).toBe('group');
    const inner = captureDiagramClipboard(model(), cache.scene, ['a', 'bc']);
    expect(inner?.nodes[0]).toMatchObject({ id: 'a', bounds: { x: 120, y: 120 } });
    expect(inner?.nodes[0].parentId).toBeUndefined();
    const bc = inner?.connectors.find((connector) => connector.id === 'bc');
    expect(bc?.source.kind).toBe('point');
    expect(bc?.target.kind).toBe('point');
    expect(bc?.controls).toEqual({ control1: { x: 450, y: 150 }, control2: { x: 550, y: 150 } });
    const loose = captureDiagramClipboard(model(), cache.scene, ['free']);
    expect(loose?.connectors[0]).toMatchObject({ source: { kind: 'point', point: { x: 100, y: 100 } }, target: { kind: 'point' } });
    expect(loose?.connectors[0].waypoints).toEqual([]);
    const bent = captureDiagramClipboard(model(), cache.scene, ['ab']);
    expect(bent?.connectors[0].waypoints).toEqual([{ x: 250, y: 150 }]);
  });

  it('round-trips through text and rejects bad text', () => {
    const { cache, model } = setup();
    const fragment = captureDiagramClipboard(model(), cache.scene, ['group']);
    const text = serializeDiagramClipboard(fragment as NonNullable<typeof fragment>);
    const parsed = parseDiagramClipboard(text);
    expect(parsed.ok && parsed.value.nodes).toHaveLength(3);
    const code = (value: string) => {
      const result = parseDiagramClipboard(value);
      return result.ok ? 'ok' : result.diagnostics[0].code;
    };
    expect(code('x'.repeat(DIAGRAM_CLIPBOARD_LIMITS.textLength + 1))).toBe('resource-limit');
    expect(code('{')).toBe('invalid-json');
    expect(code('[]')).toBe('unknown-format');
    expect(code('{"format":"tectra.diagram.fragment","version":2}')).toBe('unsupported-version');
    expect(code('{"format":"tectra.diagram.fragment","version":1}')).toBe('invalid-schema');
    expect(code(JSON.stringify({ format: 'tectra.diagram.fragment', version: 1, nodes: Array.from({ length: 1001 }, () => ({})), connectors: [], bounds: {} }))).toBe('resource-limit');
    expect(code(JSON.stringify({ format: 'tectra.diagram.fragment', version: 1, nodes: [{ id: '' }], connectors: [], bounds: {} }))).not.toBe('ok');
  });

  it('pastes with new ids, kept references and an offset or a point', () => {
    const { cache, model, store } = setup();
    const fragment = captureDiagramClipboard(model(), cache.scene, ['group']) as NonNullable<ReturnType<typeof captureDiagramClipboard>>;
    const plan = planDiagramPaste(model(), cache.scene, fragment, { pageId: 'page' });
    if (!plan.ok) {
      throw new Error('plan');
    }
    expect(plan.value.createdIds).toEqual(['group-copy']);
    expect(store.transact({ id: 'paste', origin: { kind: 'user' }, commands: plan.value.commands }).status).toBe('committed');
    const a = store.getRecord('nodes', 'a-copy');
    expect(a).toMatchObject({ parentId: 'group-copy', ports: [{ id: 'a-out-copy' }], labels: [{ id: 'a-label-copy' }] });
    expect(a?.compartments?.[0]).toMatchObject({ id: 'a-rows-copy', rows: [{ id: 'a-row-copy', rightPortId: 'a-out-copy' }] });
    expect(store.getRecord('nodes', 'group-copy')?.bounds).toMatchObject({ x: 124, y: 124 });
    expect(store.getRecord('connectors', 'ab-copy')).toMatchObject({ parentId: 'group-copy', source: { nodeId: 'a-copy', portId: 'a-out-copy' }, target: { nodeId: 'b-copy' } });
    const again = planDiagramPaste(store.getSnapshot(), cache.scene, fragment, { pageId: 'page', at: { x: 0, y: 0 } });
    expect(again.ok && again.value.createdIds).toEqual(['group-copy-2']);
    const inner = captureDiagramClipboard(model(), cache.scene, ['c', 'bc']) as NonNullable<ReturnType<typeof captureDiagramClipboard>>;
    const into = planDiagramPaste(store.getSnapshot(), cache.scene, inner, { pageId: 'page', parentId: 'group', offset: { x: 0, y: 0 } });
    expect(into.ok).toBe(true);
    if (into.ok) {
      expect(store.transact({ id: 'paste-in', origin: { kind: 'user' }, commands: into.value.commands }).status).toBe('committed');
      expect(store.getRecord('nodes', 'c-copy')).toMatchObject({ parentId: 'group', bounds: { x: 500, y: 0 } });
      expect(store.getRecord('connectors', 'bc-copy')?.controls?.control1).toEqual({ x: 350, y: 50 });
    }
  });

  it('refuses locked layers and targets that are not containers', () => {
    const { cache, model } = setup();
    const fragment = captureDiagramClipboard(model(), cache.scene, ['c']) as NonNullable<ReturnType<typeof captureDiagramClipboard>>;
    const locked = planDiagramPaste(model(), cache.scene, fragment, { pageId: 'page', layerId: 'frozen' });
    expect(!locked.ok && locked.diagnostics[0].message).toBe('There is no unlocked layer to paste on.');
    const framed = planDiagramPaste(model(), cache.scene, fragment, { pageId: 'page', parentId: 'frame' });
    expect(!framed.ok && framed.diagnostics[0].code).toBe('invalid-reference');
    const missing = planDiagramPaste(model(), cache.scene, fragment, { pageId: 'page', parentId: 'missing' });
    expect(missing.ok).toBe(false);
  });
});
