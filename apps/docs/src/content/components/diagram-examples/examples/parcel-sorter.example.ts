import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramNodeTemplate, TxDiagramViewport } from '@tectra-ng/diagram';
import { TxDiagramOutput } from '@tectra-ng/diagram/export';
import type { DiagramEditingOptions, DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

type Region = 'north' | 'south' | 'east';

const QUEUE: [string, Region][] = [
  ['P-101', 'north'],
  ['P-102', 'east'],
  ['P-103', 'south'],
  ['P-104', 'north'],
  ['P-105', 'east'],
  ['P-106', 'east'],
  ['P-107', 'south'],
  ['P-108', 'north'],
];

const station = (id: string, title: string, x: number, y: number, kind: string) => ({
  id,
  type: 'station',
  bounds: { x, y, width: 140, height: 60 },
  data: { title, kind },
});
const belt = (source: string, target: string) => ({
  id: `${source}-${target}`,
  type: 'orthogonal' as const,
  cornerRadius: 12,
  source: { kind: 'node' as const, nodeId: source },
  target: { kind: 'node' as const, nodeId: target },
  targetDecorator: { kind: 'arrow' as const, size: 8 },
});

const LINE: DiagramModelInput = {
  nodes: [
    station('intake', 'Intake', 0, 140, 'belt'),
    station('scan', 'Scanner', 200, 140, 'belt'),
    station('split', 'Diverter', 400, 140, 'belt'),
    station('north', 'North bin', 640, 0, 'bin'),
    station('east', 'East bin', 640, 140, 'bin'),
    station('south', 'South bin', 640, 280, 'bin'),
    station('overflow', 'Overflow', 400, 300, 'bin'),
  ],
  connectors: [
    belt('intake', 'scan'),
    belt('scan', 'split'),
    belt('split', 'north'),
    belt('split', 'east'),
    belt('split', 'south'),
    belt('split', 'overflow'),
  ],
};

@Component({
  selector: 'diagram-examples-parcel-sorter-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramNodeTemplate,
    TxDiagramOutput,
    TxButton,
    TxSelectButton,
    FormsModule,
  ],
  template: `
    <tx-diagram #diagram [value]="line" [editingOptions]="editing">
      <ng-template txDiagramNode="station" let-node>
        <div
          class="station"
          [attr.data-kind]="node.data?.['kind']"
          [class.closed]="closed() === node.id"
        >
          <strong>{{ node.data?.['title'] }}</strong>
          @if (node.data?.['kind'] === 'bin') {
            <span>{{
              closed() === node.id ? 'closed' : (counts().get(node.id) ?? 0) + ' parcels'
            }}</span>
          }
        </div>
      </ng-template>
      <div class="layout">
        <div class="toolbar">
          <button
            txButton
            size="small"
            label="Sort next"
            [disabled]="!queue().length"
            (click)="sortNext()"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            label="Sort all"
            [disabled]="!queue().length"
            (click)="sortAll()"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            label="Reset"
            (click)="reset()"
          ></button>
          <tx-select-button
            size="small"
            ariaLabel="Closed bin"
            [options]="bins"
            [allowEmpty]="false"
            [(ngModel)]="closed"
          />
        </div>
        <tx-diagram-viewport label="Parcel sorter" autoFit class="canvas" />
        <p class="status" role="status">
          {{ last() }} · waiting: {{ queue().length ? queueText() : 'none' }}
        </p>
        <tx-diagram-output [for]="diagram" filename="parcel-sorter" [formats]="formats" />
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
      height: 28rem;
    }
    .station {
      box-sizing: border-box;
      display: grid;
      gap: 2px;
      align-content: center;
      height: 100%;
      padding: 6px 12px;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: var(--tx-diagram-node-card-radius);
      background: var(--tx-surface-card);
      font-size: 12px;
    }
    .station[data-kind='bin'] {
      border-width: 2px;
    }
    .station span {
      color: var(--tx-text-muted);
      font-variant-numeric: tabular-nums;
    }
    .closed {
      border-style: dashed;
      opacity: 0.6;
    }
    .status {
      margin: 0;
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExamplesParcelSorterExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  readonly line = LINE;
  readonly editing: DiagramEditingOptions = { readOnly: true };
  readonly formats = ['svg', 'png'] as const;
  readonly bins = [
    { label: 'All bins open', value: '' },
    { label: 'North closed', value: 'north' },
    { label: 'East closed', value: 'east' },
    { label: 'South closed', value: 'south' },
  ];
  readonly closed = signal('');
  readonly queue = signal(QUEUE);
  readonly counts = signal<ReadonlyMap<string, number>>(new Map());
  readonly last = signal('Nothing sorted yet');
  readonly queueText = computed(() =>
    this.queue()
      .map(([id]) => id)
      .join(', '),
  );

  sortNext(): void {
    const [next, ...rest] = this.queue();
    if (!next) {
      return;
    }
    const [id, region] = next;
    const bin = this.closed() === region ? 'overflow' : region;
    this.queue.set(rest);
    this.counts.update((counts) => new Map(counts).set(bin, (counts.get(bin) ?? 0) + 1));
    this.last.set(`${id} → ${bin === 'overflow' ? 'overflow (bin closed)' : bin}`);
    this.diagram()
      .session()
      ?.select(['intake', 'intake-scan', 'scan', 'scan-split', 'split', `split-${bin}`, bin]);
  }

  sortAll(): void {
    while (this.queue().length) {
      this.sortNext();
    }
  }

  reset(): void {
    this.queue.set(QUEUE);
    this.counts.set(new Map());
    this.last.set('Nothing sorted yet');
    this.diagram().session()?.select([]);
  }
}
