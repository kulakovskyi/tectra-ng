import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgModel } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { TxDiagram, TxDiagramNodeTemplate, TxDiagramViewport } from '@tectra-ng/diagram';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';
import { captureDiagramViewport } from './capture';
import type { DiagramExportAdapter } from './export.types';
import { TxDiagramOutput, type TxDiagramOutputFile } from './output.component';

const MODEL: DiagramModelInput = {
  nodes: [
    { id: 'a', type: 'rectangle', bounds: { x: 0, y: 0, width: 100, height: 40 }, labels: [{ id: 'a-label', text: 'Alpha', position: { x: 0, y: 0 }, layout: 'centered-inside' }] },
    { id: 'b', type: 'card', bounds: { x: 200, y: 0, width: 100, height: 40 } },
  ],
  connectors: [{ id: 'ab', type: 'straight', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'b' } }],
};

@Component({
  imports: [TxDiagram, TxDiagramViewport, TxDiagramNodeTemplate, TxDiagramOutput],
  template: `
    <tx-diagram [value]="model()">
      <ng-template txDiagramNode="card" let-node>
        <div class="card"><img [src]="image()" alt="" /><b>Card</b></div>
      </ng-template>
      <tx-diagram-viewport style="width: 600px; height: 300px; font-family: Brand" />
      <tx-diagram-output [adapters]="adapters()" [source]="source()" [baseOptions]="base()" [filename]="filename()" (exported)="files.push($event)" />
    </tx-diagram>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly diagram = viewChild.required(TxDiagram);
  readonly viewport = viewChild.required(TxDiagramViewport);
  readonly output = viewChild.required(TxDiagramOutput);
  readonly model = signal<DiagramModelInput>(MODEL);
  readonly image = signal('data:image/png;base64,AA');
  readonly source = signal<'rendered' | 'detached'>('rendered');
  readonly adapters = signal<Readonly<Record<string, DiagramExportAdapter>> | undefined>(undefined);
  readonly base = signal({});
  readonly filename = signal('my/plan');
  readonly files: TxDiagramOutputFile[] = [];
}

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) } as DOMRect;
}

function render() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.localName === 'tx-diagram-viewport') {
      return rect(0, 0, 600, 300);
    }
    const id = this.getAttribute('data-node-id');
    return id === 'a' ? rect(10, 10, 100, 40) : id === 'b' ? rect(210, 10, 100, 40) : rect(0, 0, 0, 0);
  });
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  return { fixture, host: fixture.componentInstance };
}

function fetched(body: string | null): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => (body === null ? { ok: false } : { ok: true, blob: async () => new Blob([body], { type: 'font/woff2' }) })),
  );
}

describe('canvas capture', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.head.querySelectorAll('style[data-test]').forEach((style) => style.remove());
  });

  it('captures the rendered nodes and connectors into a foreignObject', async () => {
    const { host } = render();
    const result = await captureDiagramViewport(host.viewport(), { colorScheme: 'dark', background: '#000000', scale: 2 });
    if (!result.ok) {
      throw new Error(result.diagnostics[0].message);
    }
    expect(result.value.svg).toContain('<foreignObject');
    expect(result.value.svg).toContain('data-node-id="a"');
    expect(result.value.svg).toContain('data-node-id="b"');
    expect(result.value.width).toBe(Math.ceil(result.value.bounds.width * 2));
    expect(result.value.name).toBe('Page 1');
    expect(document.querySelectorAll('iframe')).toHaveLength(0);
    expect(host.viewport().exporting()).toBe(false);
  });

  it('keeps only the chosen records and embeds fonts and images', async () => {
    const { host, fixture } = render();
    const style = document.createElement('style');
    style.setAttribute('data-test', '');
    style.textContent = "@font-face { font-family: Brand; src: url('/brand.woff2'); font-weight: 400; } @font-face { font-family: Other; src: url('/other.woff2'); } @font-face { font-family: Brand; src: local(Brand); }";
    document.head.appendChild(style);
    fetched('font');
    host.image.set('https://example.com/a.png');
    fixture.detectChanges();
    const result = await captureDiagramViewport(host.viewport(), { ids: ['b'], ports: true });
    if (!result.ok) {
      throw new Error(result.diagnostics[0].message);
    }
    expect(result.value.svg).not.toContain('data-node-id="a"');
    expect(result.value.svg).toContain('@font-face{font-family:"Brand";src:url("data:font/woff2;base64,');
    expect(result.value.svg).toContain('src="data:font/woff2;base64,');
    fetched(null);
    const missing = await captureDiagramViewport(host.viewport());
    expect(missing.diagnostics[0].code).toBe('resource-missing');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (href: string) => (href.endsWith('.png') ? { ok: true, blob: async () => new Blob(['x'], { type: '' }) } : { ok: false })),
    );
    const fallback = await captureDiagramViewport(host.viewport());
    expect(fallback.ok && fallback.diagnostics.map((entry) => entry.code)).toEqual(['font-fallback']);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      }),
    );
    expect((await captureDiagramViewport(host.viewport())).diagnostics[0].code).toBe('resource-missing');
  });

  it('reports an empty canvas, a cancelled capture and a viewport outside a window', async () => {
    const { host } = render();
    const frame = window.requestAnimationFrame;
    (window as { requestAnimationFrame?: unknown }).requestAnimationFrame = undefined;
    expect((await captureDiagramViewport(host.viewport())).ok).toBe(true);
    window.requestAnimationFrame = frame;
    expect((await captureDiagramViewport(host.viewport(), { ids: ['nothing'] })).diagnostics[0].code).toBe('empty');
    const controller = new AbortController();
    controller.abort();
    expect((await captureDiagramViewport(host.viewport(), { signal: controller.signal })).diagnostics[0].code).toBe('cancelled');
    const element = document.implementation.createHTMLDocument('x').createElement('div');
    const fake = { element, exporting: signal(false) } as unknown as TxDiagramViewport;
    expect((await captureDiagramViewport(fake)).diagnostics[0].code).toBe('render-source-required');
    const broken = { element: host.viewport().element, exporting: signal(false), viewport: () => { throw new Error('broken'); } } as unknown as TxDiagramViewport;
    expect((await captureDiagramViewport(broken)).diagnostics[0]).toMatchObject({ code: 'capture-failed', message: 'broken' });
    const odd = { element: host.viewport().element, exporting: signal(false), viewport: () => { throw 'odd'; } } as unknown as TxDiagramViewport;
    expect((await captureDiagramViewport(odd)).diagnostics[0].message).toBe('The canvas could not be captured.');
  });
});

describe('export panel', () => {
  let urls: string[];

  beforeEach(() => {
    urls = [];
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: (blob: Blob) => (urls.push(blob.type), `blob:${urls.length}`) });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: () => undefined });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete (URL as { createObjectURL?: unknown }).createObjectURL;
    delete (URL as { revokeObjectURL?: unknown }).revokeObjectURL;
    delete (HTMLImageElement.prototype as { decode?: unknown }).decode;
  });

  it('downloads SVG of the page and offers every option', async () => {
    const { host } = render();
    const output = host.output();
    expect(output.formatOptions().map((option) => option.label)).toEqual(['SVG', 'PNG', 'JPEG', 'Print']);
    expect(output.scopeOptions()).toHaveLength(3);
    expect(output.schemeOptions()).toHaveLength(3);
    expect(output.paperOptions()).toHaveLength(4);
    expect(await output.run()).toBe(true);
    expect(host.files[0].filename).toBe('myplan.svg');
    expect(urls).toEqual(['image/svg+xml']);
    expect(output.status()).toBe('Saved myplan.svg.');
    expect(output.busy()).toBe(false);
  });

  it('renders PNG and JPEG through a canvas', async () => {
    const { host } = render();
    const output = host.output();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({ fillRect: vi.fn(), drawImage: vi.fn(), getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, 0, 9, 9, 9, 9]) }), fillStyle: '' }) as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback: BlobCallback, type?: string) => callback(new Blob(['x'], { type })));
    Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: () => Promise.resolve() });
    output.format.set('png');
    expect(await output.run()).toBe(true);
    output.format.set('jpeg');
    expect(await output.run()).toBe(true);
    expect(host.files.map((file) => file.filename)).toEqual(['myplan.png', 'myplan.jpg']);
    Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: () => Promise.reject(new Error('no')) });
    expect(await output.run()).toBe(false);
    expect(output.status()).toBe('The browser could not draw the SVG.');
  });

  it('exports the selection, every page detached, and explains what is missing', async () => {
    const { host, fixture } = render();
    const output = host.output();
    output.scope.set('selection');
    expect(await output.run()).toBe(false);
    expect(output.status()).toBe('Select something to export first.');
    host.diagram().session()?.select(['a']);
    const selected = await output.run();
    expect(output.status()).toBe('Saved myplan.svg.');
    expect(selected).toBe(true);
    output.scope.set('all');
    expect(await output.run()).toBe(false);
    expect(output.diagnostics()[0].code).toBe('missing-adapter');
    host.adapters.set({ card: ({ width, height }) => [{ kind: 'rect', bounds: { x: 0, y: 0, width, height } }] });
    fixture.detectChanges();
    output.colorScheme.set('dark');
    const dark = await output.run();
    expect(output.diagnostics()).toEqual([]);
    expect(dark).toBe(true);
    host.source.set('detached');
    fixture.detectChanges();
    output.scope.set('selection');
    expect(await output.run()).toBe(true);
    output.scope.set('page');
    expect(await output.run()).toBe(true);
    expect(output.appTheme()).toEqual(expect.any(Object));
  });

  it('shows the settings of the chosen format and reads the canvas colours', () => {
    const { host, fixture, } = render();
    const output = host.output();
    const element = fixture.nativeElement as HTMLElement;
    output.format.set('print');
    fixture.detectChanges();
    expect(element.querySelectorAll('tx-diagram-output tx-select')).toHaveLength(4);
    const models = () => fixture.debugElement.queryAll(By.directive(NgModel)).map((debug) => debug.injector.get(NgModel));
    const [format, scope, scheme, paper] = models();
    paper.viewToModelUpdate('letter');
    scope.viewToModelUpdate('all');
    scheme.viewToModelUpdate('dark');
    expect([output.paper(), output.scope(), output.colorScheme()]).toEqual(['letter', 'all', 'dark']);
    scheme.viewToModelUpdate('follow');
    expect(output.colorScheme()).toBeUndefined();
    format.viewToModelUpdate('png');
    fixture.detectChanges();
    models()[3].viewToModelUpdate(3);
    expect(output.scale()).toBe(3);
    expect(element.querySelectorAll('tx-diagram-output tx-select')).toHaveLength(4);
    const real = window.getComputedStyle.bind(window);
    const values = ['rgba(10, 20, 30, 0.5)', 'rgb(255, 255, 255)', '#abcdef', 'tomato', 'rgb(1 2 3 / 50%)', 'rgb(0, 0, 0)'];
    let index = 0;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((target: Element, pseudo?: string | null) => {
      if (target.localName === 'span' && !pseudo) {
        return { color: values[index++ % values.length] } as CSSStyleDeclaration;
      }
      if (target.localName === 'tx-diagram-viewport') {
        return { fontFamily: '"Brand", sans-serif' } as CSSStyleDeclaration;
      }
      return real(target, pseudo);
    });
    document.documentElement.setAttribute('data-tx-theme', 'light');
    expect(output.appTheme('dark')).toEqual({ nodeFill: '#0a141e80', nodeStroke: '#ffffff', connector: '#abcdef', surface: '#01020380', muted: '#000000', fontFamily: 'Brand' });
    expect(document.documentElement.getAttribute('data-tx-theme')).toBe('light');
    document.documentElement.removeAttribute('data-tx-theme');
    output.appTheme('light');
    expect(document.documentElement.hasAttribute('data-tx-theme')).toBe(false);
    vi.mocked(window.getComputedStyle).mockImplementation(() => ({ color: '', fontFamily: '' }) as CSSStyleDeclaration);
    expect(output.appTheme()).toEqual({});
  });

  it('names files of several pages and uses the base options', async () => {
    const { host, fixture } = render();
    host.model.set({
      pages: [
        { id: 'one', name: 'One' },
        { id: 'two', name: 'Two' },
      ],
      nodes: [
        { id: 'x', type: 'rectangle', pageId: 'one', bounds: { x: 0, y: 0, width: 10, height: 10 } },
        { id: 'y', type: 'rectangle', pageId: 'two', bounds: { x: 0, y: 0, width: 10, height: 10 } },
      ],
    });
    host.filename.set('///');
    host.base.set({ background: '#ffffff', padding: 4 });
    fixture.detectChanges();
    const output = host.output();
    output.scope.set('all');
    expect(await output.run()).toBe(true);
    expect(host.files.map((file) => file.filename)).toEqual(['diagram-1.svg', 'diagram-2.svg']);
    output.format.set('print');
    output.paper.set('a4');
    vi.spyOn(window, 'print').mockImplementation(() => undefined);
    expect(await output.run()).toBe(true);
    output.cancel();
  });

  it('keeps the last message when nothing is running', async () => {
    const { host } = render();
    const output = host.output();
    expect(await output.run()).toBe(true);
    output.cancel();
    expect(output.status()).toBe('Saved myplan.svg.');
  });

  it('prints, cancels and reports a missing diagram', async () => {
    const { host } = render();
    const output = host.output();
    output.format.set('print');
    output.paper.set('letter');
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    expect(await output.run()).toBe(true);
    expect(output.status()).toContain('sheet(s)');
    output.cancel();
    print.mockRestore();
    const pending = output.run();
    output.cancel();
    expect(output.status()).toBe('The export was cancelled.');
    expect(await pending).toBe(false);
    TestBed.resetTestingModule();
    const lone = TestBed.createComponent(TxDiagramOutput);
    lone.detectChanges();
    expect(await lone.componentInstance.run()).toBe(false);
    expect(lone.componentInstance.status()).toBe('There is no diagram to export.');
    expect(lone.componentInstance.appTheme()).toEqual({});
    lone.destroy();
  });
});
