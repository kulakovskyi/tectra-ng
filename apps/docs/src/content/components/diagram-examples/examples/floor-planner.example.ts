import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import {
  TxDiagram,
  TxDiagramCommand,
  TxDiagramNodeTemplate,
  TxDiagramViewport,
} from '@tectra-ng/diagram';
import { TxDiagramOutput } from '@tectra-ng/diagram/export';
import type { DiagramAidOptions, DiagramModelInput, DiagramNode } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';

const METRE = 40;

const room = (id: string, name: string, x: number, y: number, width: number, height: number) => ({
  id,
  type: 'room',
  bounds: { x: x * METRE, y: y * METRE, width: width * METRE, height: height * METRE },
  data: { name },
});

const PLAN: DiagramModelInput = {
  nodes: [
    room('living', 'Living room', 0, 0, 6, 4.5),
    room('kitchen', 'Kitchen', 6, 0, 3.5, 3),
    room('bath', 'Bathroom', 6, 3, 3.5, 1.5),
    room('bed', 'Bedroom', 0, 4.5, 4.5, 3.5),
    room('hall', 'Hall', 4.5, 4.5, 5, 3.5),
  ],
};

@Component({
  selector: 'diagram-examples-floor-planner-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramNodeTemplate,
    TxDiagramCommand,
    TxDiagramOutput,
    TxButton,
  ],
  template: `
    <tx-diagram
      #diagram
      [value]="plan"
      [(aidOptions)]="aids"
      (commit)="revision.set($event.revision)"
    >
      <ng-template txDiagramNode="room" let-node>
        <div class="room">
          <strong>{{ node.data?.['name'] }}</strong>
          <span>{{ size(node) }}</span>
        </div>
      </ng-template>
      <div class="layout">
        <div class="toolbar">
          <button txButton size="small" icon="plus" label="Add room" (click)="addRoom()"></button>
          <button
            txButton
            size="small"
            severity="secondary"
            label="Delete"
            txDiagramCommand="delete"
          ></button>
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
          <span class="status" role="status">{{ rooms() }} rooms · {{ total() }} m² in total</span>
        </div>
        <tx-diagram-viewport label="Floor plan" autoFit class="canvas" />
        <tx-diagram-output [for]="diagram" filename="floor-plan" />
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
      gap: var(--tx-space-3);
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--tx-space-2);
    }
    .status {
      font-size: var(--tx-font-size-sm);
      font-variant-numeric: tabular-nums;
    }
    .canvas {
      height: 32rem;
    }
    .room {
      box-sizing: border-box;
      display: grid;
      place-content: center;
      justify-items: center;
      gap: 2px;
      height: 100%;
      border: 3px solid var(--tx-diagram-node-stroke);
      background: var(--tx-surface-card);
      font-size: 12px;
    }
    .room span {
      color: var(--tx-text-muted);
      font-variant-numeric: tabular-nums;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExamplesFloorPlannerExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private added = 0;
  readonly plan = PLAN;
  readonly aids = signal<DiagramAidOptions>({ snap: true, grid: true, gridSize: METRE / 2 });
  readonly revision = signal(0);
  private readonly roomNodes = computed(() => {
    this.revision();
    return (this.diagram().model()?.nodes ?? []).filter((node) => node.type === 'room');
  });
  readonly rooms = computed(() => this.roomNodes().length);
  readonly total = computed(() =>
    this.roomNodes()
      .reduce((sum, node) => sum + (node.bounds.width / METRE) * (node.bounds.height / METRE), 0)
      .toFixed(1),
  );

  size(node: DiagramNode): string {
    const width = node.bounds.width / METRE;
    const height = node.bounds.height / METRE;
    return `${width.toFixed(1)} × ${height.toFixed(1)} m · ${(width * height).toFixed(1)} m²`;
  }

  addRoom(): void {
    const store = this.diagram().activeStore();
    const model = store?.getSnapshot();
    if (!store || !model) {
      return;
    }
    this.added += 1;
    const id = `room-${this.added}`;
    store.transact({
      id: `add-${id}`,
      origin: { kind: 'user' },
      commands: [
        {
          kind: 'add',
          collection: 'nodes',
          record: {
            ...room(id, `Room ${this.added}`, 10, (this.added - 1) * 3, 3, 3),
            pageId: model.pages[0].id,
            layerId: model.layers[0].id,
            rotation: 0,
            ports: [],
            labels: [],
          },
        },
      ],
    });
    this.diagram().session()?.select([id]);
  }
}
