import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  TxDiagram,
  TxDiagramCommand,
  TxDiagramNodeTemplate,
  TxDiagramViewport,
} from '@tectra-ng/diagram';
import { TxDiagramLayout, type DiagramLayoutOptions } from '@tectra-ng/diagram/layout';
import { type DiagramNode, type DiagramStore, createDiagramStore } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelect } from '@tectra-ng/ui/select';
import { TxTag } from '@tectra-ng/ui/tag';

interface Service {
  readonly kind: 'Edge' | 'Service' | 'Data' | 'Messaging' | 'Worker';
  readonly name: string;
}

const services: [string, Service][] = [
  ['gateway', { kind: 'Edge', name: 'API gateway' }],
  ['web', { kind: 'Edge', name: 'Web app' }],
  ['auth', { kind: 'Service', name: 'Auth' }],
  ['orders', { kind: 'Service', name: 'Orders' }],
  ['catalog', { kind: 'Service', name: 'Catalog' }],
  ['billing', { kind: 'Service', name: 'Billing' }],
  ['search', { kind: 'Service', name: 'Search' }],
  ['bus', { kind: 'Messaging', name: 'Event bus' }],
  ['mailer', { kind: 'Worker', name: 'Mailer' }],
  ['indexer', { kind: 'Worker', name: 'Indexer' }],
  ['primary', { kind: 'Data', name: 'Primary store' }],
  ['cache', { kind: 'Data', name: 'Cache' }],
];

const calls: [string, string][] = [
  ['web', 'gateway'],
  ['gateway', 'auth'],
  ['gateway', 'orders'],
  ['gateway', 'catalog'],
  ['gateway', 'search'],
  ['orders', 'billing'],
  ['orders', 'bus'],
  ['orders', 'primary'],
  ['catalog', 'primary'],
  ['catalog', 'cache'],
  ['bus', 'mailer'],
  ['bus', 'indexer'],
  ['indexer', 'search'],
];

const PLACES: Record<string, { x: number; y: number }> = {
  web: { x: 345, y: 0 },
  gateway: { x: 345, y: 130 },
  auth: { x: 0, y: 260 },
  orders: { x: 230, y: 260 },
  catalog: { x: 460, y: 260 },
  search: { x: 690, y: 260 },
  billing: { x: 0, y: 390 },
  bus: { x: 230, y: 390 },
  primary: { x: 460, y: 390 },
  cache: { x: 690, y: 390 },
  mailer: { x: 115, y: 520 },
  indexer: { x: 575, y: 520 },
};

function createSystem(): DiagramStore {
  const created = createDiagramStore({
    nodes: services.map(([id, service]) => ({
      id,
      type: 'service',
      bounds: { ...PLACES[id], width: 190, height: 76 },
      data: { ...service },
    })),
    connectors: calls.map(([source, target]) => ({
      id: `${source}-${target}`,
      type: 'orthogonal' as const,
      cornerRadius: 10,
      source: { kind: 'node' as const, nodeId: source },
      target: { kind: 'node' as const, nodeId: target },
      targetDecorator: { kind: 'arrow' as const, size: 8 },
    })),
  });
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  return created.value;
}

function dependents(id: string): Set<string> {
  const found = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const [source, target] of calls) {
      if (found.has(target) && !found.has(source)) {
        found.add(source);
        grew = true;
      }
    }
  }
  return found;
}

@Component({
  selector: 'diagram-showcase-system-architecture-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramNodeTemplate,
    TxDiagramCommand,
    TxDiagramLayout,
    TxButton,
    TxSelect,
    TxTag,
    FormsModule,
  ],
  template: `
    <tx-diagram
      #diagram
      [store]="store"
      [txDiagramLayout]="layoutOptions"
      #layout="txDiagramLayout"
    >
      <ng-template txDiagramNode="service" let-node>
        @let service = serviceOf(node);
        <div class="card" [class.dim]="dimmed(node.id)" [class.hit]="highlight() === node.id">
          <tx-tag size="small" severity="secondary" [value]="service.kind" />
          <strong>{{ service.name }}</strong>
          <span class="meta">{{ dependencyCount(node.id) }}</span>
        </div>
      </ng-template>
      <div class="layout">
        <div class="toolbar">
          <button
            txButton
            size="small"
            label="Auto arrange"
            [loading]="layout.running()"
            (click)="arrange()"
          ></button>
          <tx-select
            size="small"
            ariaLabel="Highlight dependents of"
            placeholder="Highlight dependents of…"
            [options]="directory"
            [ngModel]="highlight()"
            (ngModelChange)="trace($event)"
          />
          <button
            txButton
            size="small"
            severity="secondary"
            label="Clear highlight"
            [disabled]="!highlight()"
            (click)="trace(null)"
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
        <tx-diagram-viewport label="System architecture" autoFit class="canvas" />
        <p class="status" role="status">{{ status() }}</p>
      </div>
    </tx-diagram>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--tx-space-2);
    }
    .toolbar tx-select {
      width: 15rem;
    }
    .layout {
      display: grid;
      gap: var(--tx-space-3);
    }
    .canvas {
      height: 36rem;
    }
    .card {
      box-sizing: border-box;
      display: grid;
      gap: 2px;
      align-content: center;
      justify-items: start;
      height: 100%;
      padding: 8px 12px;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: var(--tx-diagram-node-card-radius);
      background: var(--tx-surface-card);
      transition: opacity var(--tx-motion-duration-fast, 120ms);
    }
    .meta {
      color: var(--tx-text-muted);
      font-size: 12px;
    }
    .dim {
      opacity: 0.35;
    }
    .hit {
      border-color: var(--tx-primary-base);
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramShowcaseSystemArchitectureExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private readonly layout = viewChild.required<TxDiagramLayout>('layout');
  readonly store = createSystem();
  readonly layoutOptions: DiagramLayoutOptions = { direction: 'down' };
  readonly directory = services.map(([id, service]) => ({ label: service.name, value: id }));
  readonly highlight = signal<string | null>(null);
  readonly affected = computed(() => {
    const id = this.highlight();
    return id ? dependents(id) : null;
  });
  readonly status = computed(() => {
    const affected = this.affected();
    const name = services.find(([id]) => id === this.highlight())?.[1].name;
    return affected
      ? `${affected.size - 1} services depend on ${name}, directly or through others.`
      : `${services.length} services · ${calls.length} calls`;
  });

  serviceOf(node: DiagramNode): Service {
    return node.data as unknown as Service;
  }

  dependencyCount(id: string): string {
    const count = calls.filter(([source]) => source === id).length;
    return count === 1 ? '1 dependency' : `${count} dependencies`;
  }

  dimmed(id: string): boolean {
    const affected = this.affected();
    return !!affected && !affected.has(id);
  }

  trace(id: string | null): void {
    this.highlight.set(id);
    const affected = this.affected();
    if (affected) {
      this.diagram()
        .session()
        ?.fit([...affected], 48);
    }
  }

  async arrange(): Promise<void> {
    const state = await this.layout().run();
    if (state?.status === 'committed') {
      this.diagram().session()?.fit();
    }
  }
}
