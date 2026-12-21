import { type DiagramModel, type DiagramModelInput, type DiagramSymbolDefinition, DiagramSymbolRegistry, createDiagramModel } from '@tectra-ng/diagram/model';
import type { DiagramExportAdapter, DiagramSvgDocument } from './export.types';
import { DIAGRAM_PAPER_LETTER, createDiagramPrintPlan, prepareDiagramPrintDocument } from './print';
import { createDiagramRasterPlan, isBlankDiagramCanvas, renderDiagramRaster } from './raster';
import { DIAGRAM_EXPORT_DARK_THEME, DIAGRAM_EXPORT_LIGHT_THEME, createDiagramExportScene } from './scene';
import { exportDiagramSvg, serializeDiagramSvg } from './svg';

const SYMBOL: DiagramSymbolDefinition = {
  id: 'test.valve',
  name: 'Valve',
  width: 40,
  height: 20,
  graphics: [
    { kind: 'path', d: 'M0 0 L40 20', stroke: 'currentColor', strokeWidth: 2 },
    { kind: 'rect', x: 0, y: 0, width: 40, height: 20, radius: 2, fill: 'nodeFill' },
    { kind: 'rect', x: 1, y: 1, width: 4, height: 4 },
    { kind: 'ellipse', cx: 20, cy: 10, rx: 5, ry: 5, fill: '#ff0000' },
    { kind: 'text', x: 20, y: 18, text: 'V', size: 8, anchor: 'middle', weight: 700 },
    { kind: 'text', x: 0, y: 0, text: 'plain' },
    { kind: 'text', x: 0, y: 0, text: 'red', fill: '#ff0000' },
    { kind: 'image', x: 0, y: 0, width: 4, height: 4, href: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==' },
  ],
};

const label = (id: string, text: string, extra: object = {}) => ({ id, text, position: { x: 0, y: 0 }, ...extra });

const INPUT: DiagramModelInput = {
  pages: [
    { id: 'p1', name: 'Main' },
    { id: 'p2', name: 'Empty' },
  ],
  nodes: [
    { id: 'box', type: 'rectangle', bounds: { x: 0, y: 0, width: 100, height: 40 }, rotation: 15, labels: [label('l1', 'Box\nline', { layout: 'centered-inside', font: { size: 10, weight: 600, color: '#123456' } })], data: { href: 'https://example.com' } },
    { id: 'oval', type: 'ellipse', bounds: { x: 200, y: 0, width: 80, height: 40 }, labels: [label('l2', 'Left', { layout: 'centered-inside', align: 'start' }), label('l3', 'Right', { layout: 'centered-inside', align: 'end', rotation: 90 })] },
    { id: 'gem', type: 'diamond', bounds: { x: 0, y: 100, width: 60, height: 60 }, labels: [label('l4', 'a', { align: 'center', verticalAlign: 'top' }), label('l5', 'b', { align: 'end', verticalAlign: 'middle' }), label('l6', 'c', { verticalAlign: 'bottom' }), label('l7', 'd')] },
    { id: 'memo', type: 'note', bounds: { x: 100, y: 100, width: 60, height: 60 } },
    { id: 'words', type: 'text', bounds: { x: 200, y: 100, width: 60, height: 20 }, labels: [label('l8', 'Free text')] },
    { id: 'valve', type: 'symbol', bounds: { x: 300, y: 100, width: 80, height: 40 }, extensions: { txSymbol: { id: 'test.valve' } } },
    { id: 'group', type: 'rectangle', bounds: { x: 0, y: 300, width: 200, height: 120 }, container: { sizing: 'fixed' } },
    { id: 'child', type: 'rectangle', parentId: 'group', bounds: { x: 10, y: 10, width: 40, height: 20 } },
    { id: 'outline', type: 'rectangle', frame: true, bounds: { x: 300, y: 300, width: 100, height: 100 } },
    { id: 'card', type: 'card', bounds: { x: 500, y: 0, width: 120, height: 60 } },
    { id: 'shut', type: 'rectangle', bounds: { x: 700, y: 0, width: 60, height: 60 }, container: { collapsed: true } },
    { id: 'inside', type: 'rectangle', parentId: 'shut', bounds: { x: 5, y: 5, width: 10, height: 10 } },
    { id: 'quiet', type: 'pool', bounds: { x: 0, y: 800, width: 432, height: 100 }, container: { sizing: 'fixed' }, pool: { orientation: 'horizontal', lanes: [{ id: 'lane-c', name: '', size: 100 }] } },
    { id: 'lane-c', type: 'lane', parentId: 'quiet', laneOf: 'quiet', bounds: { x: 32, y: 0, width: 400, height: 100 }, container: { sizing: 'fixed', clip: true } },
    { id: 'pool', type: 'pool', bounds: { x: 0, y: 500, width: 432, height: 200 }, labels: [label('lp', 'Orders')], container: { sizing: 'fixed' }, pool: { orientation: 'horizontal', lanes: [{ id: 'lane-a', name: 'Sales', size: 100 }, { id: 'lane-b', name: 'Support', size: 100 }] } },
    { id: 'lane-a', type: 'lane', parentId: 'pool', laneOf: 'pool', bounds: { x: 32, y: 0, width: 400, height: 100 }, container: { sizing: 'fixed', clip: true } },
    { id: 'lane-b', type: 'lane', parentId: 'pool', laneOf: 'pool', bounds: { x: 32, y: 100, width: 400, height: 100 }, container: { sizing: 'fixed', clip: true } },
  ],
  connectors: [
    { id: 'c1', type: 'straight', source: { kind: 'node', nodeId: 'box' }, target: { kind: 'node', nodeId: 'oval' }, sourceDecorator: { kind: 'circle', size: 6 }, targetDecorator: { kind: 'arrow', size: 8 }, strokeDash: [4, 2], lineCap: 'round', labels: [label('cl', 'yes', { path: { fraction: 0.5 } })] },
    { id: 'c2', type: 'straight', source: { kind: 'node', nodeId: 'gem' }, target: { kind: 'node', nodeId: 'memo' }, targetDecorator: { kind: 'open-diamond', size: 8 } },
    { id: 'c3', type: 'straight', source: { kind: 'node', nodeId: 'memo' }, target: { kind: 'point', point: { x: 180, y: 250 } }, targetDecorator: { kind: 'hollow-triangle', size: 8 } },
  ],
};

function model(input: DiagramModelInput = INPUT): DiagramModel {
  const paged = input.pages ? { ...input, nodes: input.nodes.map((node) => ({ pageId: 'p1', ...node })), connectors: (input.connectors ?? []).map((connector) => ({ pageId: 'p1', ...connector })) } : input;
  const created = createDiagramModel(paged);
  if (!created.ok) {
    throw new Error(created.diagnostics.map((entry) => `${entry.path} ${entry.message}`).join('; '));
  }
  return created.value;
}

const card: DiagramExportAdapter = ({ width, height, theme }) => [{ kind: 'rect', bounds: { x: 0, y: 0, width, height }, fill: theme.nodeFill, stroke: theme.nodeStroke }];
const photo: DiagramExportAdapter = ({ width, height }) => [{ kind: 'image', bounds: { x: 0, y: 0, width, height }, href: 'https://example.com/a.png' }];

function registry(): DiagramSymbolRegistry {
  const value = new DiagramSymbolRegistry();
  value.register(SYMBOL);
  return value;
}

describe('detached export scene', () => {
  it('draws built-in shapes, symbols, containers, lanes, labels and connectors', () => {
    const result = createDiagramExportScene(model(), { adapters: { card }, symbols: registry(), links: 'safe', fonts: [{ family: 'Brand', src: 'data:font/woff2;base64,AA' }] });
    if (!result.ok) {
      throw new Error(result.diagnostics[0].message);
    }
    expect(result.value.pages.map((page) => page.id)).toEqual(['p1', 'p2']);
    expect(result.value.pages[1].bounds).toEqual({ x: -8, y: -8, width: 17, height: 17 });
    const text = JSON.stringify(result.value.pages[0].primitives);
    expect(text).toContain('"href":"https://example.com"');
    expect(text).toContain('Sales');
    expect(text).toContain('"kind":"ellipse"');
    expect(text).toContain('"kind":"polygon"');
  });

  it('exports a selection with or without descendants and the connectors between it', () => {
    const between = createDiagramExportScene(model(), { pageIds: ['p1'], selection: { ids: ['box', 'oval', 'group'], descendants: true, edges: 'between-selected' }, adapters: { card } });
    if (!between.ok) {
      throw new Error('scene');
    }
    const drawn = JSON.stringify(between.value.pages[0].primitives);
    expect(drawn).toContain('yes');
    expect(between.value.pages[0].primitives.filter((primitive) => primitive.kind === 'group')).toHaveLength(4);
    const shallow = createDiagramExportScene(model(), { pageIds: ['p1'], selection: { ids: ['group', 'memo', 'c1', 'box', 'oval'], edges: 'selected' } });
    expect(shallow.ok && shallow.diagnostics).toEqual([]);
    const pointEnd = createDiagramExportScene(model(), { pageIds: ['p1'], selection: { ids: ['memo'], edges: 'between-selected' } });
    expect(pointEnd.ok && JSON.stringify(pointEnd.value.pages[0].primitives)).toContain('"kind":"path"');
    const picked = createDiagramExportScene(model(), { pageIds: ['p1'], selection: { ids: ['c2', 'gem'] } });
    expect(picked.ok && picked.diagnostics.map((entry) => entry.code)).toEqual(['partial-connector']);
  });

  it('refuses options it cannot honour and node types it cannot draw', () => {
    const codes = (result: ReturnType<typeof createDiagramExportScene>) => result.diagnostics.map((entry) => entry.code);
    expect(codes(createDiagramExportScene(model(), { padding: -1, scale: 0, background: 'red', theme: { text: 'var(--x)' }, pageIds: ['nope'], selection: { ids: ['ghost'] } }))).toEqual(['invalid-options', 'invalid-options', 'invalid-theme', 'invalid-options', 'unknown-page', 'unknown-record']);
    expect(codes(createDiagramExportScene(model()))).toEqual(['missing-symbol', 'missing-adapter']);
    expect(codes(createDiagramExportScene(model(), { symbols: registry(), adapters: { card: () => [] } }))).toEqual(['invalid-adapter']);
  });

  it('picks the dark theme and keeps a transparent background', () => {
    const result = createDiagramExportScene(model(), { colorScheme: 'dark', background: 'transparent', adapters: { card }, symbols: registry() });
    expect(result.ok && result.value.theme).toEqual(DIAGRAM_EXPORT_DARK_THEME);
    expect(result.ok && result.value.background).toBe('transparent');
  });
});

describe('SVG output', () => {
  it('writes one document per page with fonts, links, text and every primitive', () => {
    const scene = createDiagramExportScene(model(), { adapters: { card }, symbols: registry(), links: 'safe', scale: 2, fonts: [{ family: 'Brand', src: 'data:font/woff2;base64,AA', weight: 700, style: 'italic' }, { family: 'Plain', src: 'data:font/woff2;base64,AA' }] });
    if (!scene.ok) {
      throw new Error('scene');
    }
    const documents = serializeDiagramSvg(scene.value);
    if (!documents.ok) {
      throw new Error('svg');
    }
    const [main, empty] = documents.value;
    expect(main.width).toBe(Math.ceil(main.bounds.width * 2));
    expect(main.svg).toContain('<title>Main</title>');
    expect(main.svg).toContain('@font-face{font-family:"Brand"');
    expect(main.svg).toContain('<a href="https://example.com"');
    expect(main.svg).toContain('stroke-dasharray="4 2"');
    expect(main.svg).toContain('stroke-linecap="round"');
    expect(main.svg).toContain('paint-order="stroke"');
    expect(main.svg).toContain('dominant-baseline="hanging"');
    expect(main.svg).toContain('<image');
    expect(main.svg).toContain('Box</tspan>');
    expect(empty.svg).toContain('<title>Empty</title>');
    const transparent = createDiagramExportScene(model({ nodes: [{ id: 'a', type: 'rectangle', bounds: { x: 0, y: 0, width: 10, height: 10 } }] }), { background: 'transparent' });
    expect(transparent.ok && serializeDiagramSvg(transparent.value).ok).toBe(true);
    expect(transparent.ok && JSON.stringify(serializeDiagramSvg(transparent.value))).not.toContain('fill=\\"#f6f8fa\\"');
  });

  it('writes every kind of primitive and paint', () => {
    const documents = serializeDiagramSvg({
      version: 1,
      background: '#ffffff',
      theme: DIAGRAM_EXPORT_DARK_THEME,
      scale: 1,
      fonts: [],
      pages: [
        {
          id: 'p',
          name: 'P',
          bounds: { x: 0, y: 0, width: 100, height: 100 },
          primitives: [
            { kind: 'group', opacity: 0.5, children: [{ kind: 'rect', bounds: { x: 0, y: 0, width: 10, height: 10 } }] },
            { kind: 'rect', bounds: { x: 0, y: 0, width: 10, height: 10 }, stroke: '#000000', dash: [], opacity: 0.5 },
            { kind: 'path', d: 'M0 0L1 1', stroke: 'none', opacity: 1 },
            { kind: 'text', x: 0, y: 0, lines: ['a', 'b'], size: 10, color: '#000000', family: 'Brand', baseline: 'bottom' },
            { kind: 'text', x: 0, y: 0, lines: ['c'], size: 10, color: '#000000', family: 'Brand' },
          ],
        },
      ],
    });
    const svg = documents.ok ? documents.value[0].svg : '';
    expect(svg).toContain('<g opacity="0.5">');
    expect(svg).toContain('stroke-width="1"');
    expect(svg).toContain('dominant-baseline="text-after-edge"');
    expect(svg).toContain('text-anchor="start" dominant-baseline="alphabetic"');
  });

  it('draws rounded bends as curves', () => {
    const scene = createDiagramExportScene(
      model({
        nodes: [
          { id: 'a', type: 'rectangle', bounds: { x: 0, y: 0, width: 40, height: 40 } },
          { id: 'b', type: 'rectangle', bounds: { x: 200, y: 160, width: 40, height: 40 } },
        ],
        connectors: [{ id: 'ab', type: 'orthogonal', cornerRadius: 12, source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'b' } }],
      }),
    );
    const text = scene.ok ? JSON.stringify(scene.value.pages[0].primitives) : '';
    expect(text).toMatch(/"d":"M [^"]* C /);
  });

  it('draws midpoint adornments in every fill', () => {
    const outline = [{ x: -4, y: -4 }, { x: 4, y: -4 }, { x: 0, y: 4 }];
    const scene = createDiagramExportScene(
      model({
        nodes: [
          { id: 'a', type: 'rectangle', bounds: { x: 0, y: 0, width: 40, height: 40 } },
          { id: 'b', type: 'rectangle', bounds: { x: 200, y: 0, width: 40, height: 40 } },
        ],
        connectors: (['line', 'muted', 'surface'] as const).map((fill) => ({
          id: fill,
          type: 'straight' as const,
          source: { kind: 'node' as const, nodeId: 'a' },
          target: { kind: 'node' as const, nodeId: 'b' },
          midpointAdornment: { outline, fill, strokes: [[{ x: 0, y: 0 }, { x: 2, y: 2 }]] },
        })),
      }),
    );
    const fills = scene.ok ? scene.value.pages[0].primitives.filter((primitive) => primitive.kind === 'path' && primitive.d.endsWith('Z')).map((primitive) => (primitive as { fill?: string }).fill) : [];
    expect(fills).toEqual([DIAGRAM_EXPORT_LIGHT_THEME.connector, DIAGRAM_EXPORT_LIGHT_THEME.nodeStroke, DIAGRAM_EXPORT_LIGHT_THEME.surface]);
  });

  it('draws compartments with headings and rows', () => {
    const scene = createDiagramExportScene(
      model({
        nodes: [
          {
            id: 'table',
            type: 'rectangle',
            bounds: { x: 0, y: 0, width: 200, height: 120 },
            compartments: [
              { id: 'c1', title: 'users', subtitle: 'table', rows: [{ id: 'r1', text: 'id', bold: true }] },
              { id: 'c2', rows: [{ id: 'r2', text: 'name' }] },
              { id: 'c3', title: 'Plain', rows: [] },
            ],
          },
        ],
      }),
    );
    const text = scene.ok ? JSON.stringify(scene.value.pages[0].primitives) : '';
    expect(text).toContain('"lines":["users","table"]');
    expect(text).toContain('"lines":["Plain"]');
    expect(text).toContain('"lines":["name"]');
    expect(text).toContain('"d":"M 0 ');
  });

  it('stops at its limits', () => {
    const scene = createDiagramExportScene(model({ nodes: [{ id: 'a', type: 'rectangle', bounds: { x: 0, y: 0, width: 10, height: 10 } }] }));
    if (!scene.ok) {
      throw new Error('scene');
    }
    expect(serializeDiagramSvg(scene.value, { primitives: 0 }).diagnostics[0].code).toBe('resource-limit');
    expect(serializeDiagramSvg(scene.value, { bytes: 10 }).diagnostics[0].code).toBe('resource-limit');
  });

  it('resolves images through the resource provider', async () => {
    const options = { adapters: { card: photo }, symbols: registry() };
    const missing = await exportDiagramSvg(model(), options);
    expect(missing.diagnostics.map((entry) => entry.code)).toEqual(['resource-required']);
    const empty = await exportDiagramSvg(model(), { ...options, resourceProvider: async () => null });
    expect(empty.diagnostics.map((entry) => entry.code)).toEqual(['resource-missing']);
    const ok = await exportDiagramSvg(model(), { ...options, resourceProvider: async () => 'data:image/png;base64,AA' });
    expect(ok.ok && ok.value[0].svg).toContain('data:image/png;base64,AA');
    const controller = new AbortController();
    const cancelled = await exportDiagramSvg(model(), {
      ...options,
      signal: controller.signal,
      resourceProvider: async () => {
        controller.abort();
        return 'data:image/png;base64,AA';
      },
    });
    expect(cancelled.diagnostics[0].code).toBe('cancelled');
    expect((await exportDiagramSvg(model(), { padding: -1 })).ok).toBe(false);
    expect((await exportDiagramSvg(model(), { ...options, resourceProvider: async () => 'data:image/png;base64,AA' }, { bytes: 10 })).ok).toBe(false);
  });
});

