import { normalizeDiagramAids, snapDiagramBox, snapDiagramPoint } from './aids';
import { DiagramEditor, type DiagramEditCommand } from './editor';
import type { DiagramModelInput, DiagramNodeInput } from './model.types';
import { DiagramSceneCache } from './scene-cache';
import { createDiagramStore } from './store';

const box = (id: string, x: number, y: number, extra: Partial<DiagramNodeInput> = {}): DiagramNodeInput => ({ id, type: 'rectangle', bounds: { x, y, width: 100, height: 50 }, ...extra });

const MODEL: DiagramModelInput = {
  layers: [
    { id: 'base', name: 'Base' },
    { id: 'frozen', name: 'Frozen', locked: true },
  ],
  nodes: [
    box('a', 0, 0, { layerId: 'base', labels: [{ id: 'a-label', text: 'A', position: { x: 0, y: 0 }, layout: 'centered-inside' }], ports: [{ id: 'a-port', position: { x: 1, y: 0.5 }, mode: 'dynamic' }] }),
    box('b', 200, 100, { layerId: 'base' }),
    box('c', 500, 40, { layerId: 'base' }),
    box('ice', 0, 300, { layerId: 'frozen' }),
    box('group', 0, 500, { layerId: 'base', type: 'container', bounds: { x: 0, y: 500, width: 300, height: 200 }, container: { containment: 'inside', padding: 10 } }),
    box('child', 20, 20, { layerId: 'base', parentId: 'group', compartments: [{ id: 'comp', rows: [{ id: 'row', text: 'x', leftPortId: 'child-port' }] }], ports: [{ id: 'child-port', position: { x: 0, y: 10 } }] }),
    box('boundary', 0, 0, { layerId: 'base', parentId: 'group', attachment: { nodeId: 'group', side: 'top', offset: 0.5 }, bounds: { x: 140, y: -10, width: 20, height: 20 } }),
    box('turned', 700, 0, { layerId: 'base', rotation: 90 }),
  ],
  connectors: [
    { id: 'ab', type: 'polyline', layerId: 'base', source: { kind: 'node', nodeId: 'a', portId: 'a-port' }, target: { kind: 'node', nodeId: 'b' }, waypoints: [{ x: 150, y: 25 }], labels: [{ id: 'ab-label', text: 'x', position: { x: 0, y: 0 } }] },
    { id: 'inner', type: 'straight', layerId: 'base', source: { kind: 'node', nodeId: 'child' }, target: { kind: 'node', nodeId: 'boundary' } },
    { id: 'out', type: 'straight', layerId: 'base', source: { kind: 'node', nodeId: 'child' }, target: { kind: 'node', nodeId: 'c' } },
  ],
};

function setup() {
  const created = createDiagramStore(MODEL);
  if (!created.ok) {
    throw new Error(created.diagnostics.map((item) => `${item.path} ${item.message}`).join('\n'));
  }
  const cache = new DiagramSceneCache(created.value, 'page');
  const editor = new DiagramEditor(created.value, () => cache.scene);
  return { store: created.value, cache, editor };
}

const bounds = (store: ReturnType<typeof setup>['store'], id: string) => store.getRecord('nodes', id)?.bounds;

