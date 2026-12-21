import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { DiagramEditingOptions, DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxDiagram } from './diagram.component';
import { TxDiagramViewport } from './diagram-viewport.component';

const MODEL: DiagramModelInput = {
  nodes: [
    { id: 'a', type: 'rectangle', rotation: 30, bounds: { x: 0, y: 0, width: 100, height: 50 }, labels: [{ id: 'a-label', text: 'Alpha', position: { x: 0, y: 0 }, layout: 'centered-inside' }] },
    { id: 'b', type: 'rectangle', bounds: { x: 300, y: 0, width: 100, height: 50 } },
  ],
  connectors: [{ id: 'ab', type: 'straight', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'b' }, labels: [{ id: 'ab-label', text: 'go', position: { x: 0, y: 0 }, path: { fraction: 0.5 } }] }],
};

@Component({
  imports: [TxDiagram, TxDiagramViewport],
  template: `
    <tx-diagram [value]="model" [editingOptions]="editing()" [(aidOptions)]="aids">
      <tx-diagram-viewport style="width: 800px; height: 400px" />
    </tx-diagram>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly diagram = viewChild.required(TxDiagram);
  readonly viewport = viewChild.required(TxDiagramViewport);
  readonly model = MODEL;
  readonly editing = signal<DiagramEditingOptions>({});
  aids = { snap: false };
}

function render() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  return { fixture, host: fixture.componentInstance, element, all: (selector: string) => [...element.querySelectorAll<HTMLElement>(selector)] };
}

const key = (name: string, extra: Partial<KeyboardEvent> = {}) => new KeyboardEvent('keydown', { key: name, bubbles: true, ...extra });

describe('diagram editing UI', () => {
  it('places a node of the drawing tool with Enter', () => {
    const { fixture, host, element } = render();
    const session = host.diagram().session();
    session?.resize(400, 300);
    session?.setDrawingTool({ type: 'rectangle' });
    const before = host.diagram().model()?.nodes.length ?? 0;
    element.querySelector('tx-diagram-viewport')?.dispatchEvent(key('Enter'));
    fixture.detectChanges();
    expect(host.diagram().model()?.nodes.length).toBe(before + 1);
    expect(session?.state.selectedIds).toHaveLength(1);
  });

  it('shows handles for one node, a frame with rotation for several, nothing when read-only', () => {
    const { fixture, host, all } = render();
    host.diagram().session()?.select(['a']);
    fixture.detectChanges();
    expect(all('.tx-diagram-handle').map((handle) => handle.dataset['handle'])).toEqual(['nw', 'ne', 'se', 'sw', 'rotate']);
    host.diagram().session()?.setDrawingTool({ type: 'note' });
    fixture.detectChanges();
    expect(all('.tx-diagram-handle')).toHaveLength(0);
    host.diagram().session()?.setDrawingTool(null);
    fixture.detectChanges();
    expect(all('.tx-diagram-handle')[0].getAttribute('aria-label')).toBe('Resize from the top left corner');
    expect(all('.tx-diagram-frame-outline')).toHaveLength(0);
    host.diagram().session()?.select(['a', 'b']);
    fixture.detectChanges();
    expect(all('.tx-diagram-handle').map((handle) => handle.dataset['handle'])).toEqual(['rotate']);
    expect(all('.tx-diagram-frame-outline')).toHaveLength(1);
    host.editing.set({ constraints: new Map([['b', { rotate: false }]]) });
    fixture.detectChanges();
    expect(all('.tx-diagram-handle')).toHaveLength(0);
    host.diagram().session()?.select(['ab']);
    fixture.detectChanges();
    expect(all('.tx-diagram-frame-outline')).toHaveLength(0);
    expect(all('.tx-diagram-connector-handle').map((handle) => handle.dataset['handle'])).toEqual(['source', 'target']);
    expect(all('.tx-diagram-connector-handle')[0].getAttribute('aria-label')).toBe('Move the source end');
    host.editing.set({ readOnly: true });
    host.diagram().session()?.select(['a']);
    fixture.detectChanges();
    expect(all('.tx-diagram-frame')).toHaveLength(0);
  });

  it('resizes with the keyboard on a handle', () => {
    const { fixture, host, all } = render();
    host.diagram().session()?.select(['b']);
    fixture.detectChanges();
    all('.tx-diagram-handle')[2].dispatchEvent(key('Enter'));
    fixture.detectChanges();
    expect(host.diagram().activeStore()?.getRecord('nodes', 'b')?.bounds.width).toBeCloseTo(110);
  });

  it('edits node and connector text in place', () => {
    const { fixture, host, all, element } = render();
    const viewport = host.viewport();
    viewport.input.doubleClick(new MouseEvent('dblclick', { clientX: 50, clientY: 25 }));
    fixture.detectChanges();
    let field = element.querySelector<HTMLTextAreaElement>('.tx-diagram-text-editor');
    expect(field?.value).toBe('Alpha');
    expect(field?.getAttribute('aria-label')).toBe('Edit text');
    expect(all('.tx-diagram-frame')).toHaveLength(0);
    (field as HTMLTextAreaElement).value = 'Renamed';
    field?.dispatchEvent(key('Enter', { shiftKey: true }));
    field?.dispatchEvent(key('Enter', { isComposing: true }));
    field?.dispatchEvent(key('Enter'));
    fixture.detectChanges();
    expect(host.diagram().activeStore()?.getRecord('nodes', 'a')?.labels[0].text).toBe('Renamed');
    host.diagram().session()?.focus('ab');
    viewport.input.keydown(key('F2'));
    fixture.detectChanges();
    field = element.querySelector<HTMLTextAreaElement>('.tx-diagram-text-editor');
    expect(field?.value).toBe('go');
    (field as HTMLTextAreaElement).value = 'stop';
    field?.dispatchEvent(key('Escape'));
    fixture.detectChanges();
    expect(host.diagram().activeStore()?.getRecord('connectors', 'ab')?.labels[0].text).toBe('go');
    host.diagram().session()?.focus('b');
    viewport.input.keydown(key('Enter'));
    fixture.detectChanges();
    field = element.querySelector<HTMLTextAreaElement>('.tx-diagram-text-editor');
    expect(field?.value).toBe('');
    (field as HTMLTextAreaElement).value = 'Beta';
    field?.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(host.diagram().activeStore()?.getRecord('nodes', 'b')?.labels[0].text).toBe('Beta');
    viewport.closeEditor(true, 'unused');
    viewport.input.keydown(key('F2'));
    host.diagram().session()?.focus(null);
  });

  it('shows guides and the drawing outline', () => {
    const { fixture, host, all } = render();
    const viewport = host.viewport();
    viewport.guides.set([
      { axis: 'x', position: 10, from: 0, to: 100, kind: 'geometry' },
      { axis: 'y', position: 20, from: 0, to: 100, kind: 'port' },
    ]);
    viewport.draft.set({ x: 0, y: 0, width: 50, height: 40 });
    fixture.detectChanges();
    expect(all('.tx-diagram-guide')).toHaveLength(2);
    expect(all('.tx-diagram-guide')[1].getAttribute('data-kind')).toBe('port');
    expect(all('.tx-diagram-draft')[0].getAttribute('width')).toBe('50');
    viewport.guides.set([]);
    viewport.draft.set(null);
    fixture.detectChanges();
    expect(all('.tx-diagram-aids')).toHaveLength(0);
  });

  it('opens nothing for unknown records', () => {
    const { fixture, host, element } = render();
    host.viewport()['openEditor']('missing');
    fixture.detectChanges();
    expect(element.querySelector('.tx-diagram-text-editor')).toBeNull();
  });

  it('draws rulers that follow the camera', () => {
    const { fixture, host, all } = render();
    host.diagram().session()?.resize(800, 400);
    expect(all('.tx-diagram-ruler')).toHaveLength(0);
    host.diagram().aidOptions.set({ rulers: true });
    fixture.detectChanges();
    expect(all('.tx-diagram-ruler')).toHaveLength(2);
    const labels = () => all('.tx-diagram-ruler[data-axis="x"] text').map((text) => text.textContent?.trim());
    expect(labels().slice(0, 3)).toEqual(['0', '100', '200']);
    host.diagram().session()?.zoomAt(0.1, { x: 0, y: 0 });
    fixture.detectChanges();
    expect(labels().slice(0, 2)).toEqual(['0', '1000']);
    host.diagram().session()?.panBy(50, 0);
    fixture.detectChanges();
    expect(all('.tx-diagram-ruler[data-axis="x"] text')[0].getAttribute('x')).toBe('53.5');
  });

  it('inserts a node at the centre of the visible area', () => {
    const { host } = render();
    const diagram = host.diagram();
    diagram.session()?.resize(800, 400);
    const centre = diagram.session()?.screenToWorld({ x: 400, y: 200 });
    const result = diagram.insert({ type: 'note' });
    const id = result?.createdIds[0] ?? '';
    expect(diagram.activeStore()?.getRecord('nodes', id)?.bounds).toEqual({ x: (centre?.x ?? 0) - 90, y: (centre?.y ?? 0) - 90, width: 180, height: 180 });
    expect(diagram.interaction()?.selectedIds).toEqual([id]);
    expect(diagram.insert({ type: 'rectangle' }, { x: 0, y: 0 })?.status).toBe('committed');
    host.editing.set({ readOnly: true });
    TestBed.tick();
    expect(diagram.insert({ type: 'rectangle' })?.createdIds).toEqual([]);
  });
});
