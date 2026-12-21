import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TxDiagram, TxDiagramCommand, TxDiagramViewport } from '@tectra-ng/diagram';
import { DiagramBpmnEditor, createDiagramBpmnModule } from '@tectra-ng/diagram/bpmn';
import { TxDiagramBpmnXml } from '@tectra-ng/diagram/bpmn-xml';
import { type DiagramStore, createDiagramStore } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';

function createProcess(): DiagramStore {
  const modules = [createDiagramBpmnModule()];
  const created = createDiagramStore({ nodes: [] }, { notationModules: modules });
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  const editor = new DiagramBpmnEditor(created.value);
  editor.add({
    id: 'start',
    x: 0,
    y: 22,
    data: { kind: 'event', position: 'start', definition: 'none', name: 'Request' },
  });
  editor.add({
    id: 'review',
    x: 90,
    y: 0,
    data: { kind: 'task', task: 'user', name: 'Review request' },
  });
  editor.add({
    id: 'approved',
    x: 260,
    y: 15,
    data: { kind: 'gateway', gateway: 'exclusive', name: 'Approved?' },
  });
  editor.add({
    id: 'order',
    x: 360,
    y: -60,
    data: { kind: 'task', task: 'service', name: 'Place order' },
  });
  editor.add({
    id: 'notify',
    x: 360,
    y: 80,
    data: { kind: 'task', task: 'send', name: 'Notify requester' },
  });
  editor.add({
    id: 'done',
    x: 540,
    y: 22,
    data: { kind: 'event', position: 'end', definition: 'none', name: 'Done' },
  });
  editor.connect({ id: 'f1', sourceId: 'start', targetId: 'review', data: { kind: 'sequence' } });
  editor.connect({
    id: 'f2',
    sourceId: 'review',
    targetId: 'approved',
    data: { kind: 'sequence' },
  });
  editor.connect({
    id: 'f3',
    sourceId: 'approved',
    targetId: 'order',
    data: { kind: 'sequence', condition: 'yes' },
  });
  editor.connect({
    id: 'f4',
    sourceId: 'approved',
    targetId: 'notify',
    data: { kind: 'sequence', default: true },
  });
  editor.connect({ id: 'f5', sourceId: 'order', targetId: 'done', data: { kind: 'sequence' } });
  editor.connect({ id: 'f6', sourceId: 'notify', targetId: 'done', data: { kind: 'sequence' } });
  const clean = createDiagramStore(created.value.getSnapshot(), { notationModules: modules });
  return clean.ok ? clean.value : created.value;
}

@Component({
  selector: 'diagram-bpmn-xml-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramCommand, TxDiagramBpmnXml, TxButton],
  template: `
    <tx-diagram [store]="store">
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
              label="Fit"
              txDiagramCommand="fit"
            ></button>
          </div>
          <tx-diagram-viewport label="Purchase request" autoFit class="canvas" />
        </div>
        <tx-diagram-bpmn-xml filename="purchase-request" />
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
      grid-template-columns: minmax(0, 1fr) minmax(16rem, 22rem);
      gap: var(--tx-space-4);
    }
    .main {
      display: grid;
      gap: var(--tx-space-3);
      align-content: start;
    }
    .canvas {
      height: 22rem;
    }
    @media (max-width: 860px) {
      .layout {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramBpmnXmlExample {
  readonly store = createProcess();
}
