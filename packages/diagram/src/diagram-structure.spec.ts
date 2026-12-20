import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { DiagramModelInput, DiagramPageReference } from '@tectra-ng/diagram/model';
import { TxDiagram } from './diagram.component';
import { TxDiagramViewport } from './diagram-viewport.component';

const MODEL: DiagramModelInput = {
  pages: [
    { id: 'main', name: 'Main' },
    { id: 'details', name: 'Details' },
  ],
  layers: [
    { id: 'main-layer', name: 'Layer', pageId: 'main' },
    { id: 'details-layer', name: 'Layer', pageId: 'details' },
  ],
  nodes: [
    {
      id: 'pool',
      type: 'pool',
      pageId: 'main',
      layerId: 'main-layer',
      bounds: { x: 0, y: 0, width: 512, height: 280 },
      container: { sizing: 'fixed', clip: true },
      labels: [{ id: 'pool-label', text: 'Orders', position: { x: 0, y: 0 } }],
      pool: { orientation: 'horizontal', lanes: [{ id: 'intake', name: 'Intake', size: 160, minSize: 100 }, { id: 'work', name: 'Work', size: 120 }], phases: [{ id: 'plan', name: 'Plan', size: 400 }] },
    },
    { id: 'intake', type: 'lane', pageId: 'main', layerId: 'main-layer', parentId: 'pool', laneOf: 'pool', bounds: { x: 32, y: 28, width: 480, height: 160 }, container: { sizing: 'fixed', clip: true } },
    { id: 'work', type: 'lane', pageId: 'main', layerId: 'main-layer', parentId: 'pool', laneOf: 'pool', bounds: { x: 32, y: 188, width: 480, height: 120 }, container: { sizing: 'fixed', clip: true } },
    { id: 'jump', type: 'rectangle', pageId: 'main', layerId: 'main-layer', bounds: { x: 700, y: 0, width: 100, height: 60 }, link: { pageId: 'details', nodeId: 'target' } },
    { id: 'home', type: 'rectangle', pageId: 'main', layerId: 'main-layer', bounds: { x: 700, y: 200, width: 100, height: 60 }, link: { pageId: 'main' } },
    { id: 'target', type: 'rectangle', pageId: 'details', layerId: 'details-layer', bounds: { x: 2000, y: 2000, width: 100, height: 60 } },
  ],
};

