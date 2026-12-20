import { createDiagramModel } from './normalize';
import { createDiagramScene } from './scene';
import {
  DIAGRAM_SYMBOL_LIMITS,
  DiagramSymbolRegistry,
  type DiagramSymbolDefinition,
  createDiagramSymbolNode,
  diagramSymbolReference,
  importDiagramSymbolSvg,
  resolveDiagramSymbol,
  validateDiagramPng,
  validateDiagramSymbol,
  validateDiagramSymbolPath,
} from './symbols';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const STAR: DiagramSymbolDefinition = {
  id: 'test.star',
  name: 'Star',
  width: 40,
  height: 40,
  boundary: 'diamond',
  graphics: [
    { kind: 'path', d: 'M20 0 L25 15 L40 15 L28 25 L32 40 L20 31 L8 40 L12 25 L0 15 L15 15 Z', fill: 'nodeFill', stroke: 'currentColor', strokeWidth: 2 },
    { kind: 'rect', x: 0, y: 0, width: 4, height: 4, radius: 1, fill: '#fff', transform: [1, 0, 0, 1, 2, 2] },
    { kind: 'ellipse', cx: 20, cy: 20, rx: 3, ry: 3, fill: '#123456', opacity: 0.5, strokeDash: [2, 2] },
    { kind: 'text', x: 20, y: 22, text: '★', size: 6, anchor: 'middle' },
    { kind: 'image', x: 0, y: 0, width: 4, height: 4, href: PNG },
  ],
  ports: [
    { key: 'top', position: { x: 20, y: 0 }, direction: 'input' },
    { key: 'bottom', position: { x: 20, y: 40 } },
  ],
};

