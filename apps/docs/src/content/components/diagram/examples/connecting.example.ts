import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type {
  DiagramConnectorType,
  DiagramModelInput,
  DiagramNodeInput,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const step = (id: string, title: string, x: number, y: number): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  bounds: { x, y, width: 150, height: 64 },
  data: { title },
  labels: [{ id: `${id}-label`, text: title, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
  ports: [
    {
      id: `${id}-in`,
      position: { x: 0, y: 0.5 },
      mode: 'dynamic',
      direction: 'input',
      data: { title: 'Input' },
    },
    {
      id: `${id}-out`,
      position: { x: 1, y: 0.5 },
      mode: 'dynamic',
      direction: 'output',
      data: { title: 'Output' },
    },
  ],
});

@Component({
  selector: 'diagram-connecting-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton, TxSelectButton, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-select-button
          ariaLabel="Tool"
          size="small"
          [options]="tools"
          [allowEmpty]="false"
          [ngModel]="tool()"
          (ngModelChange)="diagram.session()?.setTool($event)"
        />
        <tx-select-button
          ariaLabel="Path of new connectors"
          size="small"
          [options]="paths"
          [allowEmpty]="false"
          [(ngModel)]="type"
        />
        <button
          txButton
          size="small"
          severity="secondary"
          icon="undo"
          label="Undo"
          [disabled]="!canUndo()"
          (click)="undo()"
        ></button>
      </div>
      <tx-diagram #diagram [value]="flow" [(connectionType)]="type">
        <tx-diagram-viewport label="Connectable flow" autoFit class="canvas" />
      </tx-diagram>
      <p class="status" role="status">{{ status() }}</p>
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
export default class DiagramConnectingExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private undone = 0;

  readonly tools = [
    { label: 'Select', value: 'select' },
    { label: 'Connect', value: 'connect' },
  ];
  readonly paths = [
    { label: 'Polyline', value: 'polyline' },
    { label: 'Orthogonal', value: 'orthogonal' },
    { label: 'Bézier', value: 'bezier' },
    { label: 'Straight', value: 'straight' },
  ];
  readonly type = signal<DiagramConnectorType>('orthogonal');

  readonly flow: DiagramModelInput = {
    nodes: [
      step('order', 'Order received', 0, 0),
      step('pack', 'Pack items', 260, -90),
      step('invoice', 'Send invoice', 260, 90),
      step('ship', 'Ship', 520, 0),
    ],
    connectors: [
      {
        id: 'order-pack',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'order', portId: 'order-out' },
        target: { kind: 'node', nodeId: 'pack', portId: 'pack-in' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
    ],
  };

  readonly tool = computed(() => this.diagram().interaction()?.tool ?? 'select');
  readonly canUndo = computed(() => {
    this.diagram().model();
    return !!this.diagram().activeStore()?.canUndo;
  });
  readonly status = computed(() => {
    const count = this.diagram().model()?.connectors.length ?? 0;
    const state = this.diagram().connection();
    const reason = state?.diagnostics[0]?.message;
    return `${count} connector${count === 1 ? '' : 's'} · ${state?.status ?? 'idle'}${reason ? `: ${reason}` : ''}`;
  });

  undo(): void {
    this.undone += 1;
    this.diagram().activeStore()?.undo(`connecting-undo-${this.undone}`);
  }
}
