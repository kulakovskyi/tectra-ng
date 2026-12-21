import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  type DiagramModelInput,
  type DiagramNodeInput,
  queryDiagramSemanticPage,
} from '@tectra-ng/diagram/model';
import { TxInput } from '@tectra-ng/ui/input';
import { TxListbox } from '@tectra-ng/ui/listbox';

const node = (
  id: string,
  title: string,
  x: number,
  y: number,
  extra: Partial<DiagramNodeInput> = {},
): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  bounds: { x, y, width: 150, height: 60 },
  data: { title },
  labels: [{ id: `${id}-label`, text: title, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
  ...extra,
});

@Component({
  selector: 'diagram-search-example',
  imports: [TxDiagram, TxDiagramViewport, TxInput, TxListbox, FormsModule],
  template: `
    <div class="layout">
      <div class="side">
        <input
          txInput
          type="search"
          aria-label="Search the page"
          placeholder="Search the page"
          [(ngModel)]="text"
        />
        <p class="status" role="status">
          {{ result().matching }} of {{ result().total }} on {{ result().pageName }}
        </p>
        <tx-listbox
          ariaLabel="Results"
          [options]="options()"
          optionLabel="label"
          optionValue="id"
          optionDisabled="disabled"
          [ngModel]="null"
          (ngModelChange)="reveal($event)"
        />
      </div>
      <tx-diagram #diagram [value]="system">
        <tx-diagram-viewport label="Searchable system" autoFit class="canvas" />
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
      grid-template-columns: 16rem 1fr;
      gap: var(--tx-space-3);
    }
    .side {
      display: grid;
      align-content: start;
      gap: var(--tx-space-2);
    }
    .canvas {
      height: 24rem;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramSearchExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  readonly text = signal('');

  readonly system: DiagramModelInput = {
    layers: [
      { id: 'services', name: 'Services' },
      { id: 'audit', name: 'Audit', visible: false },
    ],
    nodes: [
      node('gateway', 'API gateway', 0, 0, {
        layerId: 'services',
        ports: [
          {
            id: 'gateway-https',
            position: { x: 1, y: 0.5 },
            mode: 'dynamic',
            data: { title: 'HTTPS' },
          },
        ],
      }),
      node('orders', 'Order service', 260, -80, { layerId: 'services' }),
      node('billing', 'Billing service', 260, 80, { layerId: 'services' }),
      {
        id: 'storage',
        type: 'container',
        layerId: 'services',
        bounds: { x: 520, y: -100, width: 220, height: 280 },
        container: { collapsed: true },
        data: { title: 'Storage' },
      },
      node('postgres', 'Orders database', 30, 40, { layerId: 'services', parentId: 'storage' }),
      node('ledger', 'Audit ledger', 0, 220, { layerId: 'audit' }),
    ],
    connectors: [
      {
        id: 'gateway-orders',
        type: 'orthogonal',
        layerId: 'services',
        source: { kind: 'node', nodeId: 'gateway', portId: 'gateway-https' },
        target: { kind: 'node', nodeId: 'orders' },
      },
      {
        id: 'gateway-billing',
        type: 'orthogonal',
        layerId: 'services',
        source: { kind: 'node', nodeId: 'gateway', portId: 'gateway-https' },
        target: { kind: 'node', nodeId: 'billing' },
      },
      {
        id: 'orders-db',
        type: 'orthogonal',
        layerId: 'services',
        source: { kind: 'node', nodeId: 'orders' },
        target: { kind: 'node', nodeId: 'postgres' },
      },
    ],
  };

  readonly result = computed(() => {
    const model = this.diagram().model();
    const scene = this.diagram().scene();
    return model
      ? queryDiagramSemanticPage(model, 'page', {
          search: this.text(),
          isVisible: (id) =>
            scene?.nodes.get(id)?.hidden === null || scene?.connectors.get(id)?.hidden === null,
        })
      : { pageName: '', total: 0, matching: 0, offset: 0, entries: [] };
  });

  readonly options = computed(() =>
    this.result().entries.map((entry) => ({
      id: entry.id,
      label: `${entry.name} · ${entry.context} · ${entry.relationship}${entry.unavailableReason ? ` (${entry.unavailableReason})` : ''}`,
      disabled: !entry.available,
    })),
  );

  reveal(id: string | null): void {
    const session = this.diagram().session();
    if (id && session) {
      session.select([id]);
      session.focus(id);
      session.reveal(id);
    }
  }
}
