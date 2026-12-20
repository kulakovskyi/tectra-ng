import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxDiagram } from './diagram.component';
import { TxDiagramViewport } from './diagram-viewport.component';
import type { TxDiagramVirtualization } from './diagram.types';

const GRID: DiagramModelInput = {
  nodes: Array.from({ length: 400 }, (_, index) => ({ id: `n${index}`, type: 'rectangle', bounds: { x: (index % 20) * 150, y: Math.floor(index / 20) * 100, width: 100, height: 60 } })),
  connectors: Array.from({ length: 399 }, (_, index) => ({ id: `c${index}`, type: 'straight' as const, source: { kind: 'node' as const, nodeId: `n${index}` }, target: { kind: 'node' as const, nodeId: `n${index + 1}` } })),
};

@Component({
  imports: [TxDiagram, TxDiagramViewport],
  template: `
    <tx-diagram [value]="model">
      <tx-diagram-viewport style="width: 800px; height: 400px" [virtualization]="virtualization()" [measureNodes]="measure()" />
    </tx-diagram>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly diagram = viewChild.required(TxDiagram);
  readonly viewport = viewChild.required(TxDiagramViewport);
  model: DiagramModelInput = GRID;
  readonly virtualization = signal<boolean | TxDiagramVirtualization>(true);
  readonly measure = signal<boolean | readonly string[]>(false);
}

function render(model: DiagramModelInput = GRID) {
  const fixture = TestBed.createComponent(Host);
  fixture.componentInstance.model = model;
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const count = (selector: string) => element.querySelectorAll(selector).length;
  return { fixture, host: fixture.componentInstance, element, count };
}

describe('canvas virtualization', () => {
  it('mounts the first views before the canvas has a size', () => {
    const { count } = render();
    expect(count('tx-diagram-node')).toBe(160);
    expect(count('tx-diagram-connector')).toBe(300);
    expect(count('.tx-diagram-aggregate')).toBe(1);
  });

  it('mounts what is near the visible area within the budgets, pins the selection and draws the rest lightly', () => {
    const { fixture, host, count } = render();
    const session = host.diagram().session();
    session?.resize(800, 400);
    fixture.detectChanges();
    const mounted = host.viewport().mountedCount();
    expect(mounted.nodes).toBeGreaterThan(0);
    expect(mounted.nodes).toBeLessThanOrEqual(160);
    expect(mounted.connectors).toBeLessThanOrEqual(300);
    expect(count('tx-diagram-node[data-node-id="n399"]')).toBe(0);
    session?.select(['n399']);
    fixture.detectChanges();
    expect(count('tx-diagram-node[data-node-id="n399"]')).toBe(1);
    session?.panBy(-30, 0);
    fixture.detectChanges();
    expect(count('tx-diagram-node[data-node-id="n0"]')).toBe(1);
    host.virtualization.set({ nodes: 5, connectors: 5 });
    fixture.detectChanges();
    expect(host.viewport().mountedCount()).toEqual({ nodes: 6, connectors: 5 });
    session?.zoomAt(0.2, { x: 0, y: 0 });
    fixture.detectChanges();
    expect(host.viewport().mountedCount()).toEqual({ nodes: 1, connectors: 0 });
    expect(count('.tx-diagram-aggregate-nodes')).toBe(1);
    session?.hover('n5');
    session?.focus('n6');
    fixture.detectChanges();
    expect(host.viewport().mountedCount().nodes).toBe(3);
    host.virtualization.set(false);
    fixture.detectChanges();
    expect(count('tx-diagram-node')).toBe(400);
    expect(count('.tx-diagram-aggregate')).toBe(0);
  });

  it('pins the ends of a connection preview and the text being edited', () => {
    const { fixture, host } = render();
    const diagram = host.diagram();
    diagram.session()?.resize(800, 400);
    diagram.session()?.zoomAt(0.2, { x: 0, y: 0 });
    fixture.detectChanges();
    diagram.connections()?.begin({ kind: 'reconnect', id: 'c398', end: 'target' });
    diagram.connections()?.update({ kind: 'node', nodeId: 'n10' });
    fixture.detectChanges();
    const ids = host.viewport().nodes().map((item) => item.entry.id);
    expect(ids).toContain('n10');
    expect(host.viewport().connectors().map((item) => item.entry.id)).toContain('c398');
  });

  it('keeps small diagrams whole at every zoom', () => {
    const { count, host, fixture } = render({ nodes: GRID.nodes.slice(0, 3), connectors: [] });
    host.diagram().session()?.resize(800, 400);
    host.diagram().session()?.zoomAt(0.1, { x: 0, y: 0 });
    fixture.detectChanges();
    expect(count('tx-diagram-node')).toBe(3);
    expect(count('.tx-diagram-aggregate')).toBe(0);
  });

  it('measures node content and measures it again on demand', async () => {
    const { fixture, host } = render({ nodes: [{ id: 'auto', type: 'card', bounds: { x: 0, y: 0, width: 10, height: 10 } }, { id: 'fixed', type: 'rectangle', bounds: { x: 100, y: 0, width: 10, height: 10 } }] });
    host.measure.set(['card']);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.diagram().scene()?.nodes.get('auto')?.sizeSource).toBe('measurement');
    expect(host.diagram().scene()?.nodes.get('fixed')?.sizeSource).toBe('model');
    host.diagram().invalidateMeasurements();
    fixture.detectChanges();
    await fixture.whenStable();
    host.measure.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.diagram().scene()?.nodes.get('fixed')?.sizeSource).toBe('measurement');
    host.model = { nodes: [] };
    fixture.destroy();
  });
});