describe('DiagramEditor', () => {
  it('moves roots once, through parent frames, and keeps containment', () => {
    const { store, editor } = setup();
    expect(editor.edit({ kind: 'move', delta: { x: 10, y: 5 } }, ['a', 'b', 'ab']).status).toBe('committed');
    expect(bounds(store, 'a')).toMatchObject({ x: 10, y: 5 });
    expect(store.historySize).toBe(1);
    expect(editor.edit({ kind: 'move', delta: { x: 0, y: 0 } }, ['a']).status).toBe('noop');
    expect(editor.edit({ kind: 'move', delta: { x: 5, y: 0 } }, ['group', 'child']).status).toBe('committed');
    expect(bounds(store, 'child')).toMatchObject({ x: 20 });
    expect(editor.edit({ kind: 'move', delta: { x: 500, y: 0 } }, ['child']).diagnostics[0].message).toBe('The container keeps its children inside.');
    expect(editor.edit({ kind: 'move', delta: { x: 5, y: 0 } }, ['child']).status).toBe('committed');
    expect(editor.edit({ kind: 'move', delta: { x: 5, y: 0 } }, ['ab']).diagnostics[0].message).toBe('Nothing to edit.');
  });

  it('respects read-only, locks, constraints and locked layers', () => {
    const { editor } = setup();
    expect(editor.edit({ kind: 'move', delta: { x: 1, y: 0 } }, ['ice']).diagnostics[0].message).toBe('The layer is locked.');
    editor.configure({ constraints: new Map([['b', { move: false }], ['group', { locked: true }]]) });
    expect(editor.edit({ kind: 'move', delta: { x: 1, y: 0 } }, ['b']).diagnostics[0].message).toBe('The record does not allow this edit.');
    expect(editor.edit({ kind: 'move', delta: { x: 1, y: 0 } }, ['child']).diagnostics[0].message).toBe('A container of the record is locked.');
    expect(editor.availability({ kind: 'move', delta: { x: 1, y: 0 } }, ['group'])).toEqual({ available: false, diagnostics: [expect.objectContaining({ message: 'The record is locked.' })] });
    expect(editor.availability({ kind: 'move', delta: { x: 1, y: 0 } }, ['a'])).toEqual({ available: true, diagnostics: [] });
    editor.configure({ constraints: new Map([['child', { locked: true }]]) });
    expect(editor.edit({ kind: 'delete' }, ['group']).diagnostics[0].message).toBe('Content inside is locked.');
    expect(editor.editing.constraints?.size).toBe(1);
    editor.configure({ readOnly: true });
    expect(editor.edit({ kind: 'move', delta: { x: 1, y: 0 } }, ['a']).diagnostics[0].message).toBe('The diagram is read-only.');
    expect(editor.blocked('missing', 'move')?.message).toBe('The diagram is read-only.');
    editor.configure({});
    expect(editor.blocked('missing', 'move')?.message).toBe('The record does not exist.');
  });

  it('resizes about an anchor, keeps the ratio and limits', () => {
    const { store, editor } = setup();
    editor.edit({ kind: 'resize', scaleX: 2, scaleY: 2, anchor: 'se' }, ['a']);
    expect(bounds(store, 'a')).toEqual({ x: -100, y: -50, width: 200, height: 100 });
    editor.edit({ kind: 'size', width: 100, height: 100, anchor: 'center' }, ['a']);
    expect(bounds(store, 'a')).toEqual({ x: -50, y: -50, width: 100, height: 100 });
    editor.edit({ kind: 'resize', scaleX: 1, scaleY: 1 }, ['a']);
    expect(store.historySize).toBe(2);
    editor.configure({ constraints: new Map([['b', { minWidth: 50, maxWidth: 150, maxHeight: 200, aspectRatio: true }]]) });
    expect(editor.edit({ kind: 'size', width: 300, height: 50 }, ['b']).diagnostics[0].message).toBe('The size is outside the limits of the node.');
    expect(editor.edit({ kind: 'size', width: 120, height: 50 }, ['b']).status).toBe('committed');
    expect(bounds(store, 'b')).toMatchObject({ width: 120, height: 60 });
    expect(editor.edit({ kind: 'size', width: 120, height: 90 }, ['b']).status).toBe('rejected');
    expect(editor.edit({ kind: 'size', width: 120, height: 72 }, ['b']).status).toBe('committed');
    expect(bounds(store, 'b')).toMatchObject({ width: 144, height: 72 });
    const node = store.getRecord('nodes', 'b');
    expect(node && editor.resizedBounds(node, { kind: 'size', width: 999, height: 10 }, true)).toMatchObject({ width: 150 });
    expect(editor.edit({ kind: 'size', width: -1, height: 10 }, ['b']).diagnostics[0].message).toBe('A size must be positive.');
    expect(editor.edit({ kind: 'resize', scaleX: 10, scaleY: 10 }, ['child']).diagnostics[0].message).toBe('The container keeps its children inside.');
    const turned = store.getRecord('nodes', 'turned');
    expect(turned && editor.resizedBounds(turned, { kind: 'size', width: 200, height: 50, anchor: 'nw' })).toMatchObject({ width: 200 });
  });

  it('rotates around the union centre, also nested and with a custom centre', () => {
    const { store, editor } = setup();
    editor.edit({ kind: 'rotate', degrees: 90 }, ['a']);
    expect(store.getRecord('nodes', 'a')).toMatchObject({ rotation: 90, bounds: { x: 0, y: 0 } });
    editor.edit({ kind: 'rotate', degrees: -180 }, ['a', 'b']);
    expect(store.getRecord('nodes', 'a')?.rotation).toBe(270);
    editor.edit({ kind: 'rotate', degrees: 90, center: { x: 0, y: 0 } }, ['c']);
    expect(bounds(store, 'c')?.x).toBeCloseTo(-115);
    expect(editor.edit({ kind: 'rotate', degrees: Number.NaN }, ['c']).diagnostics[0].message).toBe('The angle must be a finite number.');
  });

  it('aligns and distributes by world boxes', () => {
    const { store, editor } = setup();
    expect(editor.edit({ kind: 'align', axis: 'x', edge: 'start' }, ['a']).diagnostics[0].message).toBe('Select at least two nodes to align.');
    expect(editor.edit({ kind: 'distribute', axis: 'x' }, ['a', 'b']).diagnostics[0].message).toBe('Select at least three nodes to distribute.');
    editor.edit({ kind: 'align', axis: 'y', edge: 'start' }, ['a', 'b', 'c']);
    expect([bounds(store, 'a')?.y, bounds(store, 'b')?.y, bounds(store, 'c')?.y]).toEqual([0, 0, 0]);
    editor.edit({ kind: 'align', axis: 'y', edge: 'end' }, ['a', 'b']);
    editor.edit({ kind: 'align', axis: 'x', edge: 'center' }, ['a', 'b']);
    expect(bounds(store, 'a')?.x).toBe(100);
    editor.edit({ kind: 'distribute', axis: 'x' }, ['a', 'b', 'c']);
    expect([bounds(store, 'a')?.x, bounds(store, 'b')?.x, bounds(store, 'c')?.x]).toEqual([100, 300, 500]);
    editor.edit({ kind: 'distribute', axis: 'y' }, ['a', 'b', 'c']);
  });

  it('changes the paint order of nodes and connectors', () => {
    const { store, editor } = setup();
    const order = () => store.getOrder('nodes').slice(0, 3);
    editor.edit({ kind: 'order', direction: 'front' }, ['a']);
    expect(store.getOrder('nodes').at(-1)).toBe('a');
    editor.edit({ kind: 'order', direction: 'back' }, ['a', 'ab']);
    expect(order()).toEqual(['a', 'b', 'c']);
    expect(store.getOrder('connectors')[0]).toBe('ab');
    editor.edit({ kind: 'order', direction: 'forward' }, ['a']);
    expect(order()).toEqual(['b', 'a', 'c']);
    editor.edit({ kind: 'order', direction: 'backward' }, ['a']);
    expect(order()).toEqual(['a', 'b', 'c']);
    expect(editor.edit({ kind: 'order', direction: 'backward' }, ['a']).status).toBe('noop');
  });

  it('duplicates graphs with new ids and offsets', () => {
    const { store, editor } = setup();
    const result = editor.edit({ kind: 'duplicate' }, ['a', 'b', 'ab']);
    expect(result.createdIds).toEqual(['a-copy', 'b-copy', 'ab-copy']);
    expect(store.getRecord('nodes', 'a-copy')).toMatchObject({ bounds: { x: 24, y: 24 }, labels: [{ id: 'a-label-copy' }], ports: [{ id: 'a-port-copy' }] });
    expect(store.getRecord('connectors', 'ab-copy')).toMatchObject({ source: { nodeId: 'a-copy', portId: 'a-port-copy' }, target: { nodeId: 'b-copy' }, waypoints: [{ x: 150, y: 25 }] });
    editor.edit({ kind: 'duplicate', offset: { x: 0, y: 300 } }, ['group']);
    expect(store.getRecord('nodes', 'child-copy')).toMatchObject({ parentId: 'group-copy', compartments: [{ id: 'comp-copy', rows: [{ id: 'row-copy', leftPortId: 'child-port-copy' }] }] });
    expect(store.getRecord('nodes', 'boundary-copy')?.attachment?.nodeId).toBe('group-copy');
    expect(store.getRecord('connectors', 'inner-copy')).toBeDefined();
    expect(store.getRecord('connectors', 'out-copy')).toBeUndefined();
    editor.edit({ kind: 'duplicate' }, ['a']);
    expect(store.getRecord('nodes', 'a-copy-2')).toBeDefined();
    editor.edit({ kind: 'duplicate' }, ['out']);
    expect(store.getRecord('connectors', 'out-copy')?.source).toEqual({ kind: 'node', nodeId: 'child' });
  });

  it('deletes nodes with descendants and incident connectors, or connectors alone', () => {
    const { store, editor } = setup();
    editor.edit({ kind: 'delete' }, ['ab']);
    expect(store.getRecord('connectors', 'ab')).toBeUndefined();
    editor.edit({ kind: 'delete' }, ['group']);
    expect(store.getOrder('nodes')).toEqual(['a', 'b', 'c', 'ice', 'turned']);
    expect(store.getOrder('connectors')).toEqual([]);
    store.undo('u');
    expect(store.getOrder('connectors')).toEqual(['inner', 'out']);
  });

  it('draws nodes and edits labels', () => {
    const { store, editor, cache } = setup();
    expect(editor.draw({ type: 'note' }, { x: 0, y: 0, width: 50, height: 50 }).createdIds).toEqual(['note-9']);
    expect(store.getRecord('nodes', 'note-9')?.layerId).toBe('base');
    expect(editor.draw({ type: '!!', id: 'own', parentId: 'group', data: { a: 1 }, labels: [] }, { x: 20, y: 120, width: 30, height: 30 }).createdIds).toEqual(['own']);
    expect(editor.draw({ type: 'x', layerId: 'frozen' }, { x: 0, y: 0, width: 10, height: 10 }).diagnostics[0].message).toContain('unlocked layer');
    expect(editor.draw({ type: 'x' }, { x: 0, y: 0, width: 0, height: 10 }).diagnostics[0].message).toContain('size');
    editor.configure({ constraints: new Map([['group', { locked: true }]]) });
    expect(editor.draw({ type: 'x', parentId: 'group' }, { x: 0, y: 0, width: 10, height: 10 }).diagnostics[0].message).toBe('The container is locked.');
    editor.configure({ readOnly: true });
    expect(editor.draw({ type: 'x' }, { x: 0, y: 0, width: 10, height: 10 }).status).toBe('rejected');
    expect(editor.editLabel('a', null, 'B').status).toBe('rejected');
    editor.configure({});
    editor.editLabel('a', null, 'Renamed');
    expect(store.getRecord('nodes', 'a')?.labels[0].text).toBe('Renamed');
    editor.editLabel('b', null, 'New');
    expect(store.getRecord('nodes', 'b')?.labels[0]).toMatchObject({ id: 'b-label', layout: 'centered-inside' });
    editor.editLabel('c', null, '');
    expect(editor.editLabel('c', null, '').status).toBe('noop');
    editor.editLabel('ab', 'ab-label', '');
    expect(store.getRecord('connectors', 'ab')?.labels).toEqual([]);
    editor.editLabel('ab', null, 'Yes');
    expect(store.getRecord('connectors', 'ab')?.labels[0]).toMatchObject({ id: 'ab-label', path: { fraction: 0.5 } });
    editor.editLabel('b', null, 'Next');
    store.transact({ id: 'clash', origin: { kind: 'api' }, commands: [{ kind: 'update', collection: 'nodes', id: 'c', changes: { labels: [{ id: 'turned-label', text: 'x', position: { x: 0, y: 0 } }] } }] });
    editor.editLabel('turned', null, 'T');
    expect(store.getRecord('nodes', 'turned')?.labels[0].id).toBe('turned-label-2');
    cache.dispose();
  });

  it('commits empty plans as noop and reports store rejection', () => {
    const { editor } = setup();
    expect(editor.commit({ commands: [], createdIds: [] }).status).toBe('noop');
    expect(editor.commit({ commands: [{ kind: 'remove', collection: 'nodes', id: 'missing' }], createdIds: ['x'] })).toMatchObject({ status: 'rejected', createdIds: [] });
    expect(editor.plan({ kind: 'paint' } as unknown as DiagramEditCommand, ['a'])).toBeUndefined();
  });
});

