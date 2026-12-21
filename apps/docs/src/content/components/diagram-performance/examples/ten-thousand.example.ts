import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type {
  DiagramConnectorInput,
  DiagramModelInput,
  DiagramNodeInput,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxInputNumber } from '@tectra-ng/ui/input-number';

function city(size: number): DiagramModelInput {
  const nodes: DiagramNodeInput[] = [];
  const connectors: DiagramConnectorInput[] = [];
  for (let index = 0; index < size * size; index += 1) {
    const row = Math.floor(index / size);
    const column = index % size;
    nodes.push({
      id: `n${index}`,
      type: 'rectangle',
      bounds: { x: column * 150, y: row * 90, width: 100, height: 50 },
      data: { title: `Node ${index}` },
    });
    if (column > 0) {
      connectors.push({
        id: `h${index}`,
        type: 'straight',
        source: { kind: 'node', nodeId: `n${index - 1}` },
        target: { kind: 'node', nodeId: `n${index}` },
      });
    }
    if (row > 0) {
      connectors.push({
        id: `v${index}`,
        type: 'straight',
        source: { kind: 'node', nodeId: `n${index - size}` },
        target: { kind: 'node', nodeId: `n${index}` },
      });
    }
  }
  for (let index = 0; connectors.length < 20000; index += 1) {
    const from = (index * 37) % (size * size);
    const to = (from + size + 1) % (size * size);
    connectors.push({
      id: `d${index}`,
      type: 'straight',
      source: { kind: 'node', nodeId: `n${from}` },
      target: { kind: 'node', nodeId: `n${to}` },
    });
  }
  return { nodes, connectors };
}

@Component({
  selector: 'diagram-performance-ten-thousand-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton, TxInputNumber, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-input-number
          size="small"
          ariaLabel="Node number"
          [min]="0"
          [max]="9999"
          [useGrouping]="false"
          [(ngModel)]="target"
        />
        <button
          txButton
          size="small"
          icon="search"
          label="Reveal"
          [disabled]="!model()"
          (click)="reveal()"
        ></button>
      </div>
      @if (model(); as value) {
        <tx-diagram #diagram [value]="value">
          <tx-diagram-viewport #viewport label="10,000 nodes" autoFit class="canvas" />
        </tx-diagram>
      } @else {
        <div class="canvas placeholder"></div>
      }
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
    .placeholder {
      border-radius: var(--tx-radius-md);
      background: var(--tx-surface-50);
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramPerformanceTenThousandExample {
  private readonly diagram = viewChild<TxDiagram>('diagram');
  private readonly viewport = viewChild<TxDiagramViewport>('viewport');
  readonly model = signal<DiagramModelInput | null>(null);
  readonly target = signal<number | null>(9876);
  readonly status = computed(() => {
    const mounted = this.viewport()?.mountedCount();
    const selected = this.diagram()?.interaction()?.selectedIds[0];
    return mounted
      ? `10,000 nodes · 20,000 connectors · mounted ${mounted.nodes} / ${mounted.connectors}${selected ? ` · selected ${selected}` : ''}`
      : 'Building 10,000 nodes…';
  });

  constructor() {
    afterNextRender(() => setTimeout(() => this.model.set(city(100))));
  }

  reveal(): void {
    const session = this.diagram()?.session();
    const target = this.target();
    if (!session || target === null) {
      return;
    }
    const id = `n${target}`;
    session.zoomAt(1);
    session.select([id]);
    session.focus(id);
    session.reveal(id);
  }
}
