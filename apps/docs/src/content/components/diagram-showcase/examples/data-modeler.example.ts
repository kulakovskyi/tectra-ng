import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  DiagramErEditor,
  createDiagramErModule,
  createDiagramErNotation,
} from '@tectra-ng/diagram/er';
import { type DiagramStore, createDiagramStore } from '@tectra-ng/diagram/model';
import { TxDiagramNotationInspector } from '@tectra-ng/diagram/notation';
import { TxSelect } from '@tectra-ng/ui/select';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const AREAS: Record<string, readonly string[]> = {
  all: ['customers', 'orders', 'items', 'products', 'categories', 'shipments'],
  orders: ['customers', 'orders', 'items', 'shipments'],
  catalog: ['items', 'products', 'categories'],
};

function createSchema(): DiagramStore {
  const modules = [createDiagramErModule()];
  const created = createDiagramStore({ nodes: [] }, { notationModules: modules });
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  const editor = new DiagramErEditor(created.value);
  const key = { id: 'id', name: 'id', type: 'uuid', key: 'primary' as const };
  editor.addEntity({
    id: 'customers',
    name: 'customers',
    x: 0,
    y: 0,
    fields: [
      key,
      { id: 'email', name: 'email', type: 'text', key: 'unique' },
      { id: 'name', name: 'name', type: 'text' },
    ],
  });
  editor.addEntity({
    id: 'orders',
    name: 'orders',
    x: 300,
    y: 0,
    fields: [
      key,
      { id: 'customer', name: 'customer_id', type: 'uuid', key: 'foreign' },
      { id: 'placed', name: 'placed_at', type: 'timestamp' },
      { id: 'total', name: 'total', type: 'numeric' },
    ],
  });
  editor.addEntity({
    id: 'items',
    name: 'order_items',
    x: 600,
    y: 0,
    fields: [
      { id: 'order', name: 'order_id', type: 'uuid', key: 'foreign' },
      { id: 'product', name: 'product_id', type: 'uuid', key: 'foreign' },
      { id: 'quantity', name: 'quantity', type: 'int' },
    ],
  });
  editor.addEntity({
    id: 'products',
    name: 'products',
    x: 900,
    y: 0,
    fields: [
      key,
      { id: 'category', name: 'category_id', type: 'uuid', key: 'foreign' },
      { id: 'title', name: 'title', type: 'text' },
      { id: 'price', name: 'price', type: 'numeric' },
    ],
  });
  editor.addEntity({
    id: 'categories',
    name: 'categories',
    x: 900,
    y: 240,
    fields: [key, { id: 'name', name: 'name', type: 'text', key: 'unique' }],
  });
  editor.addEntity({
    id: 'shipments',
    name: 'shipments',
    x: 300,
    y: 260,
    fields: [
      key,
      { id: 'order', name: 'order_id', type: 'uuid', key: 'foreign' },
      { id: 'carrier', name: 'carrier', type: 'text' },
    ],
  });
  editor.connect({
    id: 'places',
    sourceId: 'customers',
    targetId: 'orders',
    data: {
      name: 'places',
      source: '1..1',
      target: '0..many',
      sourceFieldId: 'id',
      targetFieldId: 'customer',
    },
  });
  editor.connect({
    id: 'contains',
    sourceId: 'orders',
    targetId: 'items',
    data: {
      identifying: true,
      source: '1..1',
      target: '1..many',
      sourceFieldId: 'id',
      targetFieldId: 'order',
    },
  });
  editor.connect({
    id: 'sold-as',
    sourceId: 'products',
    targetId: 'items',
    data: { source: '1..1', target: '0..many', sourceFieldId: 'id', targetFieldId: 'product' },
  });
  editor.connect({
    id: 'groups',
    sourceId: 'categories',
    targetId: 'products',
    data: { source: '1..1', target: '0..many', sourceFieldId: 'id', targetFieldId: 'category' },
  });
  editor.connect({
    id: 'ships',
    sourceId: 'orders',
    targetId: 'shipments',
    data: { source: '1..1', target: '0..1', sourceFieldId: 'id', targetFieldId: 'order' },
  });
  const clean = createDiagramStore(created.value.getSnapshot(), { notationModules: modules });
  return clean.ok ? clean.value : created.value;
}

@Component({
  selector: 'diagram-showcase-data-modeler-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramNotationInspector,
    TxSelect,
    TxSelectButton,
    FormsModule,
  ],
  template: `
    <tx-diagram #diagram [store]="store">
      <div class="layout">
        <div class="main">
          <div class="toolbar">
            <tx-select-button
              ariaLabel="Schema area"
              size="small"
              [options]="areas"
              [allowEmpty]="false"
              [ngModel]="area()"
              (ngModelChange)="show($event)"
            />
            <tx-select
              size="small"
              ariaLabel="Browse tables"
              placeholder="Browse tables"
              [options]="tables()"
              [ngModel]="null"
              (ngModelChange)="browse($event)"
            />
          </div>
          <tx-diagram-viewport
            label="Store schema"
            autoFit
            class="canvas"
            [attr.data-area]="area()"
          />
        </div>
        <tx-diagram-notation-inspector [notation]="notation" />
      </div>
    </tx-diagram>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--tx-space-2);
    }
    .toolbar tx-select {
      width: 15rem;
    }
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--tx-space-4);
    }
    .main {
      display: grid;
      gap: var(--tx-space-3);
      align-content: start;
    }
    .canvas {
      height: 26rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramShowcaseDataModelerExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  readonly store = createSchema();
  readonly notation = createDiagramErNotation();
  readonly areas = [
    { label: 'Full schema', value: 'all' },
    { label: 'Orders', value: 'orders' },
    { label: 'Catalog', value: 'catalog' },
  ];
  readonly area = signal('all');
  readonly tables = computed(() =>
    AREAS[this.area()].map((id) => ({ label: id === 'items' ? 'order_items' : id, value: id })),
  );

  show(area: string): void {
    this.area.set(area);
    const session = this.diagram().session();
    session?.select([...AREAS[area]]);
    session?.fit([...AREAS[area]]);
  }

  browse(id: string | null): void {
    const session = this.diagram().session();
    if (id && session) {
      session.select([id]);
      session.fit([id], 80);
    }
  }
}
