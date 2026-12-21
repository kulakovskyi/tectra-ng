import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramNodeTemplate, TxDiagramViewport } from '@tectra-ng/diagram';
import { TxDiagramOutput } from '@tectra-ng/diagram/export';
import type {
  DiagramEditingOptions,
  DiagramModelInput,
  DiagramNode,
  DiagramNodeInput,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

interface Seat {
  readonly row: string;
  readonly number: number;
  readonly section: 'stalls' | 'balcony';
  readonly price: number;
  readonly taken: boolean;
}

const TAKEN = new Set(['A3', 'A4', 'C7', 'D2', 'F5', 'F6', 'G1', 'H8']);
const ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const MAX = 4;

function seats(): DiagramModelInput {
  const nodes: DiagramNodeInput[] = [
    {
      id: 'stage',
      type: 'rectangle',
      bounds: { x: 60, y: 0, width: 440, height: 48 },
      labels: [
        { id: 'stage-label', text: 'Stage', position: { x: 0, y: 0 }, layout: 'centered-inside' },
      ],
    },
  ];
  ROWS.forEach((row, index) => {
    const balcony = index >= 5;
    for (let number = 1; number <= 9; number += 1) {
      const id = `${row}${number}`;
      nodes.push({
        id,
        type: 'seat',
        bounds: {
          x: 40 + (number - 1) * 56 + (number > 4 ? 24 : 0),
          y: 96 + index * 52 + (balcony ? 40 : 0),
          width: 44,
          height: 40,
        },
        data: {
          row,
          number,
          section: balcony ? 'balcony' : 'stalls',
          price: balcony ? 24 : 38,
          taken: TAKEN.has(id),
        },
      });
    }
  });
  return { nodes };
}

@Component({
  selector: 'diagram-examples-seat-map-example',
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
    <tx-diagram #diagram [value]="hall" [editingOptions]="editing">
      <ng-template txDiagramNode="seat" let-node>
        @let seat = seatOf(node);
        <button
          type="button"
          class="seat"
          tabindex="-1"
          [class.taken]="seat.taken"
          [class.mine]="chosen().includes(node.id)"
          [disabled]="seat.taken"
          [attr.aria-label]="
            node.id + (seat.taken ? ', taken' : chosen().includes(node.id) ? ', chosen' : ', free')
          "
          (pointerdown)="$event.stopPropagation()"
          (click)="toggle(node.id)"
        >
          {{ node.id }}
        </button>
      </ng-template>
      <div class="layout">
        <div class="toolbar">
          <tx-select-button
            ariaLabel="Section"
            size="small"
            [options]="sections"
            [allowEmpty]="false"
            [ngModel]="section()"
            (ngModelChange)="show($event)"
          />
          <button
            txButton
            size="small"
            severity="secondary"
            label="Clear"
            [disabled]="!chosen().length"
            (click)="chosen.set([])"
          ></button>
        </div>
        <tx-diagram-viewport label="Seat map" autoFit class="canvas" />
        <p class="status" role="status">{{ summary() }}</p>
        <tx-diagram-output [for]="diagram" filename="seat-map" [formats]="formats" />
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
      height: 30rem;
    }
    .seat {
      width: 100%;
      height: 100%;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: 6px 6px 10px 10px;
      background: var(--tx-surface-card);
      color: var(--tx-text-primary);
      font: inherit;
      font-size: 12px;
      cursor: pointer;
    }
    .seat:hover:not(:disabled) {
      border-color: var(--tx-primary-base);
    }
    .taken {
      color: var(--tx-text-muted);
      text-decoration: line-through;
      cursor: default;
      opacity: 0.6;
    }
    .mine {
      border-color: var(--tx-primary-base);
      background: var(--tx-primary-base);
      color: var(--tx-primary-contrast);
    }
    .status {
      margin: 0;
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExamplesSeatMapExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  readonly hall = seats();
  readonly editing: DiagramEditingOptions = { readOnly: true };
  readonly formats = ['svg', 'png'] as const;
  readonly sections = [
    { label: 'Whole hall', value: 'all' },
    { label: 'Stalls', value: 'stalls' },
    { label: 'Balcony', value: 'balcony' },
  ];
  readonly section = signal('all');
  readonly chosen = signal<string[]>([]);
  readonly summary = computed(() => {
    const picked = this.chosen();
    if (!picked.length) {
      return `Pick up to ${MAX} seats.`;
    }
    const total = picked.reduce((sum, id) => sum + (ROWS.indexOf(id[0]) >= 5 ? 24 : 38), 0);
    return `${picked.join(', ')} · ${picked.length} of ${MAX} · total €${total}`;
  });

  seatOf(node: DiagramNode): Seat {
    return node.data as unknown as Seat;
  }

  toggle(id: string): void {
    this.chosen.update((picked) =>
      picked.includes(id)
        ? picked.filter((entry) => entry !== id)
        : picked.length < MAX
          ? [...picked, id]
          : picked,
    );
  }

  show(section: string): void {
    this.section.set(section);
    const ids =
      section === 'all'
        ? []
        : this.hall.nodes
            .filter((node) => node.data?.['section'] === section)
            .map((node) => node.id);
    this.diagram()
      .session()
      ?.fit(ids.length ? ids : undefined, 24);
  }
}
