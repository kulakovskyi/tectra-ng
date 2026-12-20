import { DiagramEditor } from './editor';
import type { DiagramModelInput } from './model.types';
import { DiagramSceneCache } from './scene-cache';
import { queryDiagramSemanticPage } from './search';
import { createDiagramStore } from './store';
import { DiagramStructure } from './structure';
import { DIAGRAM_COLLAPSED_LANE_SIZE, DiagramSwimlanes, layoutDiagramPool } from './swimlanes';

const MODEL: DiagramModelInput = {
  pages: [
    { id: 'page', name: 'Main' },
    { id: 'other', name: 'Other' },
  ],
  layers: [
    { id: 'base', name: 'Base', pageId: 'page' },
    { id: 'notes', name: 'Notes', pageId: 'page' },
    { id: 'frozen', name: 'Frozen', pageId: 'page', locked: true },
    { id: 'other-layer', name: 'Other layer', pageId: 'other' },
  ],
  nodes: [
    { id: 'team', type: 'container', pageId: 'page', layerId: 'base', rotation: 90, bounds: { x: 300, y: 0, width: 200, height: 100 }, container: { padding: 10 }, data: { title: 'Team' } },
    { id: 'a', type: 'rectangle', pageId: 'page', layerId: 'base', bounds: { x: 0, y: 0, width: 100, height: 50 }, labels: [{ id: 'a-label', text: 'Request', position: { x: 0, y: 0 } }], ports: [{ id: 'a-out', position: { x: 1, y: 0.5 }, mode: 'dynamic', data: { title: 'Out' } }] },
    { id: 'b', type: 'rectangle', pageId: 'page', layerId: 'base', bounds: { x: 0, y: 100, width: 100, height: 50 } },
    { id: 'note', type: 'note', pageId: 'page', layerId: 'notes', bounds: { x: 0, y: 300, width: 100, height: 50 } },
    { id: 'ice', type: 'rectangle', pageId: 'page', layerId: 'frozen', bounds: { x: 0, y: 500, width: 100, height: 50 } },
    { id: 'link', type: 'rectangle', pageId: 'other', layerId: 'other-layer', bounds: { x: 0, y: 0, width: 100, height: 50 }, link: { pageId: 'page', nodeId: 'a' } },
    { id: 'frame', type: 'rectangle', pageId: 'page', layerId: 'base', frame: true, bounds: { x: 0, y: 700, width: 100, height: 100 } },
  ],
  connectors: [{ id: 'ab', type: 'straight', pageId: 'page', layerId: 'base', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'b' } }],
};

function setup(input: DiagramModelInput = MODEL) {
  const created = createDiagramStore(input);
  if (!created.ok) {
    throw new Error(created.diagnostics.map((item) => `${item.path} ${item.message}`).join('\n'));
  }
  const store = created.value;
  const cache = new DiagramSceneCache(store, 'page');
  const editor = new DiagramEditor(store, () => cache.scene);
  return { store, cache, editor, structure: new DiagramStructure(cache, editor), swimlanes: new DiagramSwimlanes(store, editor) };
}

const world = (cache: DiagramSceneCache, id: string) => cache.scene.nodes.get(id)?.worldBounds;
const close = (value: { x: number; y: number; width: number; height: number } | undefined, expected: { x: number; y: number; width: number; height: number }) => {
  expect(value?.x).toBeCloseTo(expected.x);
  expect(value?.y).toBeCloseTo(expected.y);
  expect(value?.width).toBeCloseTo(expected.width);
  expect(value?.height).toBeCloseTo(expected.height);
};

