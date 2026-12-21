import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type {
  DiagramModelInput,
  DiagramNodeInput,
  DiagramSwimlaneCommand,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const task = (
  id: string,
  text: string,
  laneId: string,
  phaseId: string,
  x: number,
  y: number,
): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  parentId: laneId,
  phaseId,
  bounds: { x, y, width: 100, height: 48 },
  labels: [{ id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
});

@Component({
  selector: 'diagram-swimlanes-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton, TxSelectButton, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-select-button
          ariaLabel="Orientation"
          size="small"
          [options]="orientations"
          [allowEmpty]="false"
          [ngModel]="orientation()"
          (ngModelChange)="orient($event)"
        />
        <button
          txButton
          size="small"
          severity="secondary"
          icon="plus"
          label="Add lane"
          (click)="addLane()"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Collapse or expand lane"
          [disabled]="!lane()"
          (click)="toggleLane()"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Move review to delivery"
          (click)="
            run({
              kind: 'transfer',
              ids: ['review'],
              laneId: 'delivery',
              phaseId: 'plan',
              position: { x: 120, y: 56 },
            })
          "
        ></button>
      </div>
      <tx-diagram #diagram [value]="process">
        <tx-diagram-viewport label="Swimlanes" autoFit class="canvas" />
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
      height: 26rem;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramSwimlanesExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private added = 0;
  readonly message = signal('Select a lane to resize or move it.');
  readonly orientations = [
    { label: 'Horizontal', value: 'horizontal' },
    { label: 'Vertical', value: 'vertical' },
  ];

  readonly process: DiagramModelInput = {
    nodes: [
      {
        id: 'pool',
        type: 'pool',
        bounds: { x: 0, y: 0, width: 552, height: 348 },
        container: { sizing: 'fixed', clip: true },
        labels: [{ id: 'pool-label', text: 'Order flow', position: { x: 0, y: 0 } }],
        pool: {
          orientation: 'horizontal',
          lanes: [
            { id: 'sales', name: 'Sales', size: 160, minSize: 140 },
            { id: 'delivery', name: 'Delivery', size: 160, minSize: 140 },
          ],
          phases: [
            { id: 'plan', name: 'Plan', size: 220 },
            { id: 'do', name: 'Do', size: 220 },
          ],
        },
      },
      {
        id: 'sales',
        type: 'lane',
        parentId: 'pool',
        laneOf: 'pool',
        bounds: { x: 32, y: 28, width: 520, height: 160 },
        container: { sizing: 'fixed', clip: true },
      },
      {
        id: 'delivery',
        type: 'lane',
        parentId: 'pool',
        laneOf: 'pool',
        bounds: { x: 32, y: 188, width: 520, height: 160 },
        container: { sizing: 'fixed', clip: true },
      },
      task('quote', 'Quote', 'sales', 'plan', 120, 56),
      task('review', 'Review', 'sales', 'do', 340, 56),
      task('pack', 'Pack', 'delivery', 'do', 340, 56),
    ],
    connectors: [
      {
        id: 'quote-review',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'quote' },
        target: { kind: 'node', nodeId: 'review' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'review-pack',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'review' },
        target: { kind: 'node', nodeId: 'pack' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
    ],
  };

  readonly pool = computed(
    () =>
      this.diagram()
        .model()
        ?.nodes.find((node) => node.id === 'pool')?.pool,
  );
  readonly orientation = computed(() => this.pool()?.orientation ?? 'horizontal');
  readonly lane = computed(() => {
    const id = this.diagram().interaction()?.selectedIds[0];
    return this.pool()?.lanes.find((lane) => lane.id === id) ?? null;
  });
  readonly status = computed(() => {
    const lanes = this.pool()
      ?.lanes.map((lane) => `${lane.name} ${lane.collapsed ? 'collapsed' : lane.size}`)
      .join(', ');
    return `${this.message()} · ${lanes}`;
  });

  run(command: DiagramSwimlaneCommand): void {
    const result = this.diagram().swimlanes()?.execute(command);
    this.message.set(
      result?.status === 'committed'
        ? `${command.kind} done`
        : (result?.diagnostics[0]?.message ?? 'Not available'),
    );
  }

  orient(orientation: 'horizontal' | 'vertical'): void {
    this.run({ kind: 'update', poolId: 'pool', changes: { orientation } });
  }

  addLane(): void {
    this.added += 1;
    this.run({
      kind: 'lane-insert',
      poolId: 'pool',
      lane: { id: `lane-${this.added}`, name: `Follow-up ${this.added}`, size: 140, minSize: 140 },
    });
  }

  toggleLane(): void {
    const lane = this.lane();
    if (lane) {
      this.run({
        kind: 'lane-update',
        poolId: 'pool',
        laneId: lane.id,
        changes: { collapsed: !lane.collapsed },
      });
    }
  }
}
