import { createDiagramModel } from './normalize';

describe('createDiagramModel', () => {
  it('completes short input with a page, a layer and defaults', () => {
    const input = { nodes: [{ id: 'a', type: 'task', bounds: { x: 0, y: 0, width: 10, height: 10 } }], connectors: [{ id: 'c', type: 'straight' as const, source: { kind: 'node' as const, nodeId: 'a' }, target: { kind: 'point' as const, point: { x: 50, y: 0 } } }] };
    const result = createDiagramModel(input);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value).toEqual({
      schemaVersion: 1,
      id: 'diagram',
      pages: [{ id: 'page', name: 'Page 1' }],
      layers: [{ id: 'layer', pageId: 'page', name: 'Layer 1' }],
      nodes: [{ id: 'a', type: 'task', pageId: 'page', layerId: 'layer', bounds: { x: 0, y: 0, width: 10, height: 10 }, rotation: 0, ports: [], labels: [] }],
      connectors: [{ id: 'c', type: 'straight', pageId: 'page', layerId: 'layer', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'point', point: { x: 50, y: 0 } }, waypoints: [], labels: [] }],
    });
    expect(Object.isFrozen(result.value.nodes[0].bounds)).toBe(true);
    expect(Object.isFrozen(input)).toBe(false);
  });

  it('picks free default ids', () => {
    const result = createDiagramModel({ nodes: [{ id: 'page', type: 'task', bounds: { x: 0, y: 0, width: 1, height: 1 }, labels: [{ id: 'layer', text: '', position: { x: 0, y: 0 } }] }] });
    expect(result.ok && result.value.pages[0].id).toBe('page-2');
    expect(result.ok && result.value.layers[0].id).toBe('layer-2');
  });

  it('adds a layer to pages without one and fills the layer page', () => {
    const result = createDiagramModel({
      pages: [{ id: 'p1', name: 'One' }],
      layers: [{ id: 'l1', name: 'Base' }],
      nodes: [{ id: 'a', type: 'task', bounds: { x: 0, y: 0, width: 1, height: 1 } }],
    });
    expect(result.ok && result.value.layers).toEqual([{ id: 'l1', pageId: 'p1', name: 'Base' }]);
    const two = createDiagramModel({ pages: [{ id: 'p1', name: 'One' }, { id: 'p2', name: 'Two' }], nodes: [] });
    expect(two.ok && two.value.layers.map((layer) => layer.pageId)).toEqual(['p1', 'p2']);
  });

  it('infers the page from the layer and the connector place from its source', () => {
    const result = createDiagramModel({
      pages: [{ id: 'p1', name: 'One' }, { id: 'p2', name: 'Two' }],
      layers: [{ id: 'l1', pageId: 'p1', name: 'A' }, { id: 'l2', pageId: 'p2', name: 'B' }, { id: 'l3', pageId: 'p2', name: 'C' }],
      nodes: [
        { id: 'a', type: 'task', layerId: 'l3', bounds: { x: 0, y: 0, width: 1, height: 1 } },
        { id: 'b', type: 'task', pageId: 'p1', bounds: { x: 0, y: 0, width: 1, height: 1 } },
      ],
      connectors: [{ id: 'c', type: 'straight', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'point', point: { x: 1, y: 1 } } }],
    });
    expect(result.ok).toBe(true);
    expect(result.ok && result.value.nodes.map((node) => [node.pageId, node.layerId])).toEqual([['p2', 'l3'], ['p1', 'l1']]);
    expect(result.ok && [result.value.connectors[0].pageId, result.value.connectors[0].layerId]).toEqual(['p2', 'l3']);
  });

  it('reports ambiguous ownership', () => {
    const pages = [{ id: 'p1', name: 'One' }, { id: 'p2', name: 'Two' }];
    const node = { id: 'a', type: 'task', bounds: { x: 0, y: 0, width: 1, height: 1 } };
    const noPage = createDiagramModel({ pages, nodes: [node] });
    expect(noPage.ok ? [] : noPage.diagnostics.map((item) => item.path)).toEqual(['/nodes/0/pageId']);
    const noLayer = createDiagramModel({ pages: [pages[0]], layers: [{ id: 'l1', name: 'A' }, { id: 'l2', name: 'B' }], nodes: [node] });
    expect(noLayer.ok ? [] : noLayer.diagnostics.map((item) => item.path)).toEqual(['/nodes/0/layerId']);
  });

  it('rejects input that is not a diagram', () => {
    const codes = (input: unknown) => {
      const result = createDiagramModel(input);
      return result.ok ? [] : result.diagnostics.map((item) => item.code);
    };
    expect(codes('x')).toEqual(['invalid-schema']);
    expect(codes({})).toEqual(['invalid-schema']);
    expect(codes({ nodes: [], schemaVersion: 3 })).toEqual(['unsupported-version']);
    expect(codes({ nodes: [], data: { bad: Number.NaN } })).toEqual(['invalid-json']);
    expect(codes({ nodes: ['x'] })).toEqual(['invalid-schema']);
    expect(codes({ nodes: [], connectors: 'x' })).toEqual(['invalid-schema']);
    expect(codes({ nodes: [], layers: ['x'] })).toEqual(['invalid-schema']);
    expect(codes({ nodes: [], connectors: ['x'] })).toEqual(['invalid-schema']);
  });

  it('keeps a complete model as is', () => {
    const first = createDiagramModel({ nodes: [{ id: 'a', type: 'task', bounds: { x: 0, y: 0, width: 1, height: 1 } }] });
    const again = first.ok ? createDiagramModel(first.value) : first;
    expect(again.ok && first.ok && again.value).toEqual(first.ok && first.value);
  });
});