describe('DiagramStructure', () => {
  it('reparents through a rotated container keeping the world place', () => {
    const { cache, structure, store } = setup();
    const before = world(cache, 'a') as NonNullable<ReturnType<typeof world>>;
    expect(structure.execute({ kind: 'reparent', ids: ['a', 'a'], parentId: 'team' }).status).toBe('committed');
    expect(store.getRecord('nodes', 'a')).toMatchObject({ parentId: 'team', rotation: 270 });
    close(world(cache, 'a'), before);
    expect(structure.execute({ kind: 'reparent', ids: ['a'], parentId: null }).status).toBe('committed');
    expect(store.getRecord('nodes', 'a')?.rotation).toBe(0);
    close(world(cache, 'a'), before);
    expect(structure.availability({ kind: 'reparent', ids: [], parentId: null }).diagnostics[0].message).toBe('Nothing to move.');
    expect(structure.availability({ kind: 'reparent', ids: ['team'], parentId: 'team' }).diagnostics[0].code).toBe('ownership-cycle');
    expect(structure.availability({ kind: 'reparent', ids: ['a'], parentId: 'b' }).diagnostics[0].message).toBe('The destination is not a container.');
    expect(structure.availability({ kind: 'reparent', ids: ['a'], parentId: null, layerId: 'frozen' }).diagnostics[0].message).toBe('The layer is locked.');
    expect(structure.availability({ kind: 'reparent', ids: ['a'], parentId: null, layerId: 'other-layer' }).diagnostics[0].message).toBe('The layer is not on the page.');
    expect(structure.availability({ kind: 'reparent', ids: ['a'], parentId: null, pageId: 'nowhere' }).diagnostics[0].message).toBe('The page does not exist.');
    expect(structure.availability({ kind: 'reparent', ids: ['ice'], parentId: null }).diagnostics[0].message).toBe('The layer is locked.');
    expect(structure.execute({ kind: 'reparent', ids: ['note'], parentId: null, layerId: 'base' }).status).toBe('committed');
    expect(store.getRecord('nodes', 'note')?.layerId).toBe('base');
  });

  it('moves whole subgraphs across pages and updates links', () => {
    const { structure, store } = setup();
    expect(structure.availability({ kind: 'reparent', ids: ['a'], parentId: null, pageId: 'other' }).diagnostics[0].message).toBe('A connector would join two pages; move the whole connected group.');
    expect(structure.execute({ kind: 'reparent', ids: ['a', 'b'], parentId: null, pageId: 'other' }).status).toBe('committed');
    expect(store.getRecord('nodes', 'a')).toMatchObject({ pageId: 'other', layerId: 'other-layer' });
    expect(store.getRecord('connectors', 'ab')).toMatchObject({ pageId: 'other', layerId: 'other-layer' });
    expect(store.getRecord('nodes', 'link')?.link).toEqual({ pageId: 'other', nodeId: 'a' });
  });

  it('groups and ungroups', () => {
    const { cache, structure, store, editor } = setup();
    const before = world(cache, 'b') as NonNullable<ReturnType<typeof world>>;
    const grouped = structure.execute({ kind: 'group', ids: ['a', 'b'] });
    expect(grouped).toMatchObject({ status: 'committed', createdIds: ['group'] });
    expect(store.getRecord('nodes', 'group')).toMatchObject({ type: 'container', bounds: { x: -12, y: -12, width: 124, height: 174 }, container: { padding: 12 } });
    expect(store.getRecord('nodes', 'a')?.parentId).toBe('group');
    close(world(cache, 'b'), before);
    expect(structure.execute({ kind: 'group', ids: ['note'], group: { id: 'pack', container: { padding: 0 } } }).createdIds).toEqual(['pack']);
    expect(structure.availability({ kind: 'group', ids: ['b'], group: { id: 'pack' } }).diagnostics[0].code).toBe('duplicate-id');
    expect(structure.availability({ kind: 'group', ids: ['b', 'team'] }).diagnostics[0].message).toBe('Grouped nodes share a parent and a layer.');
    expect(structure.availability({ kind: 'group', ids: [] }).diagnostics[0].message).toBe('Nothing to group.');
    expect(structure.execute({ kind: 'group', ids: ['team'] }).createdIds).toEqual(['group-2']);
    expect(structure.execute({ kind: 'ungroup', id: 'group' }).status).toBe('committed');
    expect(store.getRecord('nodes', 'group')).toBeUndefined();
    close(world(cache, 'b'), before);
    expect(structure.availability({ kind: 'ungroup', id: 'a' }).diagnostics[0].code).toBe('invalid-reference');
    store.transact({ id: 'pin', origin: { kind: 'api' }, commands: [{ kind: 'add', collection: 'connectors', record: { id: 'to-pack', type: 'straight', pageId: 'page', layerId: 'base', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'pack' }, waypoints: [], labels: [] } }] });
    expect(structure.availability({ kind: 'ungroup', id: 'pack' }).diagnostics[0].message).toBe('Connectors end at the group.');
    store.transact({ id: 'link-team', origin: { kind: 'api' }, commands: [{ kind: 'update', collection: 'nodes', id: 'b', changes: { link: { pageId: 'page', nodeId: 'group-2' } } }] });
    expect(structure.availability({ kind: 'ungroup', id: 'group-2' }).diagnostics[0].message).toBe('Links or attached nodes point at the group.');
    editor.configure({ constraints: new Map([['b', { move: false }]]) });
    expect(structure.availability({ kind: 'group', ids: ['b'] }).available).toBe(false);
    editor.configure({ readOnly: true });
    expect(structure.availability({ kind: 'page-update', id: 'page', name: 'x' }).diagnostics[0].message).toBe('The diagram is read-only.');
  });

  it('ungroups containers that own connectors and empty ones', () => {
    const { structure, store } = setup({
      nodes: [
        { id: 'box', type: 'container', bounds: { x: 0, y: 0, width: 300, height: 200 }, container: {} },
        { id: 'in1', type: 'rectangle', parentId: 'box', bounds: { x: 10, y: 10, width: 50, height: 50 } },
        { id: 'in2', type: 'rectangle', parentId: 'box', bounds: { x: 100, y: 10, width: 50, height: 50 } },
        { id: 'empty', type: 'container', bounds: { x: 400, y: 0, width: 100, height: 100 }, container: {} },
      ],
      connectors: [{ id: 'inner', type: 'straight', parentId: 'box', source: { kind: 'node', nodeId: 'in1' }, target: { kind: 'node', nodeId: 'in2' } }],
    });
    expect(structure.execute({ kind: 'ungroup', id: 'box' }).status).toBe('committed');
    expect(store.getRecord('connectors', 'inner')?.parentId).toBeUndefined();
    expect(structure.execute({ kind: 'ungroup', id: 'empty' }).status).toBe('committed');
  });

  it('changes container settings', () => {
    const { structure, store, editor } = setup();
    expect(structure.execute({ kind: 'container', id: 'team', value: { sizing: 'children', padding: 20, collapsed: true } }).status).toBe('committed');
    expect(store.getRecord('nodes', 'team')?.container).toEqual({ sizing: 'children', padding: 20, collapsed: true });
    expect(structure.execute({ kind: 'container', id: 'team', value: null }).status).toBe('committed');
    structure.execute({ kind: 'container', id: 'team', value: {} });
    structure.execute({ kind: 'reparent', ids: ['b'], parentId: 'team' });
    expect(structure.availability({ kind: 'container', id: 'team', value: null }).diagnostics[0].message).toBe('A container with content stays a container.');
    expect(structure.availability({ kind: 'container', id: 'frame', value: {} }).available).toBe(false);
    expect(structure.availability({ kind: 'container', id: 'missing', value: {} }).diagnostics[0].code).toBe('invalid-reference');
    editor.configure({ constraints: new Map([['team', { content: false }]]) });
    expect(structure.availability({ kind: 'container', id: 'team', value: {} }).available).toBe(false);
    expect(structure.availability({ kind: 'reparent', ids: ['a'], parentId: 'team' }).available).toBe(false);
  });

  it('edits pages and layers', () => {
    const { structure, store } = setup();
    expect(structure.execute({ kind: 'page-add', page: { id: 'third', name: 'Third' }, layer: { id: 'third-layer', name: 'Layer' } }).createdIds).toEqual(['third']);
    expect(structure.availability({ kind: 'page-add', page: { id: 'third', name: 'x' }, layer: { id: 'x', name: 'x' } }).diagnostics[0].code).toBe('duplicate-id');
    expect(structure.availability({ kind: 'page-add', page: { id: 'same', name: 'x' }, layer: { id: 'same', name: 'x' } }).available).toBe(false);
    expect(structure.execute({ kind: 'page-update', id: 'third', name: 'Renamed' }).status).toBe('committed');
    expect(structure.availability({ kind: 'page-update', id: 'missing', name: 'x' }).available).toBe(false);
    expect(structure.execute({ kind: 'layer-add', layer: { id: 'top', name: 'Top', pageId: 'page' }, index: 0 }).status).toBe('committed');
    expect(store.getSnapshot().layers.filter((layer) => layer.pageId === 'page').map((layer) => layer.id)).toEqual(['top', 'base', 'notes', 'frozen']);
    expect(structure.execute({ kind: 'layer-add', layer: { id: 'end', name: 'End', pageId: 'page' }, index: 99 }).status).toBe('committed');
    expect(structure.execute({ kind: 'layer-add', layer: { id: 'last', name: 'Last', pageId: 'third' } }).status).toBe('committed');
    expect(structure.availability({ kind: 'layer-add', layer: { id: 'top', name: 'x', pageId: 'page' } }).diagnostics[0].code).toBe('duplicate-id');
    expect(structure.availability({ kind: 'layer-add', layer: { id: 'nope', name: 'x', pageId: 'missing' } }).diagnostics[0].code).toBe('invalid-reference');
    expect(structure.execute({ kind: 'layer-update', id: 'notes', name: 'Comments', visible: false, locked: true }).status).toBe('committed');
    expect(store.getSnapshot().layers.find((layer) => layer.id === 'notes')).toMatchObject({ name: 'Comments', visible: false, locked: true });
    expect(structure.execute({ kind: 'layer-update', id: 'notes', visible: true, locked: false }).status).toBe('committed');
    expect(store.getSnapshot().layers.find((layer) => layer.id === 'notes')?.visible).toBeUndefined();
    expect(structure.availability({ kind: 'layer-update', id: 'missing' }).available).toBe(false);
    expect(structure.execute({ kind: 'layer-order', pageId: 'page', ids: ['base', 'top', 'notes', 'frozen', 'end'] }).status).toBe('committed');
    expect(structure.availability({ kind: 'layer-order', pageId: 'page', ids: ['base'] }).diagnostics[0].message).toBe('List every layer of the page once.');
    expect(structure.execute({ kind: 'layer-remove', id: 'top' }).status).toBe('committed');
    expect(structure.availability({ kind: 'layer-remove', id: 'notes' }).diagnostics[0].message).toBe('A layer with content needs another layer of its page to take it.');
    expect(structure.execute({ kind: 'layer-remove', id: 'notes', relocateTo: 'base' }).status).toBe('committed');
    expect(store.getRecord('nodes', 'note')?.layerId).toBe('base');
    expect(structure.availability({ kind: 'layer-remove', id: 'missing' }).available).toBe(false);
    expect(structure.availability({ kind: 'page-remove', id: 'page' }).diagnostics[0].message).toBe('The page has content; remove it with cascade.');
    expect(structure.availability({ kind: 'page-remove', id: 'page', cascade: true }).diagnostics[0].message).toBe('Links on other pages point at this page.');
    expect(structure.execute({ kind: 'page-remove', id: 'other', cascade: true }).status).toBe('committed');
    expect(structure.execute({ kind: 'page-remove', id: 'third' }).status).toBe('committed');
    expect(structure.availability({ kind: 'page-remove', id: 'missing' }).available).toBe(false);
    expect(structure.execute({ kind: 'page-remove', id: 'page', cascade: true }).status).toBe('committed');
    expect(store.getSnapshot().pages).toEqual([]);
  });
});