const DOCUMENT: DiagramSvgDocument = { pageId: 'p1', name: 'Main', svg: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100" viewBox="0 0 300 100"><title>Main</title><rect id="r" width="10" height="10" fill="url(#g)"/></svg>', width: 300, height: 100, bounds: { x: 0, y: 0, width: 300, height: 100 } };

describe('raster plan', () => {
  it('checks the options and plans tiles', () => {
    const code = (options: Parameters<typeof createDiagramRasterPlan>[1], document = DOCUMENT) => {
      const plan = createDiagramRasterPlan(document, options);
      return plan.ok ? 'ok' : plan.diagnostics[0].code;
    };
    expect(code({ format: 'gif' as 'png' })).toBe('raster-invalid-options');
    expect(code({ format: 'png', quality: 0.5 })).toBe('raster-invalid-options');
    expect(code({ format: 'jpeg', background: '#fff', quality: 2 })).toBe('raster-invalid-options');
    expect(code({ format: 'png', background: 'red' })).toBe('raster-invalid-options');
    expect(code({ format: 'jpeg' })).toBe('raster-invalid-options');
    expect(code({ format: 'jpeg', background: 'transparent' })).toBe('raster-invalid-options');
    expect(code({ format: 'png', scale: 0 })).toBe('raster-invalid-options');
    expect(code({ format: 'png' }, { ...DOCUMENT, width: 2_000_000 })).toBe('raster-plan-failed');
    expect(code({ format: 'png' }, { ...DOCUMENT, width: 9000 })).toBe('raster-plan-failed');
    expect(code({ format: 'png', mode: 'tiles', tileSize: 8 })).toBe('raster-invalid-options');
    expect(code({ format: 'png', mode: 'tiles', tileSize: 16, limits: { tiles: 2 } })).toBe('raster-plan-failed');
    expect(createDiagramRasterPlan(DOCUMENT, { format: 'png', mode: 'tiles' }).ok).toBe(true);
    const tiles = createDiagramRasterPlan(DOCUMENT, { format: 'png', mode: 'tiles', tileSize: 128, scale: 1 });
    expect(tiles.ok && tiles.value.tiles.map((tile) => tile.pixels.width)).toEqual([128, 128, 44]);
    expect(code({ format: 'jpeg', background: '#ffffff', quality: 0.5 })).toBe('ok');
  });
});

describe('raster render', () => {
  let pixels: Uint8ClampedArray;
  let blob: Blob | null;
  let decode: () => Promise<void>;
  let context: boolean;

  beforeEach(() => {
    pixels = new Uint8ClampedArray([0, 0, 0, 0, 255, 0, 0, 255]);
    blob = new Blob(['x'], { type: 'image/png' });
    decode = () => Promise.resolve();
    context = true;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => (context ? ({ fillRect: vi.fn(), drawImage: vi.fn(), getImageData: () => ({ data: pixels }), fillStyle: '' } as unknown as CanvasRenderingContext2D) : null) as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback: BlobCallback) => callback(blob));
    Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: () => decode() });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (HTMLImageElement.prototype as { decode?: unknown }).decode;
  });

  it('renders one image, tiles with a consumer, and checks for empty output', async () => {
    const single = await renderDiagramRaster(DOCUMENT, { format: 'jpeg', background: '#ffffff', quality: 0.5 });
    expect(single.ok && single.value).toMatchObject({ width: 300, height: 100, tiles: 1 });
    const received: number[] = [];
    const tiles = await renderDiagramRaster(DOCUMENT, { format: 'png', mode: 'tiles', tileSize: 128 }, async (tile) => {
      received.push(tile.index);
    });
    expect(received).toEqual([0, 1, 2]);
    expect(tiles.ok && tiles.value.blob).toBeNull();
    pixels = new Uint8ClampedArray([1, 2, 3, 4, 1, 2, 3, 4]);
    expect((await renderDiagramRaster(DOCUMENT, { format: 'png' })).diagnostics[0].code).toBe('raster-blank');
  });

  it('reports what the browser cannot do', async () => {
    expect((await renderDiagramRaster(DOCUMENT, { format: 'png', scale: -1 })).ok).toBe(false);
    blob = null;
    expect((await renderDiagramRaster(DOCUMENT, { format: 'png' })).diagnostics[0].code).toBe('raster-failed');
    context = false;
    expect((await renderDiagramRaster(DOCUMENT, { format: 'png' })).diagnostics[0].message).toContain('2D canvas');
    decode = () => Promise.reject(new Error('bad'));
    expect((await renderDiagramRaster(DOCUMENT, { format: 'png' })).diagnostics[0].message).toContain('could not draw');
    decode = () => Promise.resolve();
    const controller = new AbortController();
    controller.abort();
    expect((await renderDiagramRaster(DOCUMENT, { format: 'png', signal: controller.signal })).diagnostics[0].code).toBe('cancelled');
    blob = new Blob(['x']);
    const now = vi.spyOn(Date, 'now');
    let clock = 0;
    now.mockImplementation(() => (clock += 40_000));
    expect((await renderDiagramRaster(DOCUMENT, { format: 'png' })).diagnostics[0].code).toBe('timeout');
    now.mockRestore();
    context = true;
    blob = new Blob(['x']);
    const late = new AbortController();
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation((callback: BlobCallback) => {
      late.abort();
      callback(blob);
    });
    expect((await renderDiagramRaster(DOCUMENT, { format: 'png', signal: late.signal })).diagnostics[0].code).toBe('cancelled');
    const detached = document.implementation.createHTMLDocument('x');
    expect((await renderDiagramRaster(DOCUMENT, { format: 'png' }, undefined, detached)).diagnostics[0].code).toBe('render-source-required');
  });

  it('tells a blank canvas from a drawn one', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 0;
    expect(isBlankDiagramCanvas(canvas)).toBe(true);
    canvas.width = 2;
    canvas.height = 1;
    expect(isBlankDiagramCanvas(canvas)).toBe(false);
    context = false;
    expect(isBlankDiagramCanvas(canvas)).toBe(true);
  });
});

