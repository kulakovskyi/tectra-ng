import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { TxDiagram, TxDiagramCommand, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  DiagramBpmnEditor,
  createDiagramBpmnModule,
  createDiagramBpmnNotation,
} from '@tectra-ng/diagram/bpmn';
import {
  DiagramEditor,
  DiagramSceneCache,
  type DiagramStore,
  DiagramSwimlanes,
  createDiagramStore,
  diagramNotationWarnings,
} from '@tectra-ng/diagram/model';
import { TxDiagramNotationInspector } from '@tectra-ng/diagram/notation';
import { TxButton } from '@tectra-ng/ui/button';

function createProcess(): DiagramStore {
  const modules = [createDiagramBpmnModule()];
  const created = createDiagramStore({ nodes: [] }, { notationModules: modules });
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  const store = created.value;
  const page = store.getSnapshot().pages[0].id;
  const layer = store.getSnapshot().layers[0].id;
  const scene = new DiagramSceneCache(store, page);
  new DiagramSwimlanes(store, new DiagramEditor(store, () => scene.scene)).execute({
    kind: 'create',
    pool: {
      id: 'shop',
      pageId: page,
      layerId: layer,
      bounds: { x: 0, y: 0, width: 1032, height: 360 },
      labels: [{ id: 'shop-label', text: 'Shop', position: { x: 0, y: 0 } }],
      pool: {
        orientation: 'horizontal',
        length: 1000,
        lanes: [
          { id: 'sales', name: 'Sales', size: 180 },
          { id: 'warehouse', name: 'Warehouse', size: 180 },
        ],
      },
    },
  });
  scene.dispose();
  const editor = new DiagramBpmnEditor(store);
  editor.add({
    id: 'received',
    parentId: 'sales',
    x: 40,
    y: 72,
    data: { kind: 'event', position: 'start', definition: 'message', name: 'Order received' },
  });
  editor.add({
    id: 'check',
    parentId: 'sales',
    x: 130,
    y: 50,
    data: { kind: 'task', task: 'user', name: 'Check order' },
  });
  editor.addBoundaryEvent(
    'check',
    { definition: 'timer', name: '2 days', interrupting: false },
    'bottom',
    0.75,
    'late',
  );
  editor.add({
    id: 'valid',
    parentId: 'sales',
    x: 300,
    y: 65,
    data: { kind: 'gateway', gateway: 'exclusive', name: 'Valid?' },
  });
  editor.add({
    id: 'reject',
    parentId: 'sales',
    x: 420,
    y: 10,
    data: { kind: 'task', task: 'send', name: 'Send rejection' },
  });
  editor.add({
    id: 'rejected',
    parentId: 'sales',
    x: 600,
    y: 32,
    data: { kind: 'event', position: 'end', definition: 'none', name: 'Rejected' },
  });
  editor.add({
    id: 'split',
    parentId: 'warehouse',
    x: 360,
    y: 65,
    data: { kind: 'gateway', gateway: 'parallel', name: '' },
  });
  editor.add({
    id: 'pack',
    parentId: 'warehouse',
    x: 480,
    y: 10,
    data: { kind: 'task', task: 'manual', name: 'Pack goods' },
  });
  editor.add({
    id: 'invoice',
    parentId: 'warehouse',
    x: 480,
    y: 100,
    data: { kind: 'task', task: 'service', name: 'Create invoice', loop: 'sequential' },
  });
  editor.add({
    id: 'join',
    parentId: 'warehouse',
    x: 660,
    y: 65,
    data: { kind: 'gateway', gateway: 'parallel', name: '' },
  });
  editor.add({
    id: 'shipped',
    parentId: 'warehouse',
    x: 780,
    y: 72,
    data: { kind: 'event', position: 'end', definition: 'message', name: 'Shipped' },
  });
  editor.add({ id: 'stock', x: 520, y: 400, data: { kind: 'data-store', name: 'Stock' } });
  editor.add({
    id: 'note',
    x: 120,
    y: 400,
    data: { kind: 'annotation', text: 'Orders above 1,000 need a manager.' },
  });
  editor.connect({ id: 'f1', sourceId: 'received', targetId: 'check', data: { kind: 'sequence' } });
  editor.connect({ id: 'f2', sourceId: 'check', targetId: 'valid', data: { kind: 'sequence' } });
  editor.connect({
    id: 'f3',
    sourceId: 'valid',
    targetId: 'reject',
    data: { kind: 'sequence', condition: 'invalid' },
  });
  editor.connect({
    id: 'f4',
    sourceId: 'valid',
    targetId: 'split',
    data: { kind: 'sequence', default: true },
  });
  editor.connect({
    id: 'f5',
    sourceId: 'reject',
    targetId: 'rejected',
    data: { kind: 'sequence' },
  });
  editor.connect({ id: 'f6', sourceId: 'split', targetId: 'pack', data: { kind: 'sequence' } });
  editor.connect({ id: 'f7', sourceId: 'split', targetId: 'invoice', data: { kind: 'sequence' } });
  editor.connect({ id: 'f8', sourceId: 'pack', targetId: 'join', data: { kind: 'sequence' } });
  editor.connect({ id: 'f9', sourceId: 'invoice', targetId: 'join', data: { kind: 'sequence' } });
  editor.connect({ id: 'f10', sourceId: 'join', targetId: 'shipped', data: { kind: 'sequence' } });
  editor.connect({ id: 'f11', sourceId: 'late', targetId: 'reject', data: { kind: 'sequence' } });
  editor.connect({
    id: 'd1',
    sourceId: 'pack',
    targetId: 'stock',
    data: { kind: 'data-association' },
  });
  editor.connect({ id: 'a1', sourceId: 'note', targetId: 'check', data: { kind: 'association' } });
  const clean = createDiagramStore(store.getSnapshot(), { notationModules: modules });
  return clean.ok ? clean.value : store;
}

@Component({
  selector: 'diagram-bpmn-order-process-example',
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
          <tx-diagram-viewport label="Order process" autoFit class="canvas" />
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
      height: 36rem;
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
export default class DiagramBpmnOrderProcessExample {
  readonly store = createProcess();
  readonly notation = createDiagramBpmnNotation();
  readonly revision = signal(this.store.revision);
  readonly warnings = computed(() => {
    this.revision();
    return diagramNotationWarnings(this.store.getSnapshot(), [this.notation.module]).length;
  });
}
