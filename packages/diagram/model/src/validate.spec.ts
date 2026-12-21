import type { DiagramModel } from './model.types';
import { isDiagramId, validateDiagramModel } from './validate';

type Mutable = Record<string, unknown> & { nodes: Record<string, unknown>[]; connectors: Record<string, unknown>[]; pages: Record<string, unknown>[]; layers: Record<string, unknown>[] };

function sample(): Mutable {
  return {
    schemaVersion: 1,
    id: 'doc',
    data: { owner: 'team' },
    pages: [
      { id: 'page', name: 'Main' },
      { id: 'other', name: 'Other' },
    ],
    layers: [
      { id: 'layer', pageId: 'page', name: 'Layer', visible: true, locked: false },
      { id: 'other-layer', pageId: 'other', name: 'Layer' },
    ],
    nodes: [
      {
        id: 'a',
        type: 'task',
        pageId: 'page',
        layerId: 'layer',
        bounds: { x: 0, y: 0, width: 100, height: 60 },
        rotation: 0,
        ports: [
          { id: 'a-out', position: { x: 1, y: 0.5 }, mode: 'dynamic', direction: 'output', connectionType: 'flow', capacity: 2, data: { title: 'Out' } },
          { id: 'a-row', position: { x: 0, y: 30 } },
        ],
        labels: [
          { id: 'a-title', text: 'A', position: { x: 50, y: 30 }, layout: 'centered-inside', align: 'center', verticalAlign: 'middle', rotation: 0, stacking: 'owner', font: { family: 'Inter', size: 14, weight: 600, color: '#123' } },
        ],
        compartments: [{ id: 'fields', title: 'Fields', subtitle: 'sub', emphasis: true, collapsed: false, rows: [{ id: 'row', text: 'id', bold: true, italic: false, underline: false, leftPortId: 'a-row' }] }],
        link: { pageId: 'other', nodeId: 'far' },
      },
      {
        id: 'b',
        type: 'task',
        pageId: 'page',
        layerId: 'layer',
        bounds: { x: 200, y: 0, width: 100, height: 60 },
        rotation: 15,
        ports: [{ id: 'b-in', position: { x: 0, y: 0.5 }, mode: 'dynamic', direction: 'input' }],
        labels: [],
        container: { sizing: 'children', padding: 12, minWidth: 10, minHeight: 10, clip: true, containment: 'inside', collapsed: false },
      },
      {
        id: 'event',
        type: 'event',
        pageId: 'page',
        layerId: 'layer',
        parentId: 'b',
        bounds: { x: 0, y: 0, width: 20, height: 20 },
        rotation: 0,
        ports: [],
        labels: [],
        attachment: { nodeId: 'b', side: 'bottom', offset: 0.5 },
      },
      {
        id: 'pool',
        type: 'pool',
        pageId: 'page',
        layerId: 'layer',
        bounds: { x: 0, y: 200, width: 400, height: 200 },
        rotation: 0,
        ports: [],
        labels: [],
        pool: {
          orientation: 'horizontal',
          headerPosition: 'left',
          headerSize: 32,
          laneHeaderSize: 80,
          phaseHeaderSize: 28,
          length: 300,
          lanes: [{ id: 'lane', name: 'Lane', size: 120, minSize: 60, collapsed: false }],
          phases: [{ id: 'phase', name: 'Plan', size: 150, minSize: 40 }],
        },
      },
      { id: 'lane', type: 'lane', pageId: 'page', layerId: 'layer', parentId: 'pool', laneOf: 'pool', bounds: { x: 0, y: 0, width: 400, height: 120 }, rotation: 0, ports: [], labels: [] },
      { id: 'step', type: 'task', pageId: 'page', layerId: 'layer', parentId: 'lane', phaseId: 'phase', bounds: { x: 10, y: 10, width: 50, height: 30 }, rotation: 0, ports: [], labels: [] },
      { id: 'frame', type: 'frame', frame: true, pageId: 'page', layerId: 'layer', bounds: { x: -50, y: -50, width: 500, height: 500 }, rotation: 0, ports: [], labels: [] },
      { id: 'far', type: 'task', pageId: 'other', layerId: 'other-layer', bounds: { x: 0, y: 0, width: 10, height: 10 }, rotation: 0, ports: [], labels: [], extensions: { txSymbol: { id: 's' } } },
    ],
    connectors: [
      {
        id: 'ab',
        type: 'polyline',
        pageId: 'page',
        layerId: 'layer',
        source: { kind: 'node', nodeId: 'a', portId: 'a-out' },
        target: { kind: 'node', nodeId: 'b', portId: 'b-in' },
        waypoints: [{ x: 150, y: 30 }],
        labels: [{ id: 'ab-label', text: 'go', position: { x: 0, y: 0 }, path: { fraction: 0.5, offset: -10, tangentOffset: 4, rotate: 'upright' } }],
        strokeDash: [8, 4],
        lineCap: 'round',
        sourceDecorator: { kind: 'crow-foot', size: 12, cardinality: '1..many' },
        targetDecorator: { kind: 'arrow', size: 10 },
        midpointAdornment: { outline: [{ x: -4, y: -4 }, { x: 4, y: -4 }, { x: 0, y: 4 }], strokes: [[{ x: 0, y: 0 }, { x: 1, y: 1 }]], fill: 'surface' },
        stacking: 'layer',
      },
      {
        id: 'curve',
        type: 'bezier',
        pageId: 'page',
        layerId: 'layer',
        parentId: 'b',
        source: { kind: 'point', point: { x: 0, y: 0 } },
        target: { kind: 'node', nodeId: 'a' },
        waypoints: [],
        labels: [],
        controls: { control1: { x: 10, y: 0 }, control2: { x: 20, y: 0 } },
      },
    ],
  };
}

