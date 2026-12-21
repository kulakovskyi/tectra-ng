import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramCommand, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  TxDiagramLayout,
  type DiagramLayoutOptions,
  forceDiagramLayout,
} from '@tectra-ng/diagram/layout';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

const services = [
  'Gateway',
  'Catalog',
  'Orders',
  'Payments',
  'Search',
  'Users',
  'Metrics',
  'Batch',
];
const links: [string, string][] = [
  ['Gateway', 'Catalog'],
  ['Gateway', 'Orders'],
  ['Gateway', 'Users'],
  ['Gateway', 'Search'],
  ['Catalog', 'Orders'],
  ['Orders', 'Payments'],
  ['Payments', 'Catalog'],
  ['Search', 'Catalog'],
  ['Metrics', 'Batch'],
];

const START = [
  { x: 0, y: 60 },
  { x: 520, y: 0 },
  { x: 260, y: 170 },
  { x: 620, y: 230 },
  { x: 100, y: 250 },
  { x: 360, y: 20 },
  { x: 760, y: 110 },
  { x: 900, y: 10 },
];

const MODEL: DiagramModelInput = {
  nodes: services.map((name, index) => ({
    id: name.toLowerCase(),
    type: 'ellipse',
    bounds: { ...START[index], width: 112, height: 48 },
    labels: [
      {
        id: `${name.toLowerCase()}-label`,
        text: name,
        position: { x: 0, y: 0 },
        layout: 'centered-inside',
      },
    ],
  })),
  connectors: links.map(([source, target]) => ({
    id: `${source}-${target}`.toLowerCase(),
    type: 'straight' as const,
    source: { kind: 'node' as const, nodeId: source.toLowerCase() },
    target: { kind: 'node' as const, nodeId: target.toLowerCase() },
  })),
};

@Component({
  selector: 'diagram-layout-force-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramCommand,
    TxDiagramLayout,
    TxButton,
    TxToggleSwitch,
    FormsModule,
  ],
  template: `
    <tx-diagram
      #diagram
      [value]="model"
      [txDiagramLayout]="options()"
      [provider]="force"
      #layout="txDiagramLayout"
    >
      <div class="layout">
        <div class="flex">
          <button
            txButton
            size="small"
            icon="sitemap"
            label="Run layout"
            [disabled]="layout.running()"
            (click)="arrange()"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            label="Next seed"
            (click)="nextSeed()"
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
          <tx-toggle-switch size="small" label="Use current positions" [(ngModel)]="incremental" />
          <tx-toggle-switch size="small" label="Pin Gateway" [(ngModel)]="pinned" />
        </div>
        <tx-diagram-viewport label="Service network" autoFit class="canvas" />
        <p class="status" role="status">
          Seed {{ seed() }} ·
          {{
            layout.state().diagnostics[0]?.message ??
              (layout.state().status === 'idle'
                ? 'not run yet'
                : layout.state().status === 'noop'
                  ? 'already in place'
                  : 'arranged')
          }}
        </p>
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
export default class DiagramLayoutForceExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private readonly layout = viewChild.required<TxDiagramLayout>('layout');
  readonly model = MODEL;
  readonly force = forceDiagramLayout;
  readonly seed = signal(1);
  readonly incremental = signal(false);
  readonly pinned = signal(false);
  readonly options = computed<DiagramLayoutOptions>(() => ({
    force: { seed: this.seed() },
    ...(this.incremental() ? { incremental: true } : {}),
    ...(this.pinned() ? { pinnedIds: ['gateway'] } : {}),
  }));

  nextSeed(): void {
    this.seed.set((this.seed() + 1) >>> 0);
  }

  async arrange(): Promise<void> {
    const state = await this.layout().run();
    if (state?.status === 'committed' && !this.pinned()) {
      this.diagram().session()?.fit();
    }
  }
}
