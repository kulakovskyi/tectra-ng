import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import {
  TxDiagram,
  TxDiagramCommand,
  TxDiagramNodeTemplate,
  TxDiagramViewport,
} from '@tectra-ng/diagram';
import { TxDiagramOutput } from '@tectra-ng/diagram/export';
import type { DiagramModel, DiagramModelInput, DiagramNode } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxMessage } from '@tectra-ng/ui/message';

interface Order {
  readonly id: number;
  readonly category: string;
  readonly paid: boolean;
  readonly quantity: number;
  readonly cents: number;
}

type Operator = 'source' | 'paid' | 'valid' | 'group' | 'report';

const ORDERS: Order[] = [
  { id: 1, category: 'Books', paid: true, quantity: 2, cents: 2400 },
  { id: 2, category: 'Games', paid: false, quantity: 1, cents: 5900 },
  { id: 3, category: 'Books', paid: true, quantity: 0, cents: 0 },
  { id: 4, category: 'Music', paid: true, quantity: 3, cents: 3300 },
  { id: 5, category: 'Games', paid: true, quantity: 1, cents: 5900 },
  { id: 6, category: 'Music', paid: true, quantity: 120, cents: 132000 },
  { id: 7, category: 'Books', paid: true, quantity: 1, cents: 1200 },
];

const STEPS: [string, Operator, string, number, number][] = [
  ['orders', 'source', 'Orders', 0, 80],
  ['paid', 'paid', 'Paid only', 260, 80],
  ['valid', 'valid', 'Valid quantity', 520, 80],
  ['group', 'group', 'Sum by category', 780, 0],
  ['review', 'report', 'Held for review', 780, 170],
];

const PIPELINE: DiagramModelInput = {
  nodes: STEPS.map(([id, operator, title, x, y]) => ({
    id,
    type: 'operator',
    bounds: { x, y, width: 200, height: 96 },
    data: { operator, title },
    ports: [
      { id: `${id}-in`, position: { x: 0, y: 48 } },
      { id: `${id}-out`, position: { x: 200, y: 48 } },
    ],
  })),
  connectors: [
    ['orders', 'paid'],
    ['paid', 'valid'],
    ['valid', 'group'],
  ].map(([source, target]) => ({
    id: `${source}-${target}`,
    type: 'bezier' as const,
    source: { kind: 'node' as const, nodeId: source, portId: `${source}-out` },
    target: { kind: 'node' as const, nodeId: target, portId: `${target}-in` },
    targetDecorator: { kind: 'arrow' as const, size: 8 },
  })),
};

interface Run {
  readonly counts: ReadonlyMap<string, string>;
  readonly problems: readonly string[];
}

function run(model: DiagramModel): Run {
  const inputs = new Map<string, string[]>();
  for (const connector of model.connectors) {
    if (connector.source.kind === 'node' && connector.target.kind === 'node') {
      inputs.set(connector.target.nodeId, [
        ...(inputs.get(connector.target.nodeId) ?? []),
        connector.source.nodeId,
      ]);
    }
  }
  const rows = new Map<string, Order[]>();
  const counts = new Map<string, string>();
  const problems: string[] = [];
  const visit = (id: string, trail: Set<string>): Order[] | null => {
    if (rows.has(id)) {
      return rows.get(id) ?? null;
    }
    if (trail.has(id)) {
      problems.push('The pipeline has a loop.');
      return null;
    }
    const node = model.nodes.find((entry) => entry.id === id);
    const operator = node?.data?.['operator'] as Operator | undefined;
    if (operator === 'source') {
      rows.set(id, ORDERS);
      return ORDERS;
    }
    const sources = inputs.get(id) ?? [];
    if (sources.length !== 1) {
      problems.push(`${String(node?.data?.['title'])} needs exactly one input.`);
      return null;
    }
    const before = visit(sources[0], new Set([...trail, id]));
    if (!before) {
      return null;
    }
    const after =
      operator === 'paid'
        ? before.filter((order) => order.paid)
        : operator === 'valid'
          ? before.filter((order) => order.quantity > 0 && order.quantity <= 20)
          : operator === 'report'
            ? before.filter((order) => order.quantity === 0 || order.quantity > 20)
            : before;
    rows.set(id, after);
    return after;
  };
  for (const [id, operator] of STEPS) {
    const result = visit(id, new Set());
    if (!result) {
      counts.set(id, '—');
    } else if (operator === 'group') {
      const groups = new Map<string, number>();
      result.forEach((order) =>
        groups.set(order.category, (groups.get(order.category) ?? 0) + order.cents),
      );
      counts.set(
        id,
        [...groups]
          .map(([category, cents]) => `${category} €${(cents / 100).toFixed(2)}`)
          .join(' · ') || 'no rows',
      );
    } else {
      counts.set(id, `${result.length} rows`);
    }
  }
  return { counts, problems: [...new Set(problems)] };
}

