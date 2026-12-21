import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { TxDiagram, TxDiagramCommand, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  DiagramActivityEditor,
  createDiagramActivityModule,
  createDiagramActivityNotation,
} from '@tectra-ng/diagram/activity';
import {
  type DiagramStore,
  createDiagramStore,
  diagramNotationWarnings,
} from '@tectra-ng/diagram/model';
import { TxDiagramNotationInspector } from '@tectra-ng/diagram/notation';
import { TxButton } from '@tectra-ng/ui/button';

function createCheckout(): DiagramStore {
  const modules = [createDiagramActivityModule()];
  const created = createDiagramStore({ nodes: [] }, { notationModules: modules });
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  const editor = new DiagramActivityEditor(created.value);
  editor.add({ id: 'start', x: 0, y: 114, data: { kind: 'initial' } });
  editor.add({ id: 'receive', x: 70, y: 100, data: { kind: 'accept', name: 'Order placed' } });
  editor.add({ id: 'fork', x: 250, y: 124, width: 8, height: 100, data: { kind: 'fork' } });
  editor.add({ id: 'pay', x: 300, y: 40, data: { kind: 'action', name: 'Take payment' } });
  editor.add({
    id: 'stock',
    x: 300,
    y: 180,
    data: { kind: 'action', name: 'Reserve stock', call: 'Inventory' },
  });
  editor.add({ id: 'join', x: 480, y: 124, width: 8, height: 100, data: { kind: 'join' } });
  editor.add({ id: 'ok', x: 530, y: 154, data: { kind: 'decision', name: 'All good?' } });
  editor.add({ id: 'ship', x: 640, y: 80, data: { kind: 'action', name: 'Ship order' } });
  editor.add({ id: 'refund', x: 640, y: 220, data: { kind: 'action', name: 'Refund' } });
  editor.add({
    id: 'order',
    x: 820,
    y: 82,
    data: { kind: 'object', name: 'order', type: 'Order', state: 'shipped' },
  });
  editor.add({ id: 'done', x: 1000, y: 92, data: { kind: 'final' } });
  editor.add({ id: 'cancelled', x: 820, y: 234, data: { kind: 'flow-final' } });
  editor.add({ id: 'failed', x: 300, y: -60, data: { kind: 'action', name: 'Notify customer' } });
  editor.addPin('ship', 'order', 'output', 'right', 0.5, 'ship-out');
  editor.connect({ id: 'e1', sourceId: 'start', targetId: 'receive' });
  editor.connect({ id: 'e2', sourceId: 'receive', targetId: 'fork' });
  editor.connect({ id: 'e3', sourceId: 'fork', targetId: 'pay' });
  editor.connect({ id: 'e4', sourceId: 'fork', targetId: 'stock' });
  editor.connect({ id: 'e5', sourceId: 'pay', targetId: 'join' });
  editor.connect({ id: 'e6', sourceId: 'stock', targetId: 'join' });
  editor.connect({ id: 'e7', sourceId: 'join', targetId: 'ok' });
  editor.connect({
    id: 'e8',
    sourceId: 'ok',
    targetId: 'ship',
    data: { kind: 'control', guard: 'paid and reserved' },
  });
  editor.connect({
    id: 'e9',
    sourceId: 'ok',
    targetId: 'refund',
    data: { kind: 'control', guard: 'else' },
  });
  editor.connect({ id: 'e10', sourceId: 'ship-out', targetId: 'order', data: { kind: 'object' } });
  editor.connect({ id: 'e11', sourceId: 'order', targetId: 'done', data: { kind: 'object' } });
  editor.connect({ id: 'e12', sourceId: 'refund', targetId: 'cancelled' });
  editor.connect({
    id: 'e13',
    sourceId: 'pay',
    targetId: 'failed',
    data: { kind: 'exception', type: 'PaymentDeclined' },
  });
  const clean = createDiagramStore(created.value.getSnapshot(), { notationModules: modules });
  return clean.ok ? clean.value : created.value;
}

@Component({
  selector: 'diagram-activity-checkout-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramCommand, TxDiagramNotationInspector, TxButton],
  template: `
    <tx-diagram [store]="store" (commit)="revision.set($event.revision)">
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
          </div>
          <tx-diagram-viewport label="Checkout activity" autoFit class="canvas" />
          <p class="status" role="status">
            Revision {{ revision() }} · {{ warnings() }} completeness warning{{
              warnings() === 1 ? '' : 's'
            }}
          </p>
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
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(16rem, 18rem);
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
export default class DiagramActivityCheckoutExample {
  readonly store = createCheckout();
  readonly notation = createDiagramActivityNotation();
  readonly revision = signal(this.store.revision);
  readonly warnings = computed(() => {
    this.revision();
    return diagramNotationWarnings(this.store.getSnapshot(), [this.notation.module]).length;
  });
}
