import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { TxDiagram, TxDiagramCommand, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  DiagramErEditor,
  createDiagramErModule,
  createDiagramErNotation,
} from '@tectra-ng/diagram/er';
import {
  type DiagramStore,
  createDiagramStore,
  diagramNotationWarnings,
} from '@tectra-ng/diagram/model';
import { TxDiagramNotationInspector } from '@tectra-ng/diagram/notation';
import { TxButton } from '@tectra-ng/ui/button';

function createSchema(): DiagramStore {
  const created = createDiagramStore({ nodes: [] }, { notationModules: [createDiagramErModule()] });
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  const store = created.value;
  const editor = new DiagramErEditor(store);
  editor.addEntity({
    id: 'customers',
    name: 'customers',
    x: 0,
    y: 0,
    fields: [
      { id: 'id', name: 'id', type: 'uuid', key: 'primary' },
      { id: 'email', name: 'email', type: 'text', key: 'unique' },
      { id: 'name', name: 'name', type: 'text' },
    ],
  });
  editor.addEntity({
    id: 'orders',
    name: 'orders',
    x: 320,
    y: 0,
    fields: [
      { id: 'id', name: 'id', type: 'uuid', key: 'primary' },
      { id: 'customer', name: 'customer_id', type: 'uuid', key: 'foreign' },
      { id: 'placed', name: 'placed_at', type: 'timestamp' },
      { id: 'note', name: 'note', nullable: true },
    ],
  });
  editor.addEntity({
    id: 'items',
    name: 'order_items',
    x: 640,
    y: 40,
    fields: [
      { id: 'order', name: 'order_id', type: 'uuid', key: 'foreign' },
      { id: 'sku', name: 'sku', type: 'text' },
      { id: 'quantity', name: 'quantity', type: 'int' },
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
      name: 'contains',
      identifying: true,
      source: '1..1',
      target: '1..many',
      sourceFieldId: 'id',
      targetFieldId: 'order',
    },
  });
  const clean = createDiagramStore(store.getSnapshot(), {
    notationModules: [createDiagramErModule()],
  });
  return clean.ok ? clean.value : store;
}

@Component({
  selector: 'diagram-er-schema-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramCommand, TxDiagramNotationInspector, TxButton],
  template: `
    <tx-diagram #diagram [store]="store" (commit)="revision.set($event.revision)">
      <div class="layout">
        <div class="main">
          <div class="flex">
            <button
              txButton
              size="small"
              severity="secondary"
              icon="undo"
              aria-label="Undo"
              txDiagramCommand="undo"
              #undo="txDiagramCommand"
              [disabled]="!undo.available()"
            ></button>
            <button
              txButton
              size="small"
              severity="secondary"
              icon="redo"
              aria-label="Redo"
              txDiagramCommand="redo"
              #redo="txDiagramCommand"
              [disabled]="!redo.available()"
            ></button>
            <button
              txButton
              size="small"
              severity="secondary"
              label="Fit"
              txDiagramCommand="fit"
            ></button>
            <button
              txButton
              size="small"
              severity="secondary"
              icon="plus"
              label="Add entity"
              (click)="addEntity()"
            ></button>
          </div>
          <tx-diagram-viewport label="Order schema" autoFit class="canvas" />
          <p class="status" role="status">
            Revision {{ revision() }} · {{ warnings() }} completeness warning{{
              warnings() === 1 ? '' : 's'
            }}
          </p>
        </div>
        <tx-diagram-notation-inspector class="inspector" [notation]="notation" />
      </div>
    </tx-diagram>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(16rem, 20rem);
      gap: var(--tx-space-4);
    }
    .main {
      display: grid;
      gap: var(--tx-space-3);
      align-content: start;
    }
    .canvas {
      height: 34rem;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
    @media (max-width: 860px) {
      .layout {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramErSchemaExample {
  readonly store = createSchema();
  readonly notation = createDiagramErNotation();
  readonly revision = signal(this.store.revision);
  readonly warnings = computed(() => {
    this.revision();
    return diagramNotationWarnings(this.store.getSnapshot(), [this.notation.module]).length;
  });
  private added = 0;

  addEntity(): void {
    this.added += 1;
    new DiagramErEditor(this.store).addEntity({
      name: `table_${this.added}`,
      x: 320,
      y: 260 + this.added * 20,
    });
  }
}