@Component({
  selector: 'diagram-examples-data-pipeline-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramNodeTemplate,
    TxDiagramCommand,
    TxDiagramOutput,
    TxButton,
    TxMessage,
  ],
  template: `
    <tx-diagram #diagram [value]="pipeline" connectionType="bezier">
      <ng-template txDiagramNode="operator" let-node>
        <div class="card" [attr.data-kind]="kindOf(node)">
          <strong>{{ titleOf(node) }}</strong>
          <span class="count">{{ result()?.counts.get(node.id) ?? 'Not run yet' }}</span>
        </div>
      </ng-template>
      <div class="layout">
        <div class="toolbar">
          <button txButton size="small" icon="play" label="Run" (click)="execute()"></button>
          <button
            txButton
            size="small"
            severity="secondary"
            label="Connect the review step"
            [disabled]="connected()"
            (click)="connectReview()"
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
        </div>
        @for (problem of result()?.problems ?? []; track problem) {
          <tx-message severity="danger" size="small">{{ problem }}</tx-message>
        }
        <tx-diagram-viewport label="Data pipeline" autoFit class="canvas" />
        <tx-diagram-output [for]="diagram" filename="pipeline" [formats]="formats" />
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
    .canvas {
      height: 26rem;
    }
    .card {
      box-sizing: border-box;
      display: grid;
      gap: 6px;
      align-content: center;
      height: 100%;
      padding: 10px 14px;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: var(--tx-diagram-node-card-radius);
      background: var(--tx-surface-card);
    }
    .card[data-kind='source'] {
      border-color: var(--tx-primary-base);
    }
    .count {
      color: var(--tx-text-muted);
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExamplesDataPipelineExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private edits = 0;
  readonly pipeline = PIPELINE;
  readonly formats = ['svg', 'png'] as const;
  readonly result = signal<Run | null>(null);
  readonly connected = computed(
    () =>
      !!this.diagram()
        .model()
        ?.connectors.some(
          (connector) => connector.target.kind === 'node' && connector.target.nodeId === 'review',
        ),
  );

  kindOf(node: DiagramNode): string {
    return String(node.data?.['operator'] ?? '');
  }

  titleOf(node: DiagramNode): string {
    return String(node.data?.['title'] ?? '');
  }

  execute(): void {
    const model = this.diagram().activeStore()?.getSnapshot();
    if (model) {
      this.result.set(run(model));
    }
  }

  connectReview(): void {
    const store = this.diagram().activeStore();
    const model = store?.getSnapshot();
    if (!store || !model) {
      return;
    }
    this.edits += 1;
    store.transact({
      id: `review-${this.edits}`,
      origin: { kind: 'user' },
      commands: [
        {
          kind: 'add',
          collection: 'connectors',
          record: {
            id: `paid-review-${this.edits}`,
            type: 'bezier',
            pageId: model.pages[0].id,
            layerId: model.layers[0].id,
            source: { kind: 'node', nodeId: 'paid', portId: 'paid-out' },
            target: { kind: 'node', nodeId: 'review', portId: 'review-in' },
            targetDecorator: { kind: 'arrow', size: 8 },
            waypoints: [],
            labels: [],
          },
        },
      ],
    });
    this.execute();
  }
}
