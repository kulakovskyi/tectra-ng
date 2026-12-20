import { DiagramSceneCache } from './scene-cache';
import { DiagramSession } from './session';
import { createDiagramStore, type DiagramStore } from './store';

function setup(): { store: DiagramStore; session: DiagramSession } {
  const created = createDiagramStore({
    layers: [
      { id: 'main', name: 'Main' },
      { id: 'off', name: 'Off', visible: false },
    ],
    nodes: [
      { id: 'a', type: 'task', layerId: 'main', bounds: { x: 0, y: 0, width: 100, height: 100 } },
      { id: 'b', type: 'task', layerId: 'main', bounds: { x: 300, y: 100, width: 100, height: 100 } },
      { id: 'group', type: 'container', layerId: 'main', container: { collapsed: true }, bounds: { x: 600, y: 0, width: 100, height: 50 } },
      { id: 'inner', type: 'task', layerId: 'main', parentId: 'group', bounds: { x: 0, y: 0, width: 10, height: 10 } },
      { id: 'ghost', type: 'task', layerId: 'off', bounds: { x: 0, y: 0, width: 10, height: 10 } },
    ],
    connectors: [{ id: 'ab', type: 'straight', layerId: 'main', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'b' } }],
  });
  if (!created.ok) {
    throw new Error('fixture');
  }
  return { store: created.value, session: new DiagramSession(new DiagramSceneCache(created.value, 'page')) };
}

describe('DiagramSession', () => {
  it('moves, zooms and converts between screen and world', () => {
    const { session } = setup();
    const states: number[] = [];
    const stop = session.subscribe((state) => states.push(state.viewport.zoom));
    session.resize(800, 600);
    session.resize(800, 600);
    session.panBy(10, 20);
    expect(session.state.viewport).toEqual({ x: 10, y: 20, zoom: 1 });
    expect(session.screenToWorld({ x: 110, y: 120 })).toEqual({ x: 100, y: 100 });
    session.zoomAt(2, { x: 110, y: 120 });
    expect(session.worldToScreen({ x: 100, y: 100 })).toEqual({ x: 110, y: 120 });
    session.zoomBy(1);
    expect(session.state.viewport.zoom).toBeCloseTo(2.4);
    session.zoomBy(-1);
    expect(session.state.viewport.zoom).toBeCloseTo(2);
    session.zoomAt(100);
    expect(session.state.viewport.zoom).toBe(4);
    session.zoomAt(Number.NaN);
    expect(session.state.viewport.zoom).toBe(4);
    session.zoomAt(0.001);
    expect(session.state.viewport.zoom).toBe(0.1);
    stop();
    expect(states.length).toBeGreaterThan(3);
    session.dispose();
  });

  it('fits the scene or records, frames and reveals', () => {
    const { session } = setup();
    expect(session.fit()).toBe(false);
    session.resize(800, 400);
    expect(session.fit()).toBe(true);
    expect(session.state.viewport.zoom).toBeCloseTo(736 / 700);
    session.configureNavigation({ fitMaxZoom: 1 });
    session.fit(['a']);
    expect(session.state.viewport).toEqual({ x: 350, y: 150, zoom: 1 });
    expect(session.fit(['missing'])).toBe(false);
    session.zoomAt(1);
    expect(session.reveal('b')).toBe(true);
    expect(session.worldToScreen({ x: 350, y: 150 })).toEqual({ x: 400, y: 200 });
    expect(session.reveal('ghost')).toBe(false);
    expect(session.reveal('nope')).toBe(false);
    expect(session.reveal('inner')).toBe(true);
    expect(session.worldToScreen({ x: 650, y: 25 })).toEqual({ x: 400, y: 200 });
    expect(session.reveal('ab')).toBe(true);
    session.configureNavigation({ maxZoom: 0.5, minZoom: 0.2 });
    expect(session.frame('a')).toBe(true);
    expect(session.state.viewport.zoom).toBe(0.5);
    session.configureNavigation({});
    session.zoomAt(0.2);
    expect(session.frame('a', { minZoom: 2, padding: 300 })).toBe(true);
    expect(session.state.viewport.zoom).toBe(2);
    expect(session.frame('ghost')).toBe(false);
  });

  it('keeps the camera inside scroll bounds', () => {
    const { session } = setup();
    session.resize(400, 400);
    session.configureNavigation({ scrollBounds: { x: 0, y: 0, width: 200, height: 2000 }, minZoom: 0.5, maxZoom: 0.4 });
    expect(session.state.viewport).toEqual({ x: 100, y: 0, zoom: 1 });
    session.panBy(-50, -5000);
    expect(session.state.viewport).toEqual({ x: 100, y: -1600, zoom: 1 });
    session.panBy(0, 99999);
    expect(session.state.viewport.y).toBe(0);
    session.configureNavigation({ minZoom: -1, maxZoom: Number.NaN });
    session.zoomAt(4);
    expect(session.state.viewport.zoom).toBe(4);
  });

  it('selects, focuses, hovers and switches tools, and drops records that disappear', () => {
    const { store, session } = setup();
    session.select(['a', 'ghost', 'inner', 'ab', 'nope']);
    expect(session.state.selectedIds).toEqual(['a', 'ab']);
    session.select(['a']);
    session.select(['b'], 'add');
    session.select(['b'], 'add');
    expect(session.state.selectedIds).toEqual(['a', 'b']);
    session.select(['a', 'ab'], 'toggle');
    expect(session.state.selectedIds).toEqual(['b', 'ab']);
    session.focus('b');
    session.focus('b');
    session.focus('ghost');
    expect(session.state.focusedId).toBeNull();
    session.focus('b');
    session.hover('b');
    session.hover('b');
    session.setTool('pan');
    session.setTool('pan');
    expect(session.state.tool).toBe('pan');
    store.transact({ id: 't', origin: { kind: 'user' }, commands: [{ kind: 'remove', collection: 'connectors', id: 'ab' }, { kind: 'remove', collection: 'nodes', id: 'b' }] });
    expect(session.state.selectedIds).toEqual([]);
    expect(session.state.focusedId).toBeNull();
    expect(session.state.hoveredId).toBeNull();
    store.transact({ id: 't2', origin: { kind: 'user' }, commands: [{ kind: 'update', collection: 'nodes', id: 'a', changes: { rotation: 3 } }] });
    expect(session.state.selectedIds).toEqual([]);
  });
});
