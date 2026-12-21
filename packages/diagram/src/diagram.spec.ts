import { ChangeDetectionStrategy, Component, ErrorHandler, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { type DiagramCommit, type DiagramModelInput, createDiagramStore } from '@tectra-ng/diagram/model';
import { TxDiagramNodeTemplate } from './diagram-node-template.directive';
import { TxDiagram } from './diagram.component';
import { TxDiagramViewport, diagramNodeName } from './diagram-viewport.component';
import type { TxDiagramEdgeLayer } from './diagram.types';

const label = (id: string, text: string) => [{ id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' as const }];

const MODEL: DiagramModelInput = {
  pages: [
    { id: 'main', name: 'Main' },
    { id: 'other', name: 'Other' },
  ],
  layers: [
    { id: 'base', pageId: 'main', name: 'Base' },
    { id: 'top', pageId: 'main', name: 'Top' },
    { id: 'other-layer', pageId: 'other', name: 'Other' },
  ],
  nodes: [
    { id: 'a', type: 'rectangle', pageId: 'main', layerId: 'base', bounds: { x: 0, y: 0, width: 100, height: 50 }, labels: [{ id: 'a-label', text: 'Alpha', position: { x: 10, y: 10 }, align: 'center', verticalAlign: 'top', rotation: 5 }], ports: [{ id: 'a-out', position: { x: 1, y: 0.5 }, mode: 'dynamic' }] },
    { id: 'b', type: 'diamond', pageId: 'main', layerId: 'base', bounds: { x: 300, y: 0, width: 100, height: 80 }, labels: label('b', 'Beta'), data: { title: 'Beta step' } },
    { id: 'c', type: 'ellipse', pageId: 'main', layerId: 'base', rotation: 30, bounds: { x: 0, y: 200, width: 100, height: 50 }, labels: [{ id: 'c-label', text: 'Gamma', position: { x: 0, y: 0 }, layout: 'centered-inside', rotation: 10 }] },
    { id: 'group', type: 'container', pageId: 'main', layerId: 'base', container: { clip: true }, bounds: { x: 500, y: 0, width: 200, height: 200 } },
    { id: 'child', type: 'card', pageId: 'main', layerId: 'base', parentId: 'group', bounds: { x: 20, y: 20, width: 60, height: 40 } },
    { id: 'child-2', type: 'card', pageId: 'main', layerId: 'base', parentId: 'group', bounds: { x: 100, y: 100, width: 60, height: 40 } },
    { id: 'text', type: 'text', pageId: 'main', layerId: 'top', bounds: { x: 0, y: 300, width: 100, height: 30 }, labels: [{ id: 'text-label', text: 'Plain', position: { x: 0, y: 0 } }] },
    { id: 'far', type: 'rectangle', pageId: 'other', layerId: 'other-layer', bounds: { x: 0, y: 0, width: 10, height: 10 } },
  ],
  connectors: [
    {
      id: 'ab',
      type: 'straight',
      pageId: 'main',
      layerId: 'base',
      source: { kind: 'node', nodeId: 'a', portId: 'a-out' },
      target: { kind: 'node', nodeId: 'b' },
      sourceDecorator: { kind: 'circle', size: 8 },
      targetDecorator: { kind: 'arrow', size: 10 },
      strokeDash: [4, 2],
      midpointAdornment: { outline: [{ x: -3, y: -3 }, { x: 3, y: -3 }, { x: 0, y: 3 }], strokes: [[{ x: 0, y: 0 }, { x: 1, y: 1 }]], fill: 'muted' },
      labels: [{ id: 'ab-label', text: 'go', position: { x: 0, y: 0 }, path: { fraction: 0.5, offset: -10 }, font: { size: 11 } }],
    },
    { id: 'inside', type: 'straight', pageId: 'main', layerId: 'base', source: { kind: 'node', nodeId: 'child' }, target: { kind: 'node', nodeId: 'child-2' } },
    { id: 'own', type: 'straight', pageId: 'main', layerId: 'base', parentId: 'group', source: { kind: 'point', point: { x: 0, y: 0 } }, target: { kind: 'point', point: { x: 10, y: 10 } } },
    { id: 'free', type: 'straight', pageId: 'main', layerId: 'top', source: { kind: 'point', point: { x: 0, y: 400 } }, target: { kind: 'node', nodeId: 'text' } },
  ],
};

@Component({
  imports: [TxDiagram, TxDiagramViewport, TxDiagramNodeTemplate],
  template: `
    <tx-diagram [value]="model()" [pageId]="pageId()" [text]="text()" [contentAvailability]="availability()" (commit)="commits.push($event)">
      <ng-template txDiagramNode="card" let-node let-selected="selected"><span class="card" [class.card--on]="selected">{{ node.id }}</span></ng-template>
      <tx-diagram-viewport label="Test canvas" style="width: 800px; height: 400px" [edgeLayer]="edgeLayer()" [grid]="grid()" [autoFit]="true" [dt]="{ node: { fill: 'red' } }" />
    </tx-diagram>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly diagram = viewChild.required(TxDiagram);
  readonly model = signal<DiagramModelInput | undefined>(MODEL);
  readonly pageId = signal<string | undefined>(undefined);
  readonly edgeLayer = signal<TxDiagramEdgeLayer>('below');
  readonly grid = signal(true);
  readonly text = signal({});
  readonly availability = signal<{ nodeTypes?: string[] } | null>(null);
  readonly commits: DiagramCommit[] = [];
}

function render() {
  const errors: unknown[] = [];
  TestBed.configureTestingModule({ providers: [{ provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } }] });
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  return { fixture, element, host: fixture.componentInstance, errors, query: (selector: string) => element.querySelector(selector) as HTMLElement | null };
}

describe('tx-diagram', () => {
  it('renders nodes, shapes, labels, ports and the status', () => {
    const { element, query } = render();
    const viewport = query('tx-diagram-viewport') as HTMLElement;
    expect(viewport.getAttribute('role')).toBe('region');
    expect(viewport.getAttribute('aria-label')).toBe('Test canvas');
    expect(viewport.getAttribute('aria-description')).toContain('Arrow keys');
    expect(viewport.getAttribute('data-styled')).toBe('true');
    expect(viewport.style.getPropertyValue('--tx-diagram-node-fill')).toBe('red');
    expect(element.querySelectorAll('tx-diagram-node')).toHaveLength(7);
    expect(query('[data-node-id="far"]')).toBeNull();
    expect(query('[data-node-id="a"] rect')).not.toBeNull();
    expect(query('[data-node-id="b"] polygon')?.getAttribute('points')).toBe('50,0 100,40 50,80 0,40');
    expect(query('[data-node-id="c"] ellipse')).not.toBeNull();
    expect(query('[data-node-id="c"]')?.style.transform).toContain('matrix(');
    expect(query('[data-node-id="text"] svg')).toBeNull();
    expect(query('[data-node-id="b"]')?.getAttribute('aria-label')).toBe('Beta step');
    expect(query('[data-label-id="a-label"]')?.style.transform).toBe('translate(-50%, 0%) rotate(5deg)');
    expect(query('[data-label-id="c-label"]')?.style.transform).toBe('rotate(10deg)');
    expect(query('[data-label-id="text-label"]')?.style.transform).toBe('translate(0%, -80%)');
    expect(query('[data-node-id="b"] .tx-diagram-node-content')?.style.clipPath).toContain('polygon');
    expect(query('[data-port-id="a-out"]')?.style.left).toBe('100px');
    expect(query('[data-node-id="child"]')?.style.clipPath).toContain('polygon');
    expect(query('.card')?.textContent).toBe('child');
    expect(query('[data-node-id="child"]')?.getAttribute('data-templated')).toBe('true');
    expect(query('.tx-diagram-status')?.textContent).toBe('Nothing selected');
    expect(query('.tx-diagram-grid')).not.toBeNull();
  });

  it('renders connectors with markers, dashes, adornments and labels', () => {
    const { query } = render();
    const connector = query('[data-connector-id="ab"]') as HTMLElement;
    expect(connector.getAttribute('aria-label')).toBe('Connection from Alpha to Beta step');
    expect(connector.querySelector('.tx-diagram-connector-path')?.getAttribute('stroke-dasharray')).toBe('4 2');
    expect(connector.querySelectorAll('.tx-diagram-connector-marker[data-paint="fill"]')).toHaveLength(2);
    expect(connector.querySelector('.tx-diagram-connector-adornment')?.getAttribute('data-fill')).toBe('muted');
    expect((connector.querySelector('[data-label-id="ab-label"]') as HTMLElement).style.fontSize).toBe('11px');
    expect(query('[data-connector-id="free"]')?.getAttribute('aria-label')).toBe('Connection from a free point to Plain');
  });

  it('orders connectors by edge layer', () => {
    const { fixture, host, query } = render();
    const z = (id: string) => Number(query(`[data-connector-id="${id}"]`)?.style.zIndex);
    const node = (id: string) => Number(query(`[data-node-id="${id}"]`)?.style.zIndex);
    expect(z('ab')).toBeLessThan(node('a'));
    expect(z('inside')).toBe(node('group') + 2);
    expect(z('own')).toBe(node('group') + 2);
    host.edgeLayer.set('endpoint');
    fixture.detectChanges();
    expect(z('ab')).toBe(Math.max(node('a'), node('b')) + 2);
    expect(z('own')).toBe(node('group') + 2);
    host.edgeLayer.set('above');
    fixture.detectChanges();
    expect(z('free')).toBe(node('text') + 2);
    host.diagram().session()?.select(['ab']);
    host.diagram().session()?.hover('b');
    host.diagram().session()?.focus('a');
    fixture.detectChanges();
    expect(z('ab')).toBe(node('child-2') + 3);
    expect(query('[data-connector-id="ab"]')?.getAttribute('aria-label')).toBe('Connection from Alpha to Beta step, selected');
    expect(query('[data-node-id="b"]')?.getAttribute('data-hovered')).toBe('true');
    expect(query('[data-node-id="a"]')?.getAttribute('data-focused')).toBe('true');
    expect(query('.tx-diagram-status')?.textContent).toBe('Alpha. 1 item selected');
    host.diagram().session()?.select(['b']);
    fixture.detectChanges();
    expect(query('[data-node-id="b"]')?.getAttribute('aria-label')).toBe('Beta step, selected');
  });

  it('follows the store, emits commits and switches pages', () => {
    const { fixture, host, query } = render();
    const diagram = host.diagram();
    expect(diagram.activePageId()).toBe('main');
    diagram.activeStore()?.transact({ id: 't1', origin: { kind: 'api' }, commands: [{ kind: 'update', collection: 'nodes', id: 'a', changes: { bounds: { x: 40, y: 0, width: 100, height: 50 } } }] });
    fixture.detectChanges();
    expect(host.commits.map((commit) => commit.revision)).toEqual([1]);
    expect(query('[data-node-id="a"]')?.style.transform).toBe('matrix(1, 0, 0, 1, 40, 0)');
    host.pageId.set('other');
    fixture.detectChanges();
    expect(query('[data-node-id="far"]')).not.toBeNull();
    host.pageId.set('nope');
    fixture.detectChanges();
    expect(diagram.scene()).toBeNull();
    expect(query('tx-diagram-node')).toBeNull();
  });

  it('reports an invalid value and keeps the previous store', () => {
    const { fixture, host, errors } = render();
    const before = host.diagram().activeStore();
    host.model.set({ nodes: 'x' } as never);
    fixture.detectChanges();
    expect(errors).toHaveLength(1);
    expect(host.diagram().activeStore()).toBe(before);
    host.model.set(undefined);
    fixture.detectChanges();
    expect(host.diagram().activeStore()).toBeNull();
    expect(host.diagram().model()).toBeNull();
  });

  it('marks unavailable content, takes text overrides and hides the grid', () => {
    const { fixture, host, query } = render();
    host.availability.set({ nodeTypes: [] });
    host.text.set({ diagramUnavailable: 'Missing', diagramLabel: 'Fallback', diagramStatus: 'State {count}' });
    host.grid.set(false);
    fixture.detectChanges();
    expect(query('[data-node-id="child"] .tx-diagram-node-unavailable')?.textContent).toBe('Missing');
    expect(query('.card')).toBeNull();
    expect(query('.tx-diagram-grid')).toBeNull();
    expect(query('.tx-diagram-status')?.textContent).toBe('State 0');
  });

  it('borrows a store and changes camera limits', () => {
    const created = createDiagramStore({ nodes: [{ id: 'x', type: 'rectangle', bounds: { x: 0, y: 0, width: 10, height: 10 } }] });
    if (!created.ok) {
      throw new Error('fixture');
    }
    @Component({
      imports: [TxDiagram, TxDiagramViewport],
      template: `<tx-diagram [store]="store" [navigationOptions]="navigation()"><tx-diagram-viewport /></tx-diagram>`,
      changeDetection: ChangeDetectionStrategy.OnPush,
    })
    class Borrow {
      readonly diagram = viewChild.required(TxDiagram);
      readonly store = created.ok ? created.value : undefined;
      readonly navigation = signal({});
    }
    const fixture = TestBed.createComponent(Borrow);
    fixture.detectChanges();
    const diagram = fixture.componentInstance.diagram();
    expect(diagram.activeStore()).toBe(created.value);
    expect((fixture.nativeElement as HTMLElement).querySelector('tx-diagram-viewport')?.getAttribute('aria-label')).toBe('Diagram');
    fixture.componentInstance.navigation.set({ maxZoom: 0.5 });
    fixture.detectChanges();
    diagram.session()?.zoomAt(3);
    expect(diagram.interaction()?.viewport.zoom).toBe(0.5);
    fixture.destroy();
    expect(created.value.disposed).toBe(false);
  });

  it('names nodes by title, label or id', () => {
    const base = { id: 'n', type: 'x', pageId: 'p', layerId: 'l', bounds: { x: 0, y: 0, width: 1, height: 1 }, rotation: 0, ports: [], labels: [] };
    expect(diagramNodeName({ ...base, data: { title: ' Title ' } })).toBe('Title');
    expect(diagramNodeName({ ...base, labels: [{ id: 'l1', text: ' ', position: { x: 0, y: 0 } }, { id: 'l2', text: 'Label', position: { x: 0, y: 0 } }] })).toBe('Label');
    expect(diagramNodeName(base)).toBe('n');
    expect(TxDiagramNodeTemplate.ngTemplateContextGuard({} as TxDiagramNodeTemplate, {})).toBe(true);
  });
});
