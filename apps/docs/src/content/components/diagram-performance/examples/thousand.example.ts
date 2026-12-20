import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  signal,
  viewChild,
} from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type {
  DiagramConnectorInput,
  DiagramModelInput,
  DiagramNodeInput,
} from '@tectra-ng/diagram/model';

function grid(columns: number, rows: number): DiagramModelInput {
  const nodes: DiagramNodeInput[] = [];
  const connectors: DiagramConnectorInput[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const id = `n${row * columns + column}`;
      nodes.push({
        id,
        type: 'rectangle',
        bounds: { x: column * 160, y: row * 100, width: 110, height: 56 },
        labels: [
          { id: `${id}-label`, text: id, position: { x: 0, y: 0 }, layout: 'centered-inside' },
        ],
      });
      if (column > 0) {
        connectors.push({
          id: `h${id}`,
          type: 'straight',
          source: { kind: 'node', nodeId: `n${row * columns + column - 1}` },
          target: { kind: 'node', nodeId: id },
        });
      }
      if (row > 0) {
        connectors.push({
          id: `v${id}`,
          type: 'straight',
          source: { kind: 'node', nodeId: `n${(row - 1) * columns + column}` },
          target: { kind: 'node', nodeId: id },
        });
      }
    }
  }
  return { nodes, connectors };
}

@Component({
  selector: 'diagram-performance-thousand-example',
  imports: [TxDiagram, TxDiagramViewport],
  template: `
    <div class="layout">
      @if (model(); as value) {
        <tx-diagram [value]="value">
          <tx-diagram-viewport #viewport label="1,000 nodes" autoFit class="canvas" />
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
export default class DiagramPerformanceThousandExample {
  private readonly viewport = viewChild<TxDiagramViewport>('viewport');
  readonly model = signal<DiagramModelInput | null>(null);
  readonly status = computed(() => {
    const mounted = this.viewport()?.mountedCount();
    return mounted
      ? `1,000 nodes · 1,935 connectors · mounted ${mounted.nodes} nodes and ${mounted.connectors} connectors`
      : 'Building 1,000 nodes…';
  });

  constructor() {
    afterNextRender(() => this.model.set(grid(40, 25)));
  }
}
