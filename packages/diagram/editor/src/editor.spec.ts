import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type { DiagramEditingOptions, DiagramModelInput } from '@tectra-ng/diagram/model';
import {
  TxDiagramContextMenu,
  TxDiagramSelectionActions,
  TxDiagramTooltip,
  TxDiagramUserHandle,
} from './canvas-parts';
import { TxDiagramEditor } from './editor-shell.component';
import { TxDiagramInspector } from './inspector.component';
import {
  TxDiagramExplorer,
  TxDiagramLayers,
  TxDiagramOverview,
  TxDiagramPages,
} from './organize-parts';
import { TxDiagramPersistence, TxDiagramSwimlaneProperties } from './panels';
import {
  TxDiagramCommandGroup,
  TxDiagramConnectionPath,
  TxDiagramTools,
  TxDiagramViewControls,
  TxDiagramZoomControls,
  diagramEditorCount,
} from './toolbar-parts';

const MODEL: DiagramModelInput = {
  pages: [
    { id: 'main', name: 'Main' },
    { id: 'other', name: 'Other' },
  ],
  layers: [
    { id: 'base', name: 'Base', pageId: 'main' },
    { id: 'notes', name: 'Notes', pageId: 'main' },
    { id: 'other-layer', name: 'Layer', pageId: 'other' },
  ],
  nodes: [
    {
      id: 'a',
      type: 'rectangle',
      pageId: 'main',
      layerId: 'base',
      bounds: { x: 0, y: 0, width: 100, height: 50 },
      labels: [{ id: 'a-label', text: 'Alpha', position: { x: 0, y: 0 } }],
      data: { description: 'First step' },
    },
    {
      id: 'b',
      type: 'rectangle',
      pageId: 'main',
      layerId: 'base',
      bounds: { x: 300, y: 0, width: 100, height: 50 },
    },
    {
      id: 'box',
      type: 'container',
      pageId: 'main',
      layerId: 'base',
      bounds: { x: 0, y: 200, width: 200, height: 120 },
      container: {},
      data: { title: 'Box' },
    },
    {
      id: 'inner',
      type: 'rectangle',
      pageId: 'main',
      layerId: 'base',
      parentId: 'box',
      bounds: { x: 10, y: 10, width: 50, height: 30 },
    },
    {
      id: 'pool',
      type: 'pool',
      pageId: 'main',
      layerId: 'notes',
      bounds: { x: 600, y: 0, width: 512, height: 160 },
      container: { sizing: 'fixed', clip: true },
      pool: {
        orientation: 'horizontal',
        lanes: [{ id: 'lane', name: 'Lane', size: 160, minSize: 60 }],
      },
    },
    {
      id: 'lane',
      type: 'lane',
      pageId: 'main',
      layerId: 'notes',
      parentId: 'pool',
      laneOf: 'pool',
      bounds: { x: 32, y: 0, width: 480, height: 160 },
      container: { sizing: 'fixed', clip: true },
    },
  ],
  connectors: [
    {
      id: 'ab',
      type: 'polyline',
      pageId: 'main',
      layerId: 'base',
      source: { kind: 'node', nodeId: 'a' },
      target: { kind: 'node', nodeId: 'b' },
      waypoints: [{ x: 200, y: 25 }],
    },
  ],
};

