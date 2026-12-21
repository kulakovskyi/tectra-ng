import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import { type DiagramEditingOptions, type DiagramModelInput, DiagramSceneCache, DiagramSymbolRegistry, createDiagramStore, validateDiagramSymbol } from '@tectra-ng/diagram/model';
import { createDiagramLibraries } from './libraries';
import {
  DIAGRAM_PALETTE_LIMITS,
  type DiagramPalette,
  type DiagramPaletteItem,
  captureDiagramPaletteItem,
  createDiagramLibraryPalette,
  diagramPaletteItemText,
  diagramPaletteSymbol,
  parseDiagramPalette,
  planDiagramPaletteInsert,
  queryDiagramPalette,
  registerDiagramPaletteSymbols,
  serializeDiagramPalette,
} from './palette';
import { TxDiagramPalette } from './palette.component';

const MODEL: DiagramModelInput = {
  layers: [
    { id: 'base', name: 'Base' },
    { id: 'frozen', name: 'Frozen', locked: true },
  ],
  nodes: [
    { id: 'a', type: 'rectangle', layerId: 'base', bounds: { x: 0, y: 0, width: 100, height: 50 } },
    { id: 'b', type: 'rectangle', layerId: 'base', bounds: { x: 200, y: 0, width: 100, height: 50 } },
    { id: 'process', type: 'rectangle', layerId: 'base', bounds: { x: 0, y: 200, width: 100, height: 50 } },
  ],
  connectors: [{ id: 'ab', type: 'straight', layerId: 'base', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'b' } }],
};