describe('print', () => {
  it('fits pages on sheets, tiles them at actual size and checks the options', () => {
    const fit = createDiagramPrintPlan([DOCUMENT, { ...DOCUMENT, pageId: 'p2', name: 'Second' }], { orientation: 'landscape' });
    if (!fit.ok) {
      throw new Error('plan');
    }
    expect(fit.value.paperMm).toEqual({ widthMm: 297, heightMm: 210 });
    expect(fit.value.sheets).toHaveLength(2);
    expect(fit.value.sheets[0].svg).toContain('id="s0-r"');
    expect(fit.value.sheets[0].svg).toContain('url(#s0-g)');
    expect(fit.value.sheets[0].svg).not.toContain('<title>');
    const actual = createDiagramPrintPlan([{ ...DOCUMENT, bounds: { x: 0, y: 0, width: 2000, height: 1200 } }], { mode: 'actual', scale: 1, paper: DIAGRAM_PAPER_LETTER });
    expect(actual.ok && actual.value.sheets.map((sheet) => `${sheet.row}:${sheet.column}`)).toEqual(['0:0', '0:1', '0:2', '1:0', '1:1', '1:2']);
    const message = (options: Parameters<typeof createDiagramPrintPlan>[1]) => createDiagramPrintPlan([DOCUMENT], options).diagnostics[0]?.message;
    expect(message({ paper: { widthMm: 10, heightMm: 300 } })).toContain('Paper sides');
    expect(message({ marginsMm: { top: 200, right: 0, bottom: 0, left: 0 } })).toContain('Margins');
    expect(message({ paper: { widthMm: 50, heightMm: 300 }, marginsMm: { top: 0, right: 20, bottom: 0, left: 25 } })).toContain('printable area');
    expect(message({ scale: 2 })).toContain('actual mode');
    expect(message({ mode: 'actual', scale: 100 })).toContain('0.01 to 16');
    expect(createDiagramPrintPlan([{ ...DOCUMENT, bounds: { x: 0, y: 0, width: 20000, height: 20000 } }], { mode: 'actual', maxSheets: 3 }).diagnostics[0].code).toBe('print-limit');
  });

  it('prepares an invisible frame, prints from it and cleans up', async () => {
    vi.useFakeTimers();
    try {
      const plan = createDiagramPrintPlan([DOCUMENT]);
      if (!plan.ok) {
        throw new Error('plan');
      }
      const states: string[] = [];
      const prepared = await prepareDiagramPrintDocument(plan.value, document, (state) => states.push(state));
      expect(prepared.pageCount).toBe(1);
      expect(prepared.frame.contentDocument?.querySelectorAll('.sheet')).toHaveLength(1);
      const view = prepared.frame.contentWindow as Window;
      const print = vi.spyOn(view, 'print').mockImplementation(() => undefined);
      prepared.print();
      prepared.print();
      expect(print).toHaveBeenCalledTimes(1);
      view.dispatchEvent(new Event('beforeprint'));
      expect(prepared.state()).toBe('printing');
      view.dispatchEvent(new Event('afterprint'));
      expect(prepared.state()).toBe('closed');
      prepared.close();
      expect(states).toEqual(['ready', 'requested', 'printing', 'closed']);
      const again = await prepareDiagramPrintDocument(plan.value);
      vi.spyOn(again.frame.contentWindow as Window, 'print').mockImplementation(() => undefined);
      again.print();
      vi.advanceTimersByTime(120_000);
      expect(again.state()).toBe('closed');
      const empty = await prepareDiagramPrintDocument({ ...plan.value, sheets: [] });
      empty.close();
      expect(empty.frame.isConnected).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