describe('diagram symbols', () => {
  it('checks paths, PNG images and definitions', () => {
    expect(validateDiagramSymbolPath('M0 0 L10 10 H5 V2 C1 2 3 4 5 6 Q1 1 2 2 Z')).toBe(true);
    expect(validateDiagramSymbolPath('')).toBe(false);
    expect(validateDiagramSymbolPath('L0 0')).toBe(false);
    expect(validateDiagramSymbolPath('M0 0 l10 10')).toBe(false);
    expect(validateDiagramSymbolPath('M0 0 L10')).toBe(false);
    expect(validateDiagramSymbolPath('M0 0 A1 1 0 0 1 2 2')).toBe(false);
    expect(validateDiagramSymbolPath('M0 0 L1e9 0')).toBe(false);
    expect(validateDiagramSymbolPath(`M0 0${' L1 1'.repeat(DIAGRAM_SYMBOL_LIMITS.pathCommands)}`)).toBe(false);
    expect(validateDiagramPng(PNG)).toMatchObject({ ok: true, value: { width: 1, height: 1 } });
    expect(validateDiagramPng('data:image/svg+xml;base64,AAAA').ok).toBe(false);
    expect(validateDiagramPng('data:image/png;base64,***').ok).toBe(false);
    expect(validateDiagramPng('data:image/png;base64,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==').ok).toBe(false);
    expect(validateDiagramPng('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAAAAAABCAYAAAAfFcSJ').ok).toBe(false);
    expect(validateDiagramSymbol(STAR).ok).toBe(true);
    const codes = (value: unknown) => {
      const result = validateDiagramSymbol(value);
      return result.ok ? [] : result.diagnostics.map((item) => item.path);
    };
    expect(codes(null)).toEqual(['']);
    expect(codes({ id: '-bad', name: ' ', width: 0, height: 5000, boundary: 'star', graphics: 'x', ports: 'x' })).toEqual(['/id', '/name', '/width', '/height', '/boundary', '/graphics', '/ports']);
    expect(
      codes({
        ...STAR,
        graphics: [
          null,
          { kind: 'path', d: 'oops', fill: 'red', stroke: 'url(#x)', strokeWidth: -1, opacity: 2, strokeDash: [1, 2, 3, 4, 5, 6, 7, 8, 9], transform: [1, 2] },
          { kind: 'rect', x: Infinity, y: 0, width: 1, height: 1 },
          { kind: 'ellipse', cx: 0, cy: 0, rx: 'a', ry: 1 },
          { kind: 'text', x: 0, y: 0, text: 'x'.repeat(300) },
          { kind: 'image', x: 0, y: 0, width: 1, height: 1, href: 'nope' },
          { kind: 'video' },
        ],
        ports: [{ key: 'top', position: { x: 0, y: 0 } }, { key: 'top', position: { x: 'a' } }, null, { key: 'x', position: { x: 0, y: 0 }, direction: 'sideways' }],
      }),
    ).toEqual([
      '/graphics/0',
      '/graphics/1/fill',
      '/graphics/1/stroke',
      '/graphics/1/strokeWidth',
      '/graphics/1/opacity',
      '/graphics/1/strokeDash',
      '/graphics/1/transform',
      '/graphics/1/d',
      '/graphics/2/x',
      '/graphics/3/rx',
      '/graphics/4/text',
      '/graphics/5/href',
      '/graphics/6/kind',
      '/ports/1/key',
      '/ports/1/position',
      '/ports/2/key',
      '/ports/2/position',
      '/ports/3/direction',
    ]);
  });

  it('imports flat SVG and refuses anything else', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 30"><rect x="1" y="1" width="38" height="28" rx="4" fill="nodeFill" stroke="currentcolor" stroke-width="2"/><circle cx="20" cy="15" r="5" fill="currentcolor"/><ellipse cx="5" cy="5" rx="2" ry="1" opacity="0.5"/><path d="M0 0 L40 30" stroke="#000"/><text x="20" y="28" font-size="6">Hi</text></svg>';
    const result = importDiagramSymbolSvg(svg, { id: 'test.svg', name: 'Imported' });
    expect(result.ok && result.value).toMatchObject({ width: 40, height: 30, graphics: [{ kind: 'rect', radius: 4, stroke: 'currentColor' }, { kind: 'ellipse', rx: 5, ry: 5, fill: 'currentColor' }, { kind: 'ellipse' }, { kind: 'path' }, { kind: 'text', text: 'Hi', size: 6 }] });
    const fail = (text: string) => {
      const value = importDiagramSymbolSvg(text, { id: 'x', name: 'x' });
      return value.ok ? 'ok' : value.diagnostics[0].message;
    };
    expect(fail('x'.repeat(DIAGRAM_SYMBOL_LIMITS.svgLength + 1))).toBe('The SVG text is too long.');
    expect(fail('<svg viewBox="0 0 1 1"><g><rect/></g></svg>')).toContain('Only flat SVG');
    expect(fail('<svg viewBox="0 0 1 1"><script>x</script></svg>')).toContain('Only flat SVG');
    expect(fail('<div></div>')).toBe('The text is not one svg element.');
    expect(fail('<svg viewBox="1 1 2 2"></svg>')).toContain('viewBox');
    expect(fail('<svg></svg>')).toContain('viewBox');
    expect(fail('<svg viewBox="0 0 2 2"><polygon points="0 0"/></svg>')).toBe('The svg holds elements that are not accepted.');
  });

  it('registers with leases, resolves registered and embedded symbols and makes nodes', () => {
    const registry = new DiagramSymbolRegistry();
    let changes = 0;
    const stop = registry.subscribe(() => (changes += 1));
    const release = registry.register(STAR);
    expect(() => registry.register(STAR)).toThrow(/exists/);
    expect(() => registry.register({ ...STAR, id: '' })).toThrow(/Invalid/);
    const replace = registry.register({ ...STAR, name: 'Star 2' }, true);
    release();
    expect(registry.get('test.star')?.name).toBe('Star 2');
    expect(registry.snapshot()).toHaveLength(1);
    replace();
    expect(registry.get('test.star')).toBeUndefined();
    expect(changes).toBe(3);
    stop();
    for (let index = 0; index < DIAGRAM_SYMBOL_LIMITS.registrations; index += 1) {
      registry.register({ ...STAR, id: `test.s${index}` });
    }
    expect(() => registry.register({ ...STAR, id: 'test.overflow' })).toThrow(/512/);
    registry.dispose();
    expect(registry.snapshot()).toEqual([]);
    const node = createDiagramSymbolNode(STAR, { id: 'star', pageId: 'page', layerId: 'layer', data: { title: 'A star' }, parentId: 'group', labels: [] });
    expect(node).toMatchObject({ type: 'symbol', parentId: 'group', bounds: { width: 40, height: 40 }, ports: [{ id: 'star-top', mode: 'dynamic', position: { x: 0.5, y: 0 }, direction: 'input' }, { id: 'star-bottom' }], extensions: { txSymbol: { id: 'test.star', boundary: 'diamond' } } });
    expect(diagramSymbolReference(node)).toEqual({ id: 'test.star', boundary: 'diamond' });
    expect(diagramSymbolReference({ type: 'rectangle' })).toBeNull();
    expect(diagramSymbolReference({ type: 'symbol', extensions: { txSymbol: { id: 'x', boundary: 'star' } } })).toEqual({ id: 'x' });
    const fresh = new DiagramSymbolRegistry();
    expect(resolveDiagramSymbol(node, fresh)).toBeNull();
    fresh.register(STAR);
    expect(resolveDiagramSymbol(node, fresh)?.id).toBe('test.star');
    const embedded = createDiagramSymbolNode({ ...STAR, boundary: undefined }, { id: 'e', pageId: 'page', layerId: 'layer', embed: true, bounds: { x: 0, y: 0, width: 10, height: 10 } });
    expect(resolveDiagramSymbol(embedded, null)?.name).toBe('Star');
    expect(resolveDiagramSymbol({ type: 'symbol', extensions: { txSymbol: { id: 'test.star' }, txEmbeddedSymbol: { id: 'test.star' } } }, null)).toBeNull();
    expect(resolveDiagramSymbol({ type: 'rectangle' }, fresh)).toBeNull();
  });

  it('gives symbol nodes the outline of their boundary', () => {
    const created = createDiagramModel({ nodes: [createDiagramSymbolNode(STAR, { id: 'star', pageId: 'page', layerId: 'layer' }), { id: 'plain', type: 'symbol', bounds: { x: 0, y: 0, width: 1, height: 1 }, extensions: { txSymbol: 'x' } }] });
    if (!created.ok) {
      throw new Error(created.diagnostics.map((item) => item.message).join());
    }
    const scene = createDiagramScene(created.value, 'page');
    expect(scene.nodes.get('star')?.shape).toBe('diamond');
    expect(scene.nodes.get('plain')?.shape).toBe('rectangle');
  });
});