describe('palette model', () => {
  it('ships six libraries of valid symbols', () => {
    const libraries = createDiagramLibraries();
    expect(libraries.map((library) => [library.name, library.symbols.length])).toEqual([
      ['Basic shapes', 8],
      ['Flowchart', 12],
      ['Network and infrastructure', 8],
      ['Logic and electrical', 10],
      ['P&ID process', 8],
      ['Workflow', 6],
    ]);
    for (const symbol of libraries.flatMap((library) => library.symbols)) {
      const checked = validateDiagramSymbol(symbol);
      expect(checked.ok ? 'ok' : `${symbol.id}: ${checked.diagnostics.map((item) => `${item.path} ${item.message}`).join('; ')}`).toBe('ok');
    }
  });

  it('builds, queries, registers and round-trips palettes', () => {
    const palette = createDiagramLibraryPalette(createDiagramLibraries());
    expect(palette.items).toHaveLength(52);
    const all = queryDiagramPalette(palette);
    expect(all).toMatchObject({ total: 52, matching: 52, offset: 0 });
    expect(all.items).toHaveLength(52);
    expect(all.categories).toHaveLength(6);
    expect(queryDiagramPalette(palette, 'DÉCISION').items.map((item) => item.name)).toEqual(['Decision']);
    expect(queryDiagramPalette(palette, 'valve').items.map((item) => item.name)).toEqual(['Manual valve', 'Control valve']);
    expect(queryDiagramPalette(palette, '', 'Workflow').matching).toBe(6);
    expect(queryDiagramPalette(palette, 'zzz').items).toEqual([]);
    const big: DiagramPalette = { ...palette, items: Array.from({ length: 130 }, (_, index) => ({ ...palette.items[0], id: `item-${index}` })) };
    expect(queryDiagramPalette(big, '', undefined, 200)).toMatchObject({ offset: 128, items: { length: 2 } });
    expect(queryDiagramPalette(big, '', undefined, 64).items).toHaveLength(DIAGRAM_PALETTE_LIMITS.pageSize);
    const registry = new DiagramSymbolRegistry();
    const release = registerDiagramPaletteSymbols(registry, palette);
    expect(registry.snapshot()).toHaveLength(52);
    release();
    expect(registry.snapshot()).toHaveLength(0);
    const text = serializeDiagramPalette(palette);
    const parsed = parseDiagramPalette(text);
    expect(parsed.ok && parsed.value.items).toHaveLength(52);
  });

  it('refuses bad palette text', () => {
    const code = (text: string) => {
      const result = parseDiagramPalette(text);
      return result.ok ? 'ok' : result.diagnostics.map((item) => item.path || item.code).join(' ');
    };
    expect(code('x'.repeat(DIAGRAM_PALETTE_LIMITS.textLength + 1))).toBe('resource-limit');
    expect(code('{')).toBe('invalid-json');
    expect(code('null')).toBe('/format');
    expect(code('{"format":"tectra.diagram.palette","version":3}')).toBe('/version');
    expect(code('{"format":"tectra.diagram.palette","version":1,"items":{}}')).toBe('invalid-schema');
    expect(code(JSON.stringify({ format: 'tectra.diagram.palette', version: 1, items: Array.from({ length: 513 }, () => ({})) }))).toBe('resource-limit');
    expect(
      code(
        JSON.stringify({
          format: 'tectra.diagram.palette',
          version: 1,
          definitions: [{ id: '' }],
          items: [
            { id: 'a', name: 'A', category: 'c', kind: 'symbol', symbolId: 'x' },
            { id: 'a', name: 'B', kind: 'symbol' },
            null,
            { id: 'f', name: 'F', category: 'c', kind: 'fragment', fragment: { nope: true } },
            { id: 'g', name: 'G', category: 'c', kind: 'other' },
          ],
        }),
      ),
    ).toBe('/definitions/0/id /definitions/0/name /definitions/0/width /definitions/0/height /definitions/0/graphics /items/1/id /items/1 /items/1/symbolId /items/2/id /items/2 /items/2/kind /items/3/fragment/format /items/4/kind');
  });

  it('plans symbol and fragment inserts', () => {
    const created = createDiagramStore(MODEL);
    if (!created.ok) {
      throw new Error('fixture');
    }
    const store = created.value;
    const cache = new DiagramSceneCache(store, 'page');
    const palette = createDiagramLibraryPalette(createDiagramLibraries());
    const process = palette.items.find((item) => item.id === 'tectra.flowchart.process') as Extract<DiagramPaletteItem, { kind: 'symbol' }>;
    const plan = planDiagramPaletteInsert(store.getSnapshot(), cache.scene, palette, process, null, { pageId: 'page', at: { x: 500, y: 500 } });
    expect(plan.ok && plan.value.createdIds).toEqual(['process-2']);
    if (plan.ok) {
      store.transact({ id: 'insert', origin: { kind: 'user' }, commands: plan.value.commands });
    }
    expect(store.getRecord('nodes', 'process-2')).toMatchObject({ type: 'symbol', bounds: { x: 440, y: 464, width: 120, height: 72 }, extensions: { txSymbol: { id: 'tectra.flowchart.process' }, txEmbeddedSymbol: { id: 'tectra.flowchart.process' } } });
    const registry = new DiagramSymbolRegistry();
    registerDiagramPaletteSymbols(registry, palette);
    const registered = planDiagramPaletteInsert(store.getSnapshot(), cache.scene, palette, { ...process, width: 60, height: 36 }, registry, { pageId: 'page', at: { x: 0, y: 0 } });
    expect(registered.ok && (registered.value.commands[0] as { record: { extensions: object; bounds: object } }).record).toMatchObject({ bounds: { width: 60, height: 36 }, extensions: { txSymbol: { id: 'tectra.flowchart.process' } } });
    expect(registered.ok && 'txEmbeddedSymbol' in (registered.value.commands[0] as { record: { extensions: object } }).record.extensions).toBe(false);
    expect(planDiagramPaletteInsert(store.getSnapshot(), cache.scene, palette, process, null, { pageId: 'page', at: { x: 0, y: 0 }, layerId: 'frozen' }).ok).toBe(false);
    expect(planDiagramPaletteInsert(store.getSnapshot(), cache.scene, palette, { ...process, symbolId: 'missing' }, null, { pageId: 'page', at: { x: 0, y: 0 } }).ok).toBe(false);
    const fragment = captureDiagramPaletteItem(store.getSnapshot(), cache.scene, ['a', 'b'], { id: 'pair', name: 'Pair', category: 'Saved' });
    expect(fragment).toMatchObject({ kind: 'fragment', fragment: { nodes: [{ id: 'a' }, { id: 'b' }] } });
    expect(captureDiagramPaletteItem(store.getSnapshot(), cache.scene, [], { id: 'none', name: 'None', category: 'Saved' })).toBeNull();
    const pasted = planDiagramPaletteInsert(store.getSnapshot(), cache.scene, palette, fragment as NonNullable<typeof fragment>, null, { pageId: 'page', at: { x: 1000, y: 0 } });
    expect(pasted.ok && pasted.value.createdIds).toEqual(['a-copy', 'b-copy', 'ab-copy']);
    expect(diagramPaletteItemText(fragment as NonNullable<typeof fragment>)).toContain('tectra.diagram.fragment');
    expect(diagramPaletteItemText(process)).toBeNull();
    expect(diagramPaletteSymbol(palette, fragment as NonNullable<typeof fragment>, null)).toBeNull();
  });
});