describe('diagram snapping', () => {
  it('fills defaults', () => {
    expect(normalizeDiagramAids()).toEqual({ grid: false, rulers: false, snap: false, gridSize: 20, tolerance: 6, geometry: true, ports: true, maxCandidates: 128 });
    expect(normalizeDiagramAids({ gridSize: -1, tolerance: Number.NaN, maxCandidates: 9999 })).toMatchObject({ gridSize: 20, tolerance: 6, maxCandidates: 512 });
  });

  it('snaps to geometry, ports and the grid', () => {
    const { cache } = setup();
    expect(snapDiagramBox(cache, { x: 3, y: 3, width: 10, height: 10 }, new Set(), {}, 1)).toEqual({ dx: 0, dy: 0, guides: [] });
    const geometry = snapDiagramBox(cache, { x: 203, y: 40, width: 100, height: 50 }, new Set(['a']), { snap: true }, 1);
    expect(geometry.dx).toBe(-3);
    expect(geometry.guides[0]).toMatchObject({ axis: 'x', position: 200, kind: 'geometry' });
    const grid = snapDiagramBox(cache, { x: 1033, y: 1052, width: 10, height: 10 }, new Set(), { snap: true }, 1);
    expect(grid).toMatchObject({ dx: 7, dy: 8, guides: [] });
    const port = snapDiagramPoint(cache, { x: 103, y: 26 }, new Set(['b']), { snap: true, geometry: false }, 1);
    expect(port.guides.map((guide) => guide.kind)).toEqual(['port', 'port']);
    const none = snapDiagramPoint(cache, { x: 103, y: 26 }, new Set(), { snap: true, geometry: false, ports: false }, 2);
    expect(none.guides).toEqual([]);
  });
});
