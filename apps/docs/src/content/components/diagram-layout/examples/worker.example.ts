import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  TxDiagramLayout,
  type DiagramLayoutWorkerMetrics,
  createDiagramLayoutWorkerExecutor,
  executeDiagramLayout,
  layeredDiagramLayout,
} from '@tectra-ng/diagram/layout';
import type {
  DiagramConnectorInput,
  DiagramModelInput,
  DiagramNodeInput,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

function network(size: number): DiagramModelInput {
  const nodes: DiagramNodeInput[] = [];
  const connectors: DiagramConnectorInput[] = [];
  for (let index = 0; index < size; index += 1) {
    nodes.push({
      id: `n${index}`,
      type: 'rectangle',
      bounds: { x: (index * 37) % 900, y: (index * 53) % 700, width: 72, height: 32 },
    });
    if (index > 0) {
      const parent = Math.floor((index - 1) / 3);
      connectors.push({
        id: `c${index}`,
        type: 'straight',
        source: { kind: 'node', nodeId: `n${parent}` },
        target: { kind: 'node', nodeId: `n${index}` },
      });
    }
  }
  return { nodes, connectors };
}

@Component({
  selector: 'diagram-layout-worker-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramLayout, TxButton, TxToggleSwitch, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-toggle-switch size="small" label="Simulate a broken worker" [(ngModel)]="broken" />
        <tx-toggle-switch
          size="small"
          label="Fall back to the main thread"
          [(ngModel)]="fallback"
        />
      </div>
      <tx-diagram
        #diagram
        [value]="model"
        [txDiagramLayout]="{ direction: 'right' }"
        [provider]="layered"
        [executor]="executor()"
        #layout="txDiagramLayout"
      >
        <div class="flex">
          <button
            txButton
            size="small"
            icon="sitemap"
            label="Run in a worker"
            [disabled]="layout.running()"
            (click)="arrange()"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            label="Scatter"
            [disabled]="layout.running()"
            (click)="scatter()"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            label="Cancel"
            [disabled]="!layout.running()"
            (click)="layout.cancel()"
          ></button>
        </div>
        <tx-diagram-viewport label="600 nodes" autoFit class="canvas" />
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
      margin-top: var(--tx-space-3);
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramLayoutWorkerExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private readonly layout = viewChild.required<TxDiagramLayout>('layout');
  readonly model = network(600);
  readonly layered = layeredDiagramLayout;
  readonly broken = signal(false);
  readonly fallback = signal(true);
  readonly metrics = signal<DiagramLayoutWorkerMetrics | null>(null);
  private scatters = 0;
  readonly executor = computed(() =>
    createDiagramLayoutWorkerExecutor({
      createWorker: () => {
        if (this.broken()) {
          throw new Error('The worker script could not load.');
        }
        return new Worker(new URL('./layout.worker', import.meta.url), { type: 'module' });
      },
      ...(this.fallback() ? { fallback: executeDiagramLayout } : {}),
      metrics: (metrics) => this.metrics.set(metrics),
    }),
  );
  readonly status = computed(() => {
    const state = this.layout().state();
    const metrics = this.metrics();
    if (state.status === 'running') {
      return 'Arranging 600 nodes…';
    }
    if (state.status === 'committed' && metrics) {
      return metrics.mode === 'worker'
        ? `Arranged in a worker: ${metrics.computeMs} ms of work, ${metrics.transportMs} ms of transfer.`
        : `The worker failed; the main thread arranged it in ${metrics.computeMs} ms.`;
    }
    return (
      state.diagnostics[0]?.message ??
      (state.status === 'noop'
        ? 'Everything is already in place — scatter the nodes first.'
        : 'Run the layout.')
    );
  });

  scatter(): void {
    const store = this.diagram().activeStore();
    if (!store) {
      return;
    }
    this.scatters += 1;
    store.transact({
      id: `scatter-${this.scatters}`,
      origin: { kind: 'user' },
      commands: store.getOrder('nodes').map((id, index) => {
        const bounds = store.getRecord('nodes', id)?.bounds ?? {
          x: 0,
          y: 0,
          width: 72,
          height: 32,
        };
        return {
          kind: 'update' as const,
          collection: 'nodes' as const,
          id,
          changes: {
            bounds: {
              ...bounds,
              x: ((index + this.scatters) * 61) % 900,
              y: ((index * 7 + this.scatters) * 29) % 700,
            },
          },
        };
      }),
    });
    this.diagram().session()?.fit();
  }

  async arrange(): Promise<void> {
    this.metrics.set(null);
    const state = await this.layout().run();
    if (state?.status === 'committed') {
      this.diagram().session()?.fit();
    }
  }
}