describe('swimlanes', () => {
  const pool = {
    orientation: 'horizontal' as const,
    lanes: [
      { id: 'intake', name: 'Intake', size: 160, minSize: 120 },
      { id: 'work', name: 'Work', size: 120 },
    ],
  };

  it('lays out horizontal and vertical pools with phases', () => {
    const layout = layoutDiagramPool(pool);
    expect(layout).toMatchObject({ width: 512, height: 280, header: { x: 0, y: 0, width: 32, height: 280 } });
    expect(layout.lanes[1]).toMatchObject({ bounds: { x: 32, y: 160, width: 480, height: 120 }, header: { x: 0, y: 0, width: 80, height: 120 } });
    const phased = layoutDiagramPool({ ...pool, headerPosition: 'top', phases: [{ id: 'plan', name: 'Plan', size: 200 }, { id: 'do', name: 'Do', size: 100 }], laneHeaderSize: 0 });
    expect(phased).toMatchObject({ width: 300, height: 340, header: { x: 0, y: 0, width: 300, height: 32 } });
    expect(phased.phases[1]).toMatchObject({ bounds: { x: 200, y: 32, width: 100, height: 308 }, header: { x: 200, y: 32, width: 100, height: 28 } });
    expect(phased.lanes[0].header).toBeNull();
    const vertical = layoutDiagramPool({ ...pool, orientation: 'vertical', headerSize: 0, lanes: [{ ...pool.lanes[0], collapsed: true }, pool.lanes[1]] });
    expect(vertical).toMatchObject({ width: 32 + 120, height: 480, header: null });
    expect(vertical.lanes[0].bounds).toEqual({ x: 0, y: 0, width: DIAGRAM_COLLAPSED_LANE_SIZE, height: 480 });
    expect(layoutDiagramPool({ ...pool, orientation: 'vertical', headerPosition: 'left' }).header).toEqual({ x: 0, y: 0, width: 32, height: 480 });
  });

  function withPool() {
    const parts = setup({ nodes: [{ id: 'free', type: 'rectangle', bounds: { x: 900, y: 0, width: 60, height: 40 } }] });
    const created = parts.swimlanes.execute({ kind: 'create', pool: { id: 'pool', pageId: 'page', layerId: 'layer', bounds: { x: 0, y: 0, width: 1, height: 1 }, labels: [{ id: 'pool-label', text: 'Orders', position: { x: 0, y: 0 } }], pool } });
    expect(created).toMatchObject({ status: 'committed', createdIds: ['pool'] });
    return parts;
  }

  it('creates pools and edits lanes', () => {
    const { swimlanes, store } = withPool();
    expect(store.getRecord('nodes', 'pool')?.bounds).toMatchObject({ width: 512, height: 280 });
    expect(store.getRecord('nodes', 'work')).toMatchObject({ laneOf: 'pool', parentId: 'pool', bounds: { y: 160 } });
    expect(swimlanes.poolOf('work')?.id).toBe('pool');
    expect(swimlanes.poolOf('pool')?.id).toBe('pool');
    expect(swimlanes.poolOf('free')).toBeNull();
    expect(swimlanes.execute({ kind: 'lane-insert', poolId: 'pool', lane: { id: 'review', name: 'Review', size: 100 }, index: 1 }).createdIds).toEqual(['review']);
    expect(store.getRecord('nodes', 'work')?.bounds.y).toBe(260);
    expect(swimlanes.availability({ kind: 'lane-insert', poolId: 'pool', lane: { id: 'free', name: 'x', size: 100 } }).diagnostics[0].code).toBe('duplicate-id');
    expect(swimlanes.execute({ kind: 'lane-update', poolId: 'pool', laneId: 'review', changes: { size: 140, name: 'Check' } }).status).toBe('committed');
    expect(swimlanes.availability({ kind: 'lane-update', poolId: 'pool', laneId: 'intake', changes: { size: 100 } }).diagnostics[0].message).toContain('at least');
    expect(swimlanes.availability({ kind: 'lane-update', poolId: 'pool', laneId: 'missing', changes: {} }).diagnostics[0].code).toBe('invalid-reference');
    expect(swimlanes.execute({ kind: 'lane-update', poolId: 'pool', laneId: 'review', changes: { collapsed: true } }).status).toBe('committed');
    expect(store.getRecord('nodes', 'review')?.bounds.height).toBe(32);
    expect(swimlanes.execute({ kind: 'lane-order', poolId: 'pool', ids: ['work', 'review', 'intake'] }).status).toBe('committed');
    expect(store.getRecord('nodes', 'work')?.bounds.y).toBe(0);
    expect(swimlanes.availability({ kind: 'lane-order', poolId: 'pool', ids: ['work'] }).available).toBe(false);
    expect(swimlanes.execute({ kind: 'update', poolId: 'pool', changes: { orientation: 'vertical' } }).status).toBe('committed');
    expect(store.getRecord('nodes', 'pool')?.bounds).toMatchObject({ width: 280 + 32 - 140 + 32 - 120 + 120 + 140 - 32 + 0, height: 512 });
    expect(swimlanes.availability({ kind: 'update', poolId: 'missing', changes: {} }).diagnostics[0].code).toBe('invalid-reference');
  });

  it('transfers content, keeps it fitting and removes lanes with their content', () => {
    const { swimlanes, store, editor } = withPool();
    expect(swimlanes.execute({ kind: 'transfer', ids: ['free'], laneId: 'intake', position: { x: 100, y: 20 } }).status).toBe('committed');
    expect(store.getRecord('nodes', 'free')).toMatchObject({ parentId: 'intake', bounds: { x: 100, y: 20 } });
    expect(swimlanes.availability({ kind: 'lane-update', poolId: 'pool', laneId: 'intake', changes: { size: 50, minSize: 0 } }).diagnostics[0].message).toBe('The content of a lane would no longer fit.');
    expect(swimlanes.availability({ kind: 'transfer', ids: ['free'], laneId: 'work', position: { x: 10, y: 0 } }).diagnostics[0].message).toBe('The content would not fit the lane.');
    expect(swimlanes.availability({ kind: 'update', poolId: 'pool', changes: { length: 60 } }).diagnostics[0].message).toBe('The content of a lane would no longer fit.');
    expect(swimlanes.availability({ kind: 'lane-remove', poolId: 'pool', laneId: 'intake' }).diagnostics[0].message).toBe('The lane has content; relocate it or remove it with cascade.');
    expect(swimlanes.availability({ kind: 'lane-remove', poolId: 'pool', laneId: 'intake', relocateTo: 'nowhere' }).diagnostics[0].code).toBe('invalid-reference');
    expect(swimlanes.execute({ kind: 'lane-remove', poolId: 'pool', laneId: 'intake', relocateTo: 'work' }).status).toBe('committed');
    expect(store.getRecord('nodes', 'free')?.parentId).toBe('work');
    expect(swimlanes.availability({ kind: 'lane-remove', poolId: 'pool', laneId: 'work' }).diagnostics[0].message).toBe('The last lane goes with its pool.');
    swimlanes.execute({ kind: 'lane-insert', poolId: 'pool', lane: { id: 'spare', name: 'Spare', size: 80 } });
    expect(swimlanes.execute({ kind: 'lane-remove', poolId: 'pool', laneId: 'spare' }).status).toBe('committed');
    swimlanes.execute({ kind: 'lane-insert', poolId: 'pool', lane: { id: 'spare', name: 'Spare', size: 80 } });
    expect(swimlanes.execute({ kind: 'lane-remove', poolId: 'pool', laneId: 'work', cascade: true }).status).toBe('committed');
    expect(store.getRecord('nodes', 'free')).toBeUndefined();
    expect(swimlanes.availability({ kind: 'lane-remove', poolId: 'pool', laneId: 'work' }).diagnostics[0].code).toBe('invalid-reference');
    expect(swimlanes.availability({ kind: 'transfer', ids: [], laneId: null }).diagnostics[0].message).toBe('Nothing to transfer.');
    expect(swimlanes.availability({ kind: 'transfer', ids: ['spare'], laneId: null }).diagnostics[0].message).toBe('Pools and lanes are not content.');
    editor.configure({ readOnly: true });
    expect(swimlanes.availability({ kind: 'remove', poolId: 'pool', cascade: true }).diagnostics[0].message).toBe('The diagram is read-only.');
  });

  it('edits phases and membership', () => {
    const { swimlanes, store, editor } = withPool();
    expect(swimlanes.execute({ kind: 'phase-insert', poolId: 'pool', phase: { id: 'plan', name: 'Plan', size: 200 } }).status).toBe('committed');
    expect(swimlanes.execute({ kind: 'phase-insert', poolId: 'pool', phase: { id: 'do', name: 'Do', size: 200 }, index: 0 }).status).toBe('committed');
    expect(swimlanes.availability({ kind: 'phase-insert', poolId: 'pool', phase: { id: 'do', name: 'x', size: 100 } }).diagnostics[0].code).toBe('duplicate-id');
    expect(store.getRecord('nodes', 'pool')?.pool?.phases?.map((phase) => phase.id)).toEqual(['do', 'plan']);
    expect(swimlanes.execute({ kind: 'phase-update', poolId: 'pool', phaseId: 'plan', changes: { size: 240 } }).status).toBe('committed');
    expect(swimlanes.availability({ kind: 'phase-update', poolId: 'pool', phaseId: 'missing', changes: {} }).available).toBe(false);
    expect(swimlanes.execute({ kind: 'phase-order', poolId: 'pool', ids: ['plan', 'do'] }).status).toBe('committed');
    expect(swimlanes.availability({ kind: 'phase-order', poolId: 'pool', ids: ['plan'] }).available).toBe(false);
    expect(swimlanes.execute({ kind: 'transfer', ids: ['free'], laneId: 'work', phaseId: 'plan', position: { x: 100, y: 20 } }).status).toBe('committed');
    expect(swimlanes.availability({ kind: 'transfer', ids: ['free'], laneId: 'work', phaseId: 'nope' }).diagnostics[0].code).toBe('invalid-reference');
    expect(swimlanes.availability({ kind: 'transfer', ids: ['free'], laneId: 'free' }).diagnostics[0].message).toBe('The destination is not a lane.');
    expect(swimlanes.availability({ kind: 'phase-remove', poolId: 'pool', phaseId: 'plan' }).diagnostics[0].message).toBe('Nodes belong to the phase; relocate them or clear their membership.');
    expect(swimlanes.availability({ kind: 'phase-remove', poolId: 'pool', phaseId: 'plan', relocateTo: 'plan' }).diagnostics[0].code).toBe('invalid-reference');
    expect(swimlanes.availability({ kind: 'phase-remove', poolId: 'pool', phaseId: 'missing' }).available).toBe(false);
    expect(swimlanes.execute({ kind: 'phase-remove', poolId: 'pool', phaseId: 'plan', relocateTo: 'do' }).status).toBe('committed');
    expect(store.getRecord('nodes', 'free')?.phaseId).toBe('do');
    expect(swimlanes.execute({ kind: 'phase-remove', poolId: 'pool', phaseId: 'do', clearMembership: true }).status).toBe('committed');
    expect(store.getRecord('nodes', 'pool')?.pool).toMatchObject({ length: 200 });
    expect(store.getRecord('nodes', 'free')?.phaseId).toBeUndefined();
    expect(swimlanes.execute({ kind: 'transfer', ids: ['free'], laneId: null, position: { x: 900, y: 0 } }).status).toBe('committed');
    expect(store.getRecord('nodes', 'free')?.parentId).toBeUndefined();
    editor.configure({ constraints: new Map([['free', { move: false }]]) });
    expect(swimlanes.availability({ kind: 'transfer', ids: ['free'], laneId: 'work' }).available).toBe(false);
    editor.configure({ constraints: new Map([['pool', { delete: false }]]) });
    expect(swimlanes.availability({ kind: 'remove', poolId: 'pool', cascade: true }).available).toBe(false);
    editor.configure({});
    expect(swimlanes.execute({ kind: 'remove', poolId: 'pool', cascade: true }).status).toBe('committed');
    expect(store.getRecord('nodes', 'work')).toBeUndefined();
  });

  it('turns content with the pool and keeps lanes tied to it', () => {
    const { swimlanes, store, editor } = withPool();
    swimlanes.execute({ kind: 'transfer', ids: ['free'], laneId: 'intake', position: { x: 100, y: 20 } });
    expect(swimlanes.execute({ kind: 'update', poolId: 'pool', changes: { orientation: 'vertical' } }).status).toBe('committed');
    expect(store.getRecord('nodes', 'free')?.bounds).toMatchObject({ x: 20, y: 100 });
    expect(swimlanes.execute({ kind: 'update', poolId: 'pool', changes: { orientation: 'horizontal', headerSize: 40 } }).status).toBe('committed');
    expect(store.getRecord('nodes', 'free')?.bounds).toMatchObject({ x: 100, y: 20 });
    expect(editor.blocked('intake', 'move')?.message).toBe('Lanes follow their pool.');
    expect(editor.blocked('intake', 'labels')).toBeNull();
    expect(editor.blocked('pool', 'resize')?.message).toBe('A pool takes the size of its lanes.');
    expect(editor.blocked('pool', 'move')).toBeNull();
  });

  it('refuses bad pools', () => {
    const { swimlanes } = withPool();
    expect(swimlanes.availability({ kind: 'create', pool: { id: 'pool', pageId: 'page', layerId: 'layer', bounds: { x: 0, y: 0, width: 1, height: 1 }, pool } }).diagnostics[0].code).toBe('duplicate-id');
    expect(swimlanes.availability({ kind: 'create', pool: { id: 'p2', pageId: 'page', layerId: 'layer', bounds: { x: 0, y: 0, width: 1, height: 1 }, pool: { orientation: 'horizontal', lanes: [] } } }).diagnostics[0].message).toBe('A pool needs at least one lane.');
    expect(swimlanes.availability({ kind: 'create', pool: { id: 'p2', pageId: 'page', layerId: 'missing', bounds: { x: 0, y: 0, width: 1, height: 1 }, pool: { orientation: 'horizontal', lanes: [{ id: 'l2', name: 'x', size: 50 }] } } }).diagnostics[0].message).toBe('The layer is missing or locked.');
    const linked = setup({ nodes: [{ id: 'free', type: 'rectangle', bounds: { x: 900, y: 0, width: 60, height: 40 } }] });
    linked.swimlanes.execute({ kind: 'create', pool: { id: 'p', pageId: 'page', layerId: 'layer', bounds: { x: 0, y: 0, width: 1, height: 1 }, pool: { orientation: 'horizontal', lanes: [{ id: 'lane-x', name: 'x', size: 50 }] } } });
    linked.store.transact({ id: 'link', origin: { kind: 'api' }, commands: [{ kind: 'update', collection: 'nodes', id: 'free', changes: { link: { pageId: 'page', nodeId: 'lane-x' } } }] });
    expect(linked.swimlanes.availability({ kind: 'remove', poolId: 'p', cascade: true }).diagnostics[0].message).toBe('Links point into the pool.');
  });
});