function codes(model: unknown): string[] {
  const result = validateDiagramModel(model);
  return result.ok ? [] : result.diagnostics.map((item) => `${item.code} ${item.path}`);
}

function mutate(change: (model: Mutable) => void): string[] {
  const model = sample();
  change(model);
  return codes(model);
}

describe('diagram model validation', () => {
  it('accepts a complete model and returns it unchanged', () => {
    const model = sample();
    const result = validateDiagramModel(model);
    expect(result.ok).toBe(true);
    expect(result.ok && result.value).toBe(model as unknown as DiagramModel);
    expect(Object.isFrozen(model)).toBe(false);
  });

  it('checks ids', () => {
    expect(isDiagramId('a.b_c:d-1')).toBe(true);
    expect(isDiagramId('-a')).toBe(false);
    expect(isDiagramId('x'.repeat(129))).toBe(false);
    expect(isDiagramId(1)).toBe(false);
    expect(mutate((model) => (model.nodes[1]['id'] = 'a'))).toContain('duplicate-id /nodes/1/id');
    expect(mutate((model) => (model['id'] = 'bad id'))).toContain('invalid-id /id');
  });

  it('rejects a model that is not an object or has another schema', () => {
    expect(codes(null)).toEqual(['invalid-schema ']);
    expect(mutate((model) => delete model['schemaVersion'])).toEqual(['invalid-schema /schemaVersion']);
    expect(mutate((model) => (model['schemaVersion'] = 2))).toEqual(['unsupported-version /schemaVersion']);
    expect(mutate((model) => (model['extra'] = true))).toEqual(['invalid-schema /extra']);
    expect(mutate((model) => (model['pages'] = {} as never))).toContain('invalid-schema /pages');
    expect(mutate((model) => (model.pages[1] = 'x' as never))).toContain('invalid-schema /pages/1');
  });

  it('checks JSON data', () => {
    expect(mutate((model) => (model['data'] = [] as never))).toEqual(['invalid-json /data']);
    expect(mutate((model) => (model['data'] = { value: Number.NaN }))).toEqual(['invalid-json /data/value']);
    expect(mutate((model) => (model['data'] = { value: () => 1 }))).toEqual(['invalid-json /data/value']);
    expect(mutate((model) => (model['data'] = { list: [1, new Date()] }))).toEqual(['invalid-json /data/list/1']);
    let deep: Record<string, unknown> = {};
    const root = deep;
    for (let level = 0; level < 70; level += 1) {
      deep['next'] = {};
      deep = deep['next'] as Record<string, unknown>;
    }
    expect(mutate((model) => (model['data'] = root))[0]).toContain('resource-limit');
  });

  it('checks pages and layers', () => {
    expect(mutate((model) => (model.pages[0]['name'] = 3))).toEqual(['invalid-value /pages/0/name']);
    expect(mutate((model) => (model.layers[0]['visible'] = 'yes'))).toEqual(['invalid-value /layers/0/visible']);
    expect(mutate((model) => (model.layers[1]['pageId'] = 'missing'))).toContain('invalid-reference /layers/1/pageId');
  });

  it('checks node fields', () => {
    expect(mutate((model) => (model.nodes[0]['type'] = ''))).toEqual(['invalid-value /nodes/0/type']);
    expect(mutate((model) => (model.nodes[0]['bounds'] = { x: 0, y: 0, width: 0, height: 10 }))).toEqual(['invalid-geometry /nodes/0/bounds/width']);
    expect(mutate((model) => (model.nodes[0]['bounds'] = null))).toEqual(['invalid-geometry /nodes/0/bounds']);
    expect(mutate((model) => (model.nodes[0]['rotation'] = Number.POSITIVE_INFINITY))).toEqual(['invalid-geometry /nodes/0/rotation']);
    expect(mutate((model) => (model.nodes[0]['pageId'] = 'missing'))).toContain('invalid-reference /nodes/0/pageId');
    expect(mutate((model) => (model.nodes[0]['layerId'] = 'other-layer'))).toContain('invalid-reference /nodes/0/layerId');
    expect(mutate((model) => (model.nodes[0]['ports'] = null))).toContain('invalid-schema /nodes/0/ports');
    expect(mutate((model) => (model.nodes[0]['labels'] = null))).toContain('invalid-schema /nodes/0/labels');
  });

  it('checks ports', () => {
    const port = (change: Record<string, unknown>) => mutate((model) => Object.assign((model.nodes[1]['ports'] as Record<string, unknown>[])[0], change));
    expect(port({ mode: 'free' })).toEqual(['invalid-value /nodes/1/ports/0/mode']);
    expect(port({ capacity: 1.5 })).toEqual(['invalid-value /nodes/1/ports/0/capacity']);
    expect(port({ capacity: -1 })).toEqual(['invalid-value /nodes/1/ports/0/capacity']);
    expect(port({ connectionType: 1 })).toEqual(['invalid-value /nodes/1/ports/0/connectionType']);
    expect(port({ position: { x: 1 } })).toEqual(['invalid-geometry /nodes/1/ports/0/position/y']);
    expect(port({ position: 'x' })).toEqual(['invalid-geometry /nodes/1/ports/0/position']);
    expect(mutate((model) => ((model.nodes[1]['ports'] as unknown[])[0] = 'x'))).toContain('invalid-schema /nodes/1/ports/0');
  });

  it('checks labels', () => {
    const label = (change: Record<string, unknown>) => mutate((model) => Object.assign((model.nodes[0]['labels'] as Record<string, unknown>[])[0], change));
    expect(label({ text: 1 })).toEqual(['invalid-value /nodes/0/labels/0/text']);
    expect(label({ layout: 'free' })).toEqual(['invalid-value /nodes/0/labels/0/layout']);
    expect(label({ path: { fraction: 0.5 } })).toEqual(['invalid-value /nodes/0/labels/0/path']);
    expect(label({ font: 'x' })).toEqual(['invalid-schema /nodes/0/labels/0/font']);
    expect(label({ font: { color: 'red' } })).toEqual(['invalid-value /nodes/0/labels/0/font/color']);
    expect(label({ font: { size: 0 } })).toEqual(['invalid-value /nodes/0/labels/0/font/size']);
    expect(label({ font: { weight: 2000 } })).toEqual(['invalid-value /nodes/0/labels/0/font/weight']);
    expect(mutate((model) => ((model.nodes[0]['labels'] as unknown[])[0] = 3))).toContain('invalid-schema /nodes/0/labels/0');
    const connectorLabel = (change: Record<string, unknown>) => mutate((model) => Object.assign((model.connectors[0]['labels'] as Record<string, unknown>[])[0], change));
    expect(connectorLabel({ layout: 'centered-inside' })).toEqual(['invalid-value /connectors/0/labels/0/layout']);
    expect(connectorLabel({ path: { fraction: 2 } })).toEqual(['invalid-geometry /connectors/0/labels/0/path/fraction']);
    expect(connectorLabel({ path: 'x' })).toEqual(['invalid-schema /connectors/0/labels/0/path']);
    expect(connectorLabel({ path: { fraction: 0.2, rotate: 'spin' } })).toEqual(['invalid-value /connectors/0/labels/0/path/rotate']);
  });

  it('checks containers and compartments', () => {
    expect(mutate((model) => (model.nodes[1]['container'] = 'x'))).toEqual(['invalid-schema /nodes/1/container']);
    expect(mutate((model) => (model.nodes[1]['container'] = { padding: -1, minWidth: 0 }))).toEqual(['invalid-value /nodes/1/container/padding', 'invalid-value /nodes/1/container/minWidth']);
    expect(mutate((model) => (model.nodes[0]['compartments'] = 'x'))).toEqual(['invalid-schema /nodes/0/compartments']);
    expect(mutate((model) => (model.nodes[0]['compartments'] = ['x']))).toEqual(['invalid-schema /nodes/0/compartments/0']);
    expect(mutate((model) => (model.nodes[0]['compartments'] = [{ id: 'c', rows: 'x' }]))).toEqual(['invalid-schema /nodes/0/compartments/0/rows']);
    expect(mutate((model) => (model.nodes[0]['compartments'] = [{ id: 'c', rows: ['x'] }]))).toEqual(['invalid-schema /nodes/0/compartments/0/rows/0']);
    expect(mutate((model) => (model.nodes[0]['compartments'] = [{ id: 'c', rows: [{ id: 'r', text: 'x', rightPortId: 'b-in' }] }]))).toEqual([
      'invalid-reference /nodes/0/compartments/0/rows/0/rightPortId',
    ]);
  });

  it('checks pools, lanes and phases', () => {
    const pool = (change: Record<string, unknown>) => mutate((model) => (model.nodes[3]['pool'] = { ...(model.nodes[3]['pool'] as object), ...change }));
    expect(mutate((model) => (model.nodes[3]['pool'] = 'x'))).toContain('invalid-schema /nodes/3/pool');
    expect(pool({ orientation: 'diagonal' })).toEqual(['invalid-value /nodes/3/pool/orientation']);
    expect(pool({ lanes: [] })).toContain('invalid-schema /nodes/3/pool/lanes');
    expect(pool({ phases: 'x' })).toContain('invalid-schema /nodes/3/pool/phases');
    expect(pool({ lanes: ['x'] })).toContain('invalid-schema /nodes/3/pool/lanes/0');
    expect(pool({ lanes: [{ id: 'lane', name: 'Lane', size: 20 }] })).toEqual(['invalid-geometry /nodes/3/pool/lanes/0/size']);
    expect(pool({ lanes: [{ id: 'lane', name: 'Lane', size: 50, minSize: 60 }] })).toEqual(['invalid-geometry /nodes/3/pool/lanes/0/size']);
    expect(pool({ lanes: [{ id: '-', name: 'Lane', size: 50 }] })).toContain('invalid-id /nodes/3/pool/lanes/0/id');
    expect(pool({ lanes: [{ id: 'step', name: 'Lane', size: 50 }] })).toContain('invalid-reference /nodes/3/pool/lanes/0/id');
    expect(mutate((model) => (model.nodes[4]['laneOf'] = 'b'))).toContain('invalid-reference /nodes/4/laneOf');
    expect(mutate((model) => (model.nodes[5]['phaseId'] = 'missing'))).toEqual(['invalid-reference /nodes/5/phaseId']);
    expect(mutate((model) => (model.nodes[0]['phaseId'] = 'phase'))).toEqual(['invalid-reference /nodes/0/phaseId']);
  });

  it('checks ownership, frames, attachments and links', () => {
    expect(mutate((model) => (model.nodes[0]['parentId'] = 'missing'))).toEqual(['invalid-reference /nodes/0/parentId']);
    expect(mutate((model) => (model.nodes[0]['parentId'] = 'far'))).toEqual(['invalid-reference /nodes/0/parentId']);
    expect(mutate((model) => (model.nodes[0]['parentId'] = 'frame'))).toEqual(['invalid-reference /nodes/0/parentId']);
    expect(
      mutate((model) => {
        model.nodes[0]['parentId'] = 'event';
        model.nodes[1]['parentId'] = 'a';
      }),
    ).toEqual(['ownership-cycle /nodes/0/parentId', 'ownership-cycle /nodes/1/parentId', 'ownership-cycle /nodes/2/parentId']);
    expect(mutate((model) => (model.nodes[2]['attachment'] = { nodeId: 'a', side: 'top', offset: 0 }))).toEqual(['invalid-reference /nodes/2/attachment/nodeId']);
    expect(mutate((model) => (model.nodes[2]['attachment'] = 'x'))).toEqual(['invalid-schema /nodes/2/attachment']);
    expect(mutate((model) => (model.nodes[2]['attachment'] = { nodeId: 'b', side: 'middle', offset: 2 }))).toEqual([
      'invalid-value /nodes/2/attachment/side',
      'invalid-geometry /nodes/2/attachment/offset',
    ]);
    expect(mutate((model) => (model.nodes[0]['link'] = 'x'))).toEqual(['invalid-schema /nodes/0/link']);
    expect(mutate((model) => (model.nodes[0]['link'] = { pageId: 'missing' }))).toEqual(['invalid-reference /nodes/0/link/pageId']);
    expect(mutate((model) => (model.nodes[0]['link'] = { pageId: 'other', nodeId: 'b' }))).toEqual(['invalid-reference /nodes/0/link/nodeId']);
  });

  it('checks connectors and endpoints', () => {
    const connector = (change: Record<string, unknown>) => mutate((model) => Object.assign(model.connectors[0], change));
    expect(connector({ type: 'zigzag' })).toEqual(['invalid-value /connectors/0/type']);
    expect(connector({ parentId: 'frame' })).toEqual(['invalid-reference /connectors/0/parentId']);
    expect(connector({ source: 'x' })).toEqual(['invalid-schema /connectors/0/source']);
    expect(connector({ source: { kind: 'edge' } })).toEqual(['invalid-schema /connectors/0/source/kind']);
    expect(connector({ source: { kind: 'node', nodeId: 'far' } })).toEqual(['invalid-reference /connectors/0/source/nodeId']);
    expect(connector({ source: { kind: 'node', nodeId: 'frame' } })).toEqual(['invalid-reference /connectors/0/source/nodeId']);
    expect(connector({ source: { kind: 'node', nodeId: 'a', portId: 'b-in' } })).toEqual(['invalid-reference /connectors/0/source/portId']);
    expect(connector({ source: { kind: 'node', nodeId: 'b', portId: 'b-in' } })).toEqual(['invalid-reference /connectors/0/source/portId']);
    expect(connector({ target: { kind: 'node', nodeId: 'a', portId: 'a-out' } })).toEqual(['invalid-reference /connectors/0/target/portId']);
    expect(connector({ source: { kind: 'point', point: { x: 'a', y: 0 } } })).toEqual(['invalid-geometry /connectors/0/source/point/x']);
    expect(connector({ waypoints: 'x' })).toEqual(['invalid-schema /connectors/0/waypoints']);
    expect(connector({ controls: { control1: { x: 0, y: 0 }, control2: { x: 0, y: 0 } } })).toEqual(['invalid-geometry /connectors/0/controls']);
    expect(mutate((model) => (model.connectors[1]['controls'] = 'x'))).toEqual(['invalid-schema /connectors/1/controls']);
    expect(connector({ strokeDash: [] })).toEqual(['invalid-value /connectors/0/strokeDash']);
    expect(connector({ strokeDash: [0, 0] })).toEqual(['invalid-value /connectors/0/strokeDash']);
    expect(connector({ strokeDash: [100] })).toEqual(['invalid-value /connectors/0/strokeDash/0']);
    expect(connector({ lineCap: 'pointy' })).toEqual(['invalid-value /connectors/0/lineCap']);
    expect(connector({ targetDecorator: 'x' })).toEqual(['invalid-schema /connectors/0/targetDecorator']);
    expect(connector({ targetDecorator: { kind: 'arrow', size: 0 } })).toEqual(['invalid-value /connectors/0/targetDecorator/size']);
    expect(connector({ targetDecorator: { kind: 'arrow', size: 4, cardinality: '1..1' } })).toEqual(['invalid-value /connectors/0/targetDecorator/cardinality']);
    expect(connector({ sourceDecorator: { kind: 'crow-foot', size: 4 } })).toEqual(['invalid-value /connectors/0/sourceDecorator/cardinality']);
    expect(connector({ midpointAdornment: 'x' })).toEqual(['invalid-schema /connectors/0/midpointAdornment']);
    expect(connector({ cornerRadius: 12 })).toEqual([]);
    expect(connector({ cornerRadius: 500 })).toEqual(['invalid-geometry /connectors/0/cornerRadius']);
    expect(connector({ midpointAdornment: { outline: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 4 }], fill: 'line', align: 'path' } })).toEqual([]);
    expect(connector({ midpointAdornment: { outline: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 4 }], fill: 'line', align: 'turn' } })).toHaveLength(1);
    expect(connector({ midpointAdornment: { outline: [{ x: 0, y: 0 }], fill: 'surface' } })).toEqual(['invalid-geometry /connectors/0/midpointAdornment/outline']);
    expect(connector({ midpointAdornment: { outline: [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 0, y: 1 }], fill: 'surface' } })).toEqual([
      'invalid-geometry /connectors/0/midpointAdornment/outline/1/x',
    ]);
    expect(connector({ midpointAdornment: { outline: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }], fill: 'surface', strokes: 'x' } })).toEqual([
      'invalid-geometry /connectors/0/midpointAdornment/strokes',
    ]);
  });
});