@Component({
  imports: [TxDiagram, TxDiagramViewport],
  template: `
    <tx-diagram [value]="model" [pageId]="page()" (navigatePage)="go($event)">
      <tx-diagram-viewport style="width: 800px; height: 400px" />
    </tx-diagram>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly diagram = viewChild.required(TxDiagram);
  readonly model = MODEL;
  readonly page = signal('main');
  readonly visits: DiagramPageReference[] = [];

  go(target: DiagramPageReference): void {
    this.visits.push(target);
    this.page.set(target.pageId);
  }
}

function render() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const host = fixture.componentInstance;
  host.diagram().session()?.resize(800, 400);
  fixture.detectChanges();
  const all = (selector: string) => [...element.querySelectorAll<HTMLElement>(selector)];
  return { fixture, host, element, all };
}

const pointer = (type: string, clientY: number, extra: Partial<PointerEventInit> = {}) => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientY, clientX: 0, ...extra });
  Object.defineProperty(event, 'pointerId', { value: 1 });
  return event;
};

describe('diagram structure UI', () => {
  it('draws pool, phase and lane headers', () => {
    const { all } = render();
    const titles = all('.tx-diagram-band-title').map((title) => title.textContent?.trim());
    expect(titles).toEqual(['Orders', 'Plan', 'Intake', 'Work']);
    expect(all('[data-node-id="pool"] .tx-diagram-band-header')[0].classList).toContain('tx-diagram-band-header--vertical');
    expect(all('[data-node-id="pool"] .tx-diagram-label')).toHaveLength(0);
    expect(all('[data-node-id="intake"]')[0].getAttribute('data-band')).toBe('lane');
  });

  it('resizes and reorders lanes with dividers and grips', () => {
    const { fixture, host, all } = render();
    const pool = () => host.diagram().activeStore()?.getRecord('nodes', 'pool')?.pool;
    host.diagram().session()?.select(['intake']);
    fixture.detectChanges();
    const dividers = all('.tx-diagram-lane-divider');
    expect(dividers.map((divider) => divider.getAttribute('aria-label'))).toEqual(['Resize lane Intake', 'Resize lane Work']);
    expect(dividers[0].getAttribute('aria-valuenow')).toBe('160');
    dividers[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(pool()?.lanes[0].size).toBe(165);
    fixture.detectChanges();
    all('.tx-diagram-lane-divider')[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true, bubbles: true }));
    expect(pool()?.lanes[0].size).toBe(145);
    fixture.detectChanges();
    all('.tx-diagram-lane-divider')[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    const divider = all('.tx-diagram-lane-divider')[0];
    divider.dispatchEvent(pointer('pointerdown', 100, { button: 2 }));
    divider.dispatchEvent(pointer('pointerdown', 100));
    divider.dispatchEvent(pointer('pointermove', 130));
    divider.dispatchEvent(pointer('pointerup', 130));
    expect(pool()?.lanes[0].size).toBe(175);
    fixture.detectChanges();
    const second = all('.tx-diagram-lane-divider')[0];
    second.dispatchEvent(pointer('pointerdown', 100));
    second.dispatchEvent(pointer('pointerup', 100.5));
    expect(pool()?.lanes[0].size).toBe(175);
    fixture.detectChanges();
    const grips = all('.tx-diagram-lane-grip');
    expect(grips[1].getAttribute('aria-label')).toBe('Move lane Work');
    grips[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(pool()?.lanes.map((lane) => lane.id)).toEqual(['work', 'intake']);
    fixture.detectChanges();
    all('.tx-diagram-lane-grip')[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    all('.tx-diagram-lane-grip')[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
    expect(pool()?.lanes.map((lane) => lane.id)).toEqual(['work', 'intake']);
    const grip = all('.tx-diagram-lane-grip')[0];
    grip.dispatchEvent(pointer('pointerdown', 0, { button: 2 }));
    grip.dispatchEvent(pointer('pointerdown', 0));
    grip.dispatchEvent(pointer('pointermove', 200));
    grip.dispatchEvent(pointer('pointerup', 200));
    expect(pool()?.lanes.map((lane) => lane.id)).toEqual(['intake', 'work']);
    fixture.detectChanges();
    const back = all('.tx-diagram-lane-grip')[1];
    back.dispatchEvent(pointer('pointerdown', 300));
    back.dispatchEvent(pointer('pointerup', 0));
    expect(pool()?.lanes.map((lane) => lane.id)).toEqual(['work', 'intake']);
    fixture.detectChanges();
    const still = all('.tx-diagram-lane-grip')[0];
    still.dispatchEvent(pointer('pointerdown', 0));
    still.dispatchEvent(pointer('pointermove', 5));
    still.dispatchEvent(pointer('pointerup', 5));
    expect(pool()?.lanes.map((lane) => lane.id)).toEqual(['work', 'intake']);
    host.diagram().session()?.select(['jump']);
    fixture.detectChanges();
    expect(all('.tx-diagram-lane-divider')).toHaveLength(0);
  });

  it('follows page links and reveals the target after the page shows', async () => {
    const { fixture, host, all } = render();
    expect(all('.tx-diagram-link-button')).toHaveLength(0);
    host.diagram().session()?.select(['jump']);
    fixture.detectChanges();
    const button = all('.tx-diagram-link-button')[0];
    expect(button.getAttribute('aria-label')).toBe('Open the linked page');
    button.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.visits).toEqual([{ pageId: 'details', nodeId: 'target' }]);
    expect(host.diagram().activePageId()).toBe('details');
    host.diagram().session()?.resize(800, 400);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.diagram().interaction()?.focusedId).toBe('target');
    expect(host.diagram().followLink('target')).toBe(false);
    host.page.set('main');
    fixture.detectChanges();
    host.diagram().session()?.resize(800, 400);
    host.diagram().followLink('home');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.visits.at(-1)).toEqual({ pageId: 'main' });
  });

  it('works with vertical pools and collapsed lanes', () => {
    const { fixture, host, all } = render();
    const store = host.diagram().activeStore();
    host.diagram().swimlanes()?.execute({ kind: 'update', poolId: 'pool', changes: { orientation: 'vertical', headerPosition: 'left' } });
    host.diagram().swimlanes()?.execute({ kind: 'lane-update', poolId: 'pool', laneId: 'work', changes: { collapsed: true } });
    host.diagram().session()?.select(['pool']);
    fixture.detectChanges();
    expect(all('[data-node-id="work"]')[0].getAttribute('data-collapsed')).toBe('true');
    expect(all('.tx-diagram-lane-divider')).toHaveLength(1);
    expect(all('.tx-diagram-lane-divider')[0].getAttribute('aria-orientation')).toBe('vertical');
    const divider = all('.tx-diagram-lane-divider')[0];
    divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(store?.getRecord('nodes', 'pool')?.pool?.lanes[0].size).toBe(165);
    fixture.detectChanges();
    const next = all('.tx-diagram-lane-divider')[0];
    const down = new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 0 });
    Object.defineProperty(down, 'pointerId', { value: 3 });
    next.dispatchEvent(down);
    const other = new MouseEvent('pointermove', { bubbles: true, clientX: 50 });
    Object.defineProperty(other, 'pointerId', { value: 9 });
    next.dispatchEvent(other);
    const strayUp = new MouseEvent('pointerup', { bubbles: true, clientX: 50 });
    Object.defineProperty(strayUp, 'pointerId', { value: 9 });
    next.dispatchEvent(strayUp);
    const up = new MouseEvent('pointerup', { bubbles: true, clientX: 20 });
    Object.defineProperty(up, 'pointerId', { value: 3 });
    next.dispatchEvent(up);
    expect(store?.getRecord('nodes', 'pool')?.pool?.lanes[0].size).toBe(185);
    fixture.detectChanges();
    all('.tx-diagram-lane-grip')[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(store?.getRecord('nodes', 'pool')?.pool?.lanes.map((lane) => lane.id)).toEqual(['work', 'intake']);
    const grip = all('.tx-diagram-lane-grip')[0];
    const gripDown = new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 0 });
    Object.defineProperty(gripDown, 'pointerId', { value: 4 });
    grip.dispatchEvent(gripDown);
    host.diagram().activeStore()?.transact({ id: 'drop-pool', origin: { kind: 'api' }, commands: [{ kind: 'remove', collection: 'nodes', id: 'work' }, { kind: 'remove', collection: 'nodes', id: 'intake' }, { kind: 'remove', collection: 'nodes', id: 'pool' }] });
    const gripUp = new MouseEvent('pointerup', { bubbles: true, clientX: 300 });
    Object.defineProperty(gripUp, 'pointerId', { value: 4 });
    grip.dispatchEvent(gripUp);
    grip.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(host.diagram().activeStore()?.getRecord('nodes', 'pool')).toBeUndefined();
  });
});