describe('queryDiagramSemanticPage', () => {
  it('finds records by every word and pages the results', () => {
    const { store, structure } = setup();
    structure.execute({ kind: 'reparent', ids: ['b'], parentId: 'team' });
    const model = store.getSnapshot();
    const all = queryDiagramSemanticPage(model, 'page');
    expect(all).toMatchObject({ pageName: 'Main', total: 7, matching: 7, offset: 0 });
    expect(all.entries.find((entry) => entry.id === 'b')).toMatchObject({ context: 'Base › Team', relationship: '1 connection' });
    expect(all.entries.find((entry) => entry.id === 'ab')).toMatchObject({ kind: 'connector', relationship: 'Request → b' });
    expect(queryDiagramSemanticPage(model, 'page', { search: 'REQUÉST out' }).entries.map((entry) => entry.id)).toEqual(['a']);
    expect(queryDiagramSemanticPage(model, 'page', { search: 'team' }).entries.map((entry) => entry.id)).toEqual(['team', 'b']);
    expect(queryDiagramSemanticPage(model, 'page', { limit: 3, offset: 99 })).toMatchObject({ offset: 6 });
    expect(queryDiagramSemanticPage(model, 'page', { limit: 0 }).entries).toHaveLength(7);
    expect(queryDiagramSemanticPage(model, 'page', { search: 'zzz' })).toMatchObject({ matching: 0, offset: 0, entries: [] });
    expect(queryDiagramSemanticPage(model, 'missing').pageName).toBe('missing');
    const hidden = queryDiagramSemanticPage(model, 'page', { isVisible: (id) => id !== 'a' });
    expect(hidden.entries.find((entry) => entry.id === 'a')).toMatchObject({ available: false, unavailableReason: 'not-visible' });
    structure.execute({ kind: 'container', id: 'team', value: { collapsed: true } });
    structure.execute({ kind: 'layer-update', id: 'notes', visible: false });
    const after = queryDiagramSemanticPage(store.getSnapshot(), 'page');
    expect(after.entries.find((entry) => entry.id === 'b')?.unavailableReason).toBe('collapsed');
    expect(after.entries.find((entry) => entry.id === 'note')?.unavailableReason).toBe('hidden-layer');
    store.transact({ id: 'dangle', origin: { kind: 'api' }, commands: [{ kind: 'update', collection: 'connectors', id: 'ab', changes: { target: { kind: 'point', point: { x: 0, y: 0 } } } }] });
    expect(queryDiagramSemanticPage(store.getSnapshot(), 'page', { search: 'free point' }).entries.map((entry) => entry.id)).toEqual(['a', 'ab']);
  });
});

