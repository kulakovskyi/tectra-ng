import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type {
  DiagramModelInput,
  DiagramNodeInput,
  DiagramPageReference,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

const card = (
  id: string,
  text: string,
  pageId: string,
  layerId: string,
  x: number,
  y: number,
  extra: Partial<DiagramNodeInput> = {},
): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  pageId,
  layerId,
  bounds: { x, y, width: 150, height: 60 },
  labels: [{ id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
  ...extra,
});

@Component({
  selector: 'diagram-pages-and-layers-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton, TxSelectButton, TxToggleSwitch, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-select-button
          ariaLabel="Page"
          size="small"
          [options]="pages()"
          optionLabel="name"
          optionValue="id"
          [allowEmpty]="false"
          [ngModel]="page()"
          (ngModelChange)="page.set($event)"
        />
        <button
          txButton
          size="small"
          severity="secondary"
          icon="plus"
          label="Add page"
          (click)="addPage()"
        ></button>
      </div>
      <div class="flex">
        @for (layer of layers(); track layer.id) {
          <tx-toggle-switch
            [label]="layer.name + ' visible'"
            [ngModel]="layer.visible !== false"
            (ngModelChange)="setLayer(layer.id, { visible: $event })"
          />
          <tx-toggle-switch
            [label]="layer.name + ' locked'"
            [ngModel]="!!layer.locked"
            (ngModelChange)="setLayer(layer.id, { locked: $event })"
          />
        }
      </div>
      <tx-diagram #diagram [value]="book" [pageId]="page()" (navigatePage)="navigate($event)">
        <tx-diagram-viewport label="Pages and layers" autoFit class="canvas" />
      </tx-diagram>
    </div>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .layout {
      display: grid;
      gap: var(--tx-space-3);
    }
    .canvas {
      height: 22rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramPagesAndLayersExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private added = 0;
  readonly page = signal('overview');

  readonly book: DiagramModelInput = {
    pages: [
      { id: 'overview', name: 'Overview' },
      { id: 'details', name: 'Details' },
    ],
    layers: [
      { id: 'flow', name: 'Flow', pageId: 'overview' },
      { id: 'notes', name: 'Notes', pageId: 'overview' },
      { id: 'details-flow', name: 'Flow', pageId: 'details' },
    ],
    nodes: [
      card('order', 'Order', 'overview', 'flow', 0, 0),
      card('billing', 'Billing (open details)', 'overview', 'flow', 240, 0, {
        link: { pageId: 'details', nodeId: 'invoice' },
      }),
      card('note', 'Remember refunds', 'overview', 'notes', 120, 120, {
        type: 'note',
        bounds: { x: 120, y: 120, width: 170, height: 80 },
      }),
      card('invoice', 'Invoice', 'details', 'details-flow', 0, 0),
      card('pay', 'Payment', 'details', 'details-flow', 240, 0),
      card('back', 'Back to overview', 'details', 'details-flow', 120, 140, {
        link: { pageId: 'overview', nodeId: 'billing' },
      }),
    ],
    connectors: [
      {
        id: 'order-billing',
        type: 'straight',
        pageId: 'overview',
        layerId: 'flow',
        source: { kind: 'node', nodeId: 'order' },
        target: { kind: 'node', nodeId: 'billing' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'invoice-pay',
        type: 'straight',
        pageId: 'details',
        layerId: 'details-flow',
        source: { kind: 'node', nodeId: 'invoice' },
        target: { kind: 'node', nodeId: 'pay' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
    ],
  };

  readonly pages = computed(() => this.diagram().model()?.pages ?? []);
  readonly layers = computed(
    () =>
      this.diagram()
        .model()
        ?.layers.filter((layer) => layer.pageId === this.page()) ?? [],
  );

  navigate(target: DiagramPageReference): void {
    this.page.set(target.pageId);
  }

  setLayer(id: string, changes: { visible?: boolean; locked?: boolean }): void {
    this.diagram()
      .structure()
      ?.execute({ kind: 'layer-update', id, ...changes });
  }

  addPage(): void {
    this.added += 1;
    const id = `page-${this.added}`;
    const result = this.diagram()
      .structure()
      ?.execute({
        kind: 'page-add',
        page: { id, name: `Page ${this.added + 2}` },
        layer: { id: `${id}-layer`, name: 'Layer' },
      });
    if (result?.status === 'committed') {
      this.page.set(id);
    }
  }
}