@Component({
  imports: [TxDiagram, TxDiagramViewport, TxDiagramPalette],
  template: `
    <tx-diagram #diagram [value]="model" [symbols]="registry" [editingOptions]="editing()">
      <tx-diagram-viewport style="width: 600px; height: 300px" />
    </tx-diagram>
    <tx-diagram-palette [for]="diagram" [palette]="palette()" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly diagram = viewChild.required(TxDiagram);
  readonly view = viewChild.required(TxDiagramPalette);
  readonly model = MODEL;
  readonly registry = new DiagramSymbolRegistry();
  readonly palette = signal(createDiagramLibraryPalette(createDiagramLibraries()));
  readonly editing = signal<DiagramEditingOptions>({});
}

describe('tx-diagram-palette', () => {
  function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    host.diagram().session()?.resize(600, 300);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const all = (selector: string) => [...element.querySelectorAll<HTMLElement>(selector)];
    return { fixture, host, element, all };
  }

  it('lists, filters and inserts items', () => {
    const { fixture, host, all, element } = render();
    expect(all('.tx-diagram-palette-heading')).toHaveLength(6);
    expect(all('.tx-diagram-palette-item')).toHaveLength(52);
    expect(element.querySelector('.tx-diagram-palette-count')?.textContent?.trim()).toBe('52 of 52');
    expect(element.querySelector('tx-diagram-palette')?.getAttribute('aria-label')).toBe('Symbol palette');
    host.view().search('decision');
    fixture.detectChanges();
    expect(all('.tx-diagram-palette-item').map((item) => item.getAttribute('aria-label'))).toEqual(['Insert Decision']);
    all('.tx-diagram-palette-item')[0].click();
    fixture.detectChanges();
    expect(host.diagram().activeStore()?.getRecord('nodes', 'decision')?.type).toBe('symbol');
    expect(host.diagram().interaction()?.selectedIds).toEqual(['decision']);
    expect(all('[data-node-id="decision"] tx-diagram-symbol')).toHaveLength(1);
    host.view().search('');
    host.view().filter('Workflow');
    fixture.detectChanges();
    expect(all('.tx-diagram-palette-item')).toHaveLength(6);
    host.view().filter(null as unknown as string);
    host.view().search('zzz');
    fixture.detectChanges();
    expect(element.querySelector('.tx-diagram-palette-empty')?.textContent?.trim()).toBe('No symbols match');
  });

  it('pages long palettes', () => {
    const { fixture, host, element } = render();
    const base = host.palette();
    host.palette.set({ ...base, items: Array.from({ length: 70 }, (_, index) => ({ ...base.items[0], id: `item-${index}`, name: `Item ${index}` })) });
    fixture.detectChanges();
    const next = element.querySelector<HTMLButtonElement>('[aria-label="More symbols"]');
    expect(next?.disabled).toBe(false);
    next?.click();
    fixture.detectChanges();
    expect(host.view().offset()).toBe(64);
    expect(element.querySelectorAll('.tx-diagram-palette-item')).toHaveLength(6);
    element.querySelector<HTMLButtonElement>('[aria-label="Previous symbols"]')?.click();
    fixture.detectChanges();
    expect(host.view().offset()).toBe(0);
  });

  it('drags items onto the canvas', () => {
    const { fixture, host, all, element } = render();
    const canvas = element.querySelector('tx-diagram-viewport') as HTMLElement;
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, right: 600, bottom: 300, width: 600, height: 300, x: 0, y: 0, toJSON: () => ({}) });
    const original = document.elementFromPoint;
    document.elementFromPoint = () => canvas;
    const pointer = (type: string, x: number, y: number, button = 0) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      return event;
    };
    const item = all('.tx-diagram-palette-item')[0];
    item.dispatchEvent(pointer('pointerdown', 10, 10, 2));
    item.dispatchEvent(pointer('pointerdown', 10, 10));
    item.dispatchEvent(pointer('pointermove', 11, 11));
    item.dispatchEvent(pointer('pointermove', 100, 120));
    fixture.detectChanges();
    expect(element.querySelector('.tx-diagram-palette-ghost')?.textContent?.trim()).toBe('Rectangle');
    item.dispatchEvent(pointer('pointerup', 100, 120));
    item.click();
    fixture.detectChanges();
    const placed = host.diagram().activeStore()?.getRecord('nodes', 'rectangle');
    expect(placed?.bounds).toMatchObject({ x: 50, y: 85 });
    expect(host.diagram().activeStore()?.getRecord('nodes', 'rectangle-2')).toBeUndefined();
    item.dispatchEvent(pointer('pointerdown', 10, 10));
    item.dispatchEvent(pointer('pointerup', 10, 10));
    document.elementFromPoint = () => document.body;
    item.dispatchEvent(pointer('pointerdown', 10, 10));
    item.dispatchEvent(pointer('pointermove', 100, 120));
    item.dispatchEvent(pointer('pointerup', 100, 120));
    item.dispatchEvent(pointer('pointerdown', 10, 10));
    item.dispatchEvent(pointer('pointermove', 100, 120));
    item.dispatchEvent(new MouseEvent('pointercancel', { bubbles: true }));
    item.dispatchEvent(pointer('pointermove', 120, 120));
    expect(element.querySelector('.tx-diagram-palette-ghost')).toBeNull();
    document.elementFromPoint = original;
  });

  it('disables items it cannot place and says why', () => {
    const { fixture, host, all } = render();
    host.editing.set({ readOnly: true });
    fixture.detectChanges();
    expect(all('.tx-diagram-palette-item')[0].getAttribute('title')).toBe('The diagram is read-only.');
    expect(host.view().insert(host.palette().items[0])).toBe(false);
    host.editing.set({});
    const base = host.palette();
    host.palette.set({ ...base, definitions: [], items: [{ ...base.items[0], kind: 'symbol', symbolId: 'missing' } as (typeof base.items)[number]] });
    fixture.detectChanges();
    expect(all('.tx-diagram-palette-item')[0].getAttribute('aria-disabled')).toBe('true');
    expect(all('.tx-diagram-palette-item')[0].getAttribute('title')).toBe('The symbol is not available.');
    host.palette.set(base);
    host.diagram().structure()?.execute({ kind: 'layer-update', id: 'base', locked: true });
    fixture.detectChanges();
    expect(all('.tx-diagram-palette-item')[0].getAttribute('title')).toBe('There is no unlocked layer to place it on.');
  });
});