describe('structure edge cases', () => {
  it('handles nested subtrees, lanes, blocked ungroups and layers without content', () => {
    const { structure, store, editor, swimlanes } = setup({
      pages: [
        { id: 'page', name: 'Main' },
        { id: 'far', name: 'Far' },
      ],
      layers: [
        { id: 'base', name: 'Base', pageId: 'page' },
        { id: 'far-layer', name: 'Far layer', pageId: 'far' },
      ],
      nodes: [
        { id: 'outer', type: 'container', pageId: 'page', layerId: 'base', bounds: { x: 0, y: 0, width: 400, height: 300 }, container: {} },
        { id: 'inner', type: 'container', pageId: 'page', layerId: 'base', parentId: 'outer', bounds: { x: 20, y: 20, width: 200, height: 200 }, container: {} },
        { id: 'leaf', type: 'rectangle', pageId: 'page', layerId: 'base', parentId: 'inner', bounds: { x: 10, y: 10, width: 50, height: 50 }, ports: [{ id: 'leaf-port', position: { x: 0, y: 0 } }] },
        { id: 'leaf2', type: 'rectangle', pageId: 'page', layerId: 'base', parentId: 'inner', bounds: { x: 100, y: 10, width: 50, height: 50 } },
        { id: 'box', type: 'container', pageId: 'page', layerId: 'base', bounds: { x: 600, y: 0, width: 100, height: 100 }, container: {} },
      ],
      connectors: [{ id: 'inside', type: 'straight', pageId: 'page', layerId: 'base', parentId: 'inner', source: { kind: 'node', nodeId: 'leaf' }, target: { kind: 'node', nodeId: 'leaf2' } }],
    });
    expect(structure.execute({ kind: 'reparent', ids: ['leaf', 'outer', 'inner'], parentId: null, pageId: 'far' }).status).toBe('committed');
    expect(store.getRecord('nodes', 'leaf')).toMatchObject({ pageId: 'far', layerId: 'far-layer', parentId: 'inner' });
    expect(store.getRecord('connectors', 'inside')?.pageId).toBe('far');
    expect(structure.execute({ kind: 'group', ids: ['box'], group: { container: { padding: 0 } } }).status).toBe('committed');
    expect(store.getRecord('nodes', 'group')?.bounds).toMatchObject({ x: 600, y: 0, width: 100, height: 100 });
    editor.configure({ constraints: new Map([['group', { delete: false }]]) });
    expect(structure.availability({ kind: 'ungroup', id: 'group' }).available).toBe(false);
    editor.configure({});
    swimlanes.execute({ kind: 'create', pool: { id: 'pool', pageId: 'page', layerId: 'base', bounds: { x: 0, y: 500, width: 1, height: 1 }, pool: { orientation: 'vertical', lanes: [{ id: 'lane', name: 'Lane', size: 200 }] } } });
    expect(structure.availability({ kind: 'reparent', ids: ['lane'], parentId: null }).diagnostics[0].message).toBe('Lanes move with their pool.');
    expect(structure.availability({ kind: 'ungroup', id: 'pool' }).available).toBe(false);
    expect(structure.availability({ kind: 'container', id: 'pool', value: {} }).available).toBe(false);
    expect(swimlanes.execute({ kind: 'transfer', ids: ['box'], laneId: 'lane', position: { x: 20, y: 100 } }).status).toBe('committed');
    expect(swimlanes.availability({ kind: 'transfer', ids: ['box'], laneId: 'lane', position: { x: 150, y: 100 } }).available).toBe(false);
    expect(swimlanes.availability({ kind: 'update', poolId: 'pool', changes: { length: 60 } }).diagnostics[0].message).toBe('The content of a lane would no longer fit.');
    expect(swimlanes.availability({ kind: 'lane-update', poolId: 'pool', laneId: 'lane', changes: { size: 100 } }).available).toBe(false);
    expect(swimlanes.availability({ kind: 'phase-insert', poolId: 'pool', phase: { id: 'tiny', name: 'Tiny', size: 40 } }).available).toBe(false);
    expect(swimlanes.availability({ kind: 'lane-insert', poolId: 'pool', lane: { id: 'thin', name: 'Thin', size: 10 } }).available).toBe(false);
    editor.configure({ constraints: new Map([['pool', { content: false }]]) });
    expect(swimlanes.availability({ kind: 'lane-insert', poolId: 'pool', lane: { id: 'x', name: 'x', size: 100 } }).available).toBe(false);
    editor.configure({});
    swimlanes.execute({ kind: 'lane-insert', poolId: 'pool', lane: { id: 'lane2', name: 'Lane 2', size: 100 } });
    store.transact({ id: 'edge', origin: { kind: 'api' }, commands: [{ kind: 'add', collection: 'connectors', record: { id: 'to-box', type: 'straight', pageId: 'page', layerId: 'base', source: { kind: 'node', nodeId: 'group' }, target: { kind: 'node', nodeId: 'box' }, waypoints: [], labels: [] } }] });
    expect(swimlanes.execute({ kind: 'lane-remove', poolId: 'pool', laneId: 'lane', cascade: true }).status).toBe('committed');
    expect(store.getRecord('connectors', 'to-box')).toBeUndefined();
    store.transact({ id: 'orphan', origin: { kind: 'api' }, commands: [{ kind: 'update', collection: 'nodes', id: 'pool', changes: { pool: { orientation: 'vertical', lanes: [{ id: 'lane2', name: 'Lane 2', size: 100 }], phases: [{ id: 'p1', name: 'P1', size: 100 }, { id: 'p2', name: 'P2', size: 100 }], phaseHeaderSize: 0 } } }] });
    swimlanes.execute({ kind: 'transfer', ids: ['group'], laneId: 'lane2', phaseId: 'p1', position: { x: 0, y: 100 } });
    expect(swimlanes.availability({ kind: 'phase-remove', poolId: 'pool', phaseId: 'p2' }).available).toBe(false);
    expect(swimlanes.availability({ kind: 'lane-remove', poolId: 'pool', laneId: 'missing' }).available).toBe(false);
    expect(structure.execute({ kind: 'layer-add', layer: { id: 'extra', name: 'Extra', pageId: 'page' } }).status).toBe('committed');
    store.transact({ id: 'move-edge', origin: { kind: 'api' }, commands: [{ kind: 'add', collection: 'connectors', record: { id: 'loose', type: 'straight', pageId: 'page', layerId: 'extra', source: { kind: 'point', point: { x: 0, y: 0 } }, target: { kind: 'point', point: { x: 9, y: 9 } }, waypoints: [], labels: [] } }] });
    expect(structure.execute({ kind: 'layer-remove', id: 'extra', relocateTo: 'base' }).status).toBe('committed');
    expect(store.getRecord('connectors', 'loose')?.layerId).toBe('base');
    expect(structure.execute({ kind: 'layer-update', id: 'base', name: 'Renamed' }).status).toBe('committed');
    expect(structure.execute({ kind: 'layer-remove', id: 'far-layer', relocateTo: 'base' }).status).toBe('rejected');
  });

  it('adds a layer at an index on a page without layers', () => {
    const { structure, store } = setup({ pages: [{ id: 'page', name: 'Main' }, { id: 'empty', name: 'Empty' }], layers: [{ id: 'base', name: 'Base', pageId: 'page' }], nodes: [] });
    expect(structure.execute({ kind: 'layer-remove', id: 'layer' }).status).toBe('committed');
    expect(structure.execute({ kind: 'layer-add', layer: { id: 'first', name: 'First', pageId: 'empty' }, index: 3 }).status).toBe('committed');
    expect(store.getSnapshot().layers.map((layer) => layer.id)).toEqual(['base', 'first']);
  });

  it('searches nested names, untitled ports and broken ends', () => {
    const created = createDiagramStore({
      nodes: [
        { id: 'top', type: 'container', bounds: { x: 0, y: 0, width: 400, height: 400 }, container: {}, data: { title: 'Top' } },
        { id: 'mid', type: 'container', parentId: 'top', bounds: { x: 0, y: 0, width: 300, height: 300 }, container: { collapsed: false } },
        { id: 'deep', type: 'rectangle', parentId: 'mid', bounds: { x: 0, y: 0, width: 50, height: 50 }, ports: [{ id: 'deep-port', position: { x: 0, y: 0 } }] },
      ],
    });
    if (!created.ok) {
      throw new Error('fixture');
    }
    const result = queryDiagramSemanticPage(created.value.getSnapshot(), 'page', { search: 'top deep-port' });
    expect(result.entries).toMatchObject([{ id: 'deep', context: 'Layer 1 › mid › Top', available: true }]);
    const model = created.value.getSnapshot();
    const broken = { ...model, layers: [], connectors: [{ id: 'ghost', type: 'straight' as const, pageId: 'page', layerId: 'gone', source: { kind: 'node' as const, nodeId: 'nobody' }, target: { kind: 'node' as const, nodeId: 'deep' }, waypoints: [], labels: [] }] };
    expect(queryDiagramSemanticPage(broken, 'page', { search: 'nobody' }).entries.find((entry) => entry.id === 'ghost')).toMatchObject({ id: 'ghost', context: '', relationship: 'nobody → deep' });
  });
});
