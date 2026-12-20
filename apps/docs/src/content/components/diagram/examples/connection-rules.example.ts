import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type {
  DiagramConnectionOptions,
  DiagramModelInput,
  DiagramNodeInput,
  DiagramOccupiedPortPolicy,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelect } from '@tectra-ng/ui/select';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

const node = (
  id: string,
  type: string,
  title: string,
  x: number,
  y: number,
  extra: Partial<DiagramNodeInput> = {},
): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  bounds: { x, y, width: 150, height: 64 },
  data: { title, kind: type },
  labels: [{ id: `${id}-label`, text: title, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
  ...extra,
});

@Component({
  selector: 'diagram-connection-rules-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton, TxSelect, TxToggleSwitch, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-toggle-switch label="Free ends" [(ngModel)]="dangling" />
        <tx-toggle-switch label="Self loops" [(ngModel)]="loops" />
        <tx-toggle-switch label="Cycles" [(ngModel)]="cycles" />
        <tx-toggle-switch label="Ask the host" [(ngModel)]="approval" />
        <tx-select
          class="control"
          ariaLabel="Full port"
          size="small"
          [options]="policies"
          [(ngModel)]="policy"
        />
      </div>
      <tx-diagram #diagram [value]="graph" [connectionOptions]="rules()" connectionType="bezier">
        <tx-diagram-viewport label="Connection rules" autoFit class="canvas" />
      </tx-diagram>
      <div class="flex">
        <p class="status" role="status">{{ status() }}</p>
        @if (request(); as pending) {
          <button txButton size="small" label="Accept" (click)="answer(pending.id, true)"></button>
          <button
            txButton
            size="small"
            severity="secondary"
            label="Reject"
            (click)="answer(pending.id, false)"
          ></button>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .control {
      width: 14rem;
    }
    .layout {
      display: grid;
      gap: var(--tx-space-3);
    }
    .canvas {
      height: 22rem;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramConnectionRulesExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');

  readonly dangling = signal(false);
  readonly loops = signal(false);
  readonly cycles = signal(false);
  readonly approval = signal(false);
  readonly policy = signal<DiagramOccupiedPortPolicy>('reject');
  readonly policies = [
    { label: 'Full port rejects', value: 'reject' },
    { label: 'Full port detaches', value: 'detach' },
    { label: 'Full port deletes', value: 'delete' },
  ];

  readonly rules = computed<DiagramConnectionOptions>(() => ({
    allowDangling: this.dangling(),
    allowSelfLoops: this.loops(),
    allowCycles: this.cycles(),
    occupiedPort: this.policy(),
    requireApproval: this.approval(),
    nodeCapacities: new Map([['review', 3]]),
  }));

  readonly graph: DiagramModelInput = {
    nodes: [
      node('request', 'request', 'Request', 0, 0, {
        ports: [
          {
            id: 'request-out',
            position: { x: 1, y: 0.5 },
            mode: 'dynamic',
            direction: 'output',
            connectionType: 'flow',
            data: { title: 'Flow out' },
          },
        ],
      }),
      node('review', 'review', 'Review (3 links)', 280, -60, {
        ports: [
          {
            id: 'review-in',
            position: { x: 0, y: 0.5 },
            mode: 'dynamic',
            direction: 'input',
            connectionType: 'flow',
            capacity: 1,
            data: { title: 'One input' },
          },
          {
            id: 'review-out',
            position: { x: 1, y: 0.5 },
            mode: 'dynamic',
            direction: 'output',
            connectionType: 'flow',
            data: { title: 'Flow out' },
          },
        ],
      }),
      node('archive', 'archive', 'Archive', 280, 100, {
        ports: [
          {
            id: 'archive-in',
            position: { x: 0, y: 0.5 },
            mode: 'dynamic',
            direction: 'input',
            connectionType: 'data',
            data: { title: 'Data in' },
          },
        ],
      }),
      node('done', 'done', 'Done', 560, 0),
    ],
    connectors: [
      {
        id: 'request-review',
        type: 'bezier',
        source: { kind: 'node', nodeId: 'request', portId: 'request-out' },
        target: { kind: 'node', nodeId: 'review', portId: 'review-in' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'review-done',
        type: 'bezier',
        source: { kind: 'node', nodeId: 'review', portId: 'review-out' },
        target: { kind: 'node', nodeId: 'done' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
    ],
  };

  readonly request = computed(() => this.diagram().connection()?.request ?? null);
  readonly status = computed(() => {
    const state = this.diagram().connection();
    if (!state) {
      return '';
    }
    const reason = state.diagnostics[0]?.message;
    return `${state.status}${reason ? `: ${reason}` : ''}`;
  });

  answer(id: string, accepted: boolean): void {
    this.diagram().connections()?.resolve(id, accepted);
  }
}