@Component({
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramEditor,
    TxDiagramTools,
    TxDiagramZoomControls,
    TxDiagramCommandGroup,
    TxDiagramConnectionPath,
    TxDiagramViewControls,
    TxDiagramInspector,
    TxDiagramPages,
    TxDiagramLayers,
    TxDiagramExplorer,
    TxDiagramOverview,
    TxDiagramSelectionActions,
    TxDiagramContextMenu,
    TxDiagramTooltip,
    TxDiagramUserHandle,
    TxDiagramSwimlaneProperties,
    TxDiagramPersistence,
  ],
  template: `
    <tx-diagram #diagram [value]="model" [pageId]="page()" [editingOptions]="editing()">
      <tx-diagram-editor [(fullScreen)]="full" density="compact">
        <div txDiagramEditorToolbar>
          <tx-diagram-tools [drawing]="[{ label: 'Box', spec: { type: 'rectangle' } }]" />
          <tx-diagram-zoom-controls />
          <tx-diagram-command-group [commandIds]="['undo', 'redo', 'custom']" label="History" />
          <tx-diagram-connection-path />
          <tx-diagram-view-controls />
        </div>
        <div txDiagramEditorStart>
          <tx-diagram-pages [(page)]="page" />
          <tx-diagram-layers />
          <tx-diagram-explorer />
          <tx-diagram-overview />
        </div>
        <div txDiagramEditorEnd>
          <tx-diagram-inspector />
          <tx-diagram-swimlane-properties />
          <tx-diagram-persistence [download]="false" (saved)="saved.set($event)" />
        </div>
        <tx-diagram-viewport style="width: 800px; height: 400px">
          <tx-diagram-selection-actions />
          <tx-diagram-context-menu />
          <tx-diagram-tooltip [delay]="0" />
          <tx-diagram-user-handle commandId="duplicate" />
        </tx-diagram-viewport>
        <span txDiagramEditorStatus>Ready</span>
      </tx-diagram-editor>
    </tx-diagram>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly diagram = viewChild.required(TxDiagram);
  readonly inspector = viewChild.required(TxDiagramInspector);
  readonly persistence = viewChild.required(TxDiagramPersistence);
  readonly overview = viewChild.required(TxDiagramOverview);
  readonly explorer = viewChild.required(TxDiagramExplorer);
  readonly model = MODEL;
  readonly page = signal('main');
  readonly editing = signal<DiagramEditingOptions>({});
  readonly saved = signal('');
  full = false;
}

function render() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const host = fixture.componentInstance;
  host.diagram().session()?.resize(800, 400);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const all = (selector: string) => [...element.querySelectorAll<HTMLElement>(selector)];
  const one = (selector: string) => element.querySelector<HTMLElement>(selector) as HTMLElement;
  const settle = () => {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  };
  return { fixture, host, element, all, one, settle };
}

describe('diagram editor parts', () => {
  it('lays out regions, toggles sidebars and full screen', () => {
    const { fixture, host, all, one } = render();
    const editor = one('tx-diagram-editor');
    expect(editor.getAttribute('data-density')).toBe('compact');
    expect(editor.getAttribute('dir')).toBe('ltr');
    expect(one('.tx-diagram-editor-canvas').getAttribute('dir')).toBe('ltr');
    const [start, full, end] = all('.tx-diagram-editor-toolbar > button');
    start.click();
    end.click();
    fixture.detectChanges();
    expect(all('.tx-diagram-editor-sidebar').map((side) => side.hidden)).toEqual([true, true]);
    full.click();
    fixture.detectChanges();
    expect(host.full).toBe(true);
    expect(editor.hasAttribute('data-full-screen')).toBe(true);
    editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(host.full).toBe(false);
    editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(one('.tx-diagram-editor-status').textContent?.trim()).toBe('Ready');
    expect(diagramEditorCount('{count} items', 3)).toBe('3 items');
  });

  it('switches tools, zooms and changes view options', async () => {
    const { host, all, settle, one, fixture } = render();
    await fixture.whenStable();
    const diagram = host.diagram();
    const tools = all('tx-diagram-tools [role="radio"], tx-diagram-tools button');
    tools.find((tool) => tool.textContent?.includes('Connect'))?.click();
    settle();
    expect(diagram.interaction()?.tool).toBe('connect');
    tools.find((tool) => tool.textContent?.includes('Box'))?.click();
    settle();
    expect(diagram.interaction()?.drawing?.type).toBe('rectangle');
    tools.find((tool) => tool.textContent?.includes('Pan'))?.click();
    settle();
    expect(diagram.interaction()?.tool).toBe('pan');
    expect(one('.tx-diagram-zoom-level').textContent?.trim()).toBe('100%');
    all('tx-diagram-zoom-controls button')[1].click();
    settle();
    expect(one('.tx-diagram-zoom-level').textContent?.trim()).toBe('120%');
    expect(
      all('tx-diagram-command-group[aria-label="History"] button').map((button) =>
        button.getAttribute('aria-label'),
      ),
    ).toEqual(['Undo', 'Redo', 'custom']);
    all('tx-diagram-connection-path button')
      .find((button) => button.textContent?.includes('Curve'))
      ?.click();
    settle();
    expect(diagram.connectionType()).toBe('bezier');
    await fixture.whenStable();
    const toggles = all('tx-diagram-view-controls button');
    toggles[0].click();
    toggles[2].click();
    settle();
    expect(diagram.aidOptions()).toMatchObject({ grid: false, rulers: true });
    expect(all('.tx-diagram-grid')).toHaveLength(0);
  });

  it('edits a node, a connector and several items in the inspector', () => {
    const { host, all, settle, one } = render();
    const diagram = host.diagram();
    const store = diagram.activeStore();
    expect(one('.tx-diagram-inspector-hint').textContent?.trim()).toBe(
      'Select a shape or a connector to edit it.',
    );
    diagram.session()?.select(['a']);
    settle();
    const inspector = host.inspector();
    const node = store?.getRecord('nodes', 'a');
    inspector.setText('a', 'a-label', 'Renamed');
    expect(store?.getRecord('nodes', 'a')?.labels[0].text).toBe('Renamed');
    inspector.setTransform(node as NonNullable<typeof node>, 'x', 40);
    inspector.setTransform(
      store?.getRecord('nodes', 'a') as NonNullable<typeof node>,
      'width',
      120,
    );
    inspector.setTransform(
      store?.getRecord('nodes', 'a') as NonNullable<typeof node>,
      'rotation',
      30,
    );
    inspector.setTransform(store?.getRecord('nodes', 'a') as NonNullable<typeof node>, 'y', null);
    expect(store?.getRecord('nodes', 'a')).toMatchObject({
      bounds: { x: 40, width: 120 },
      rotation: 30,
    });
    settle();
    expect(all('tx-diagram-inspector tx-input-number')).toHaveLength(5);
    const input = one('tx-diagram-inspector input[txInput]') as HTMLInputElement;
    input.value = 'Typed';
    input.dispatchEvent(new Event('change'));
    expect(store?.getRecord('nodes', 'a')?.labels[0].text).toBe('Typed');
    host.editing.set({ constraints: new Map([['a', { locked: true }]]) });
    settle();
    expect(one('.tx-diagram-inspector-hint').textContent?.trim()).toBe('This item is locked.');
    inspector.setTransform(store?.getRecord('nodes', 'a') as NonNullable<typeof node>, 'x', 0);
    settle();
    expect(one('.tx-diagram-inspector-status').textContent?.trim()).toBe(
      'A container of the record is locked.'.replace('A container of the record', 'The record'),
    );
    host.editing.set({});
    diagram.session()?.select(['ab']);
    settle();
    expect(one('.tx-diagram-inspector-title').textContent?.trim()).toBe('Connector');
    inspector.convert('ab', 'orthogonal');
    inspector.mark('ab', 'target', 'arrow');
    inspector.mark('ab', 'source', 'none');
    expect(store?.getRecord('connectors', 'ab')).toMatchObject({
      type: 'orthogonal',
      targetDecorator: { kind: 'arrow' },
    });
    const connector = () =>
      store?.getRecord('connectors', 'ab') as NonNullable<
        ReturnType<NonNullable<typeof store>['getRecord']>
      > & { strokeDash?: number[] };
    inspector.dash(connector() as never, 'dotted');
    expect(inspector.dashOf(connector() as never)).toBe('dotted');
    inspector.dash(connector() as never, 'dashed');
    expect(inspector.dashOf(connector() as never)).toBe('dashed');
    inspector.dash(connector() as never, 'solid');
    expect(inspector.dashOf(connector() as never)).toBe('solid');
    inspector.reset('ab');
    expect(store?.getRecord('connectors', 'ab')?.waypoints).toEqual([]);
    inspector.reset('ab');
    inspector.convert('ab', 'orthogonal');
    diagram.session()?.select(['a', 'b']);
    settle();
    expect(one('.tx-diagram-inspector-heading').textContent?.trim()).toBe('2 items selected');
  });

  it('manages pages and layers and explores the page', async () => {
    const { host, all, settle, element, fixture } = render();
    const diagram = host.diagram();
    all('tx-diagram-pages button')
      .find((button) => button.getAttribute('aria-label') === 'Add page')
      ?.click();
    settle();
    expect(host.page()).toBe('page-3');
    expect(diagram.model()?.pages.map((page) => page.name)).toEqual(['Main', 'Other', 'Page 3']);
    all('tx-diagram-pages button')
      .find((button) => button.getAttribute('aria-label') === 'Remove page')
      ?.click();
    settle();
    expect(host.page()).toBe('main');
    all('tx-diagram-pages button')
      .find((button) => button.textContent?.includes('Other'))
      ?.click();
    settle();
    expect(host.page()).toBe('other');
    host.page.set('main');
    settle();
    await fixture.whenStable();
    const layers = () => all('.tx-diagram-layer-row').map((row) => row.dataset['layerId']);
    expect(layers()).toEqual(['notes', 'base']);
    all('.tx-diagram-layer-row')[1]
      .querySelector<HTMLButtonElement>('[aria-label="Move Base up"]')
      ?.click();
    settle();
    expect(layers()).toEqual(['base', 'notes']);
    await fixture.whenStable();
    all('.tx-diagram-layer-row')[0]
      .querySelector<HTMLButtonElement>('[aria-label="Show Base"]')
      ?.click();
    settle();
    await fixture.whenStable();
    expect(diagram.model()?.layers.find((layer) => layer.id === 'base')?.visible).toBe(false);
    all('.tx-diagram-layer-row')[0]
      .querySelector<HTMLButtonElement>('[aria-label="Lock Base"]')
      ?.click();
    settle();
    expect(diagram.model()?.layers.find((layer) => layer.id === 'base')?.locked).toBe(true);
    all('tx-diagram-layers > button')[0].click();
    settle();
    expect(layers()).toHaveLength(3);
    all('.tx-diagram-layer-row')[1]
      .querySelector<HTMLButtonElement>('[aria-label="Remove Base"]')
      ?.click();
    settle();
    expect(layers()).toHaveLength(2);
    const tree = element.querySelector('tx-diagram-explorer');
    expect(tree?.textContent).toContain('Box');
    host.explorer().choose({ key: 'inner', label: 'inner' });
    host.explorer().choose(null);
    settle();
    expect(diagram.interaction()?.selectedIds).toEqual(['inner']);
    expect(host.explorer().chosen()?.key).toBe('inner');
  });

  it('centres the canvas from the overview', () => {
    const { host, settle, one } = render();
    settle();
    const map = one('.tx-diagram-overview-map');
    expect(map.querySelectorAll('.tx-diagram-overview-node').length).toBeGreaterThan(0);
    map.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      width: 200,
      height: 150,
      right: 200,
      bottom: 150,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const before = host.diagram().interaction()?.viewport;
    map.dispatchEvent(new MouseEvent('click', { clientX: 150, clientY: 75, bubbles: true }));
    expect(host.diagram().interaction()?.viewport).not.toEqual(before);
    const panned = host.diagram().interaction()?.viewport;
    map.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(host.diagram().interaction()?.viewport.x).toBeGreaterThan(panned?.x ?? 0);
    map.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    map.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
  });

  it('follows the selection with actions, a handle, a tooltip and a context menu', async () => {
    const { host, all, settle, one } = render();
    const diagram = host.diagram();
    expect(all('.tx-diagram-floating')).toHaveLength(0);
    diagram.session()?.select(['a']);
    settle();
    expect(
      all('.tx-diagram-floating button').map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Duplicate', 'Delete']);
    const handle = one('.tx-diagram-user-handle-button');
    expect(handle.getAttribute('aria-label')).toBe('Duplicate');
    handle.click();
    settle();
    expect(diagram.activeStore()?.getRecord('nodes', 'a-copy')).toBeDefined();
    diagram.session()?.select([]);
    settle();
    expect(all('.tx-diagram-user-handle-button')).toHaveLength(0);
    diagram.session()?.hover('a');
    settle();
    await new Promise((resolve) => setTimeout(resolve, 5));
    settle();
    expect(one('.tx-diagram-tooltip-text').textContent?.trim()).toBe('First step');
    diagram.session()?.hover('b');
    await new Promise((resolve) => setTimeout(resolve, 5));
    settle();
    expect(one('.tx-diagram-tooltip-text').textContent?.trim()).toBe('b');
    diagram.session()?.hover(null);
    settle();
    expect(all('.tx-diagram-tooltip-text')).toHaveLength(0);
    const canvas = one('tx-diagram-viewport');
    const event = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 10,
      clientY: 10,
    });
    canvas.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('edits the selected lane and saves, opens and imports JSON', async () => {
    const { host, settle, all, one } = render();
    const diagram = host.diagram();
    diagram.session()?.select(['lane']);
    settle();
    const name = one('tx-diagram-swimlane-properties input[txInput]') as HTMLInputElement;
    name.value = 'Renamed lane';
    name.dispatchEvent(new Event('input'));
    settle();
    all('tx-diagram-swimlane-properties button')[0].click();
    settle();
    expect(diagram.model()?.nodes.find((node) => node.id === 'pool')?.pool?.lanes[0].name).toBe(
      'Renamed lane',
    );
    const persistence = host.persistence();
    expect(one('tx-diagram-persistence .tx-diagram-inspector-status').textContent?.trim()).toBe(
      'Unsaved changes',
    );
    const text = persistence.save();
    settle();
    expect(host.saved()).toBe(text);
    expect(one('tx-diagram-persistence .tx-diagram-inspector-status').textContent?.trim()).toBe(
      'All changes saved',
    );
    expect(persistence.load('{')).toBe(false);
    settle();
    expect(one('tx-diagram-persistence .tx-diagram-inspector-status').textContent).toContain(
      'The file could not be read',
    );
    all('tx-diagram-persistence button')[2].click();
    settle();
    expect(all('tx-diagram-persistence textarea')).toHaveLength(1);
    const single = JSON.stringify({ ...JSON.parse(text as string), nodes: [], connectors: [] });
    expect(await persistence.open({ text: async () => single } as unknown as Blob)).toBe(true);
    expect(await persistence.open(undefined)).toBe(false);
    expect(diagram.model()?.nodes).toEqual([]);
  });

  it('downloads a saved file when asked', () => {
    const { host } = render();
    const persistence = host.persistence();
    const created: string[] = [];
    vi.stubGlobal('URL', {
      createObjectURL: () => (created.push('url'), 'blob:x'),
      revokeObjectURL: () => created.push('revoked'),
    });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    TestBed.runInInjectionContext(() => undefined);
    (persistence as unknown as { download: () => boolean }).download = () => true;
    persistence.save();
    expect(created).toEqual(['url', 'revoked']);
    expect(click).toHaveBeenCalled();
    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it('renders every part without a diagram', () => {
    @Component({
      imports: [
        TxDiagramTools,
        TxDiagramZoomControls,
        TxDiagramCommandGroup,
        TxDiagramConnectionPath,
        TxDiagramViewControls,
        TxDiagramInspector,
        TxDiagramPages,
        TxDiagramLayers,
        TxDiagramExplorer,
        TxDiagramOverview,
        TxDiagramSelectionActions,
        TxDiagramContextMenu,
        TxDiagramTooltip,
        TxDiagramUserHandle,
        TxDiagramSwimlaneProperties,
        TxDiagramPersistence,
      ],
      template: `
        <tx-diagram-tools /><tx-diagram-zoom-controls /><tx-diagram-command-group /><tx-diagram-connection-path /><tx-diagram-view-controls />
        <tx-diagram-inspector /><tx-diagram-pages /><tx-diagram-layers /><tx-diagram-explorer /><tx-diagram-overview />
        <tx-diagram-selection-actions /><tx-diagram-context-menu /><tx-diagram-tooltip /><tx-diagram-user-handle
          commandId="fit"
          nodeId="x"
        />
        <tx-diagram-swimlane-properties /><tx-diagram-persistence />
      `,
      changeDetection: ChangeDetectionStrategy.OnPush,
    })
    class Alone {
      readonly tools = viewChild.required(TxDiagramTools);
      readonly pages = viewChild.required(TxDiagramPages);
      readonly layers = viewChild.required(TxDiagramLayers);
      readonly explorer = viewChild.required(TxDiagramExplorer);
      readonly overview = viewChild.required(TxDiagramOverview);
      readonly handle = viewChild.required(TxDiagramUserHandle);
      readonly persistence = viewChild.required(TxDiagramPersistence);
      readonly view = viewChild.required(TxDiagramViewControls);
    }
    const fixture = TestBed.createComponent(Alone);
    fixture.detectChanges();
    const alone = fixture.componentInstance;
    alone.tools().choose('pan');
    alone.pages().add();
    alone.pages().remove();
    alone.layers().add();
    alone.layers().raise('x');
    alone.layers().remove('x');
    alone.layers().update('x', {});
    alone.explorer().choose({ key: 'x', label: 'x' });
    alone.overview().centre(new MouseEvent('click'), { x: 0, y: 0, width: 1, height: 1 });
    alone.overview().key(new KeyboardEvent('keydown', { key: 'Enter' }));
    alone.handle().run();
    alone.view().set('grid', false);
    expect(alone.persistence().save()).toBeNull();
    expect(alone.persistence().load('{}')).toBe(false);
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('.tx-diagram-inspector-hint')
        ?.textContent?.trim(),
    ).toBe('Select a shape or a connector to edit it.');
  });

  it('shows connector labels, explicit handles and custom tooltip text', async () => {
    const { host, settle, one, all } = render();
    const diagram = host.diagram();
    const store = diagram.activeStore();
    store?.transact({
      id: 'label',
      origin: { kind: 'api' },
      commands: [
        {
          kind: 'update',
          collection: 'connectors',
          id: 'ab',
          changes: { labels: [{ id: 'ab-label', text: 'go', position: { x: 0, y: 0 } }] },
        },
      ],
    });
    diagram.session()?.select(['ab']);
    host.editing.set({ constraints: new Map([['ab', { locked: true }]]) });
    settle();
    expect(all('tx-diagram-inspector .tx-diagram-inspector-hint')[0].textContent?.trim()).toBe(
      'This item is locked.',
    );
    host.editing.set({});
    diagram.session()?.hover('ab');
    await vi.waitFor(() => {
      settle();
      expect(one('.tx-diagram-tooltip-text')?.textContent?.trim()).toBe('go');
    });
    diagram.session()?.select(['inner']);
    settle();
    expect(all('.tx-diagram-floating button')).toHaveLength(2);
  });
});
