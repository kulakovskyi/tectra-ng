import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  type DiagramConnectorType,
  type DiagramHit,
  type DiagramScene,
  type DiagramStore,
  DiagramSceneCache,
  createDiagramStore,
  diagramPathData,
  diagramShapePolygon,
  transformDiagramPoint,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';
import { TxTag } from '@tectra-ng/ui/tag';

function createStore(): DiagramStore {
  const result = createDiagramStore({
    nodes: [
      {
        id: 'request',
        type: 'rectangle',
        bounds: { x: 20, y: 40, width: 140, height: 70 },
        ports: [
          { id: 'request-out', position: { x: 1, y: 0.5 }, mode: 'dynamic', direction: 'output' },
        ],
      },
      { id: 'check', type: 'diamond', bounds: { x: 260, y: 20, width: 120, height: 110 } },
      { id: 'done', type: 'ellipse', bounds: { x: 470, y: 150, width: 130, height: 70 } },
    ],
    connectors: [
      {
        id: 'to-check',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'request', portId: 'request-out' },
        target: { kind: 'node', nodeId: 'check' },
      },
      {
        id: 'to-done',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'check' },
        target: { kind: 'node', nodeId: 'done' },
      },
    ],
  });
  if (!result.ok) {
    throw new Error(result.diagnostics[0].message);
  }
  return result.value;
}

@Component({
  selector: 'diagram-model-scene-example',
  imports: [TxButton, TxSelectButton, TxTag],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-select-button
          ariaLabel="Connector type"
          size="small"
          [options]="types"
          [allowEmpty]="false"
          [value]="type()"
          (valueChange)="setType($event)"
        />
        <button
          txButton
          label="Rotate check"
          icon="refresh"
          size="small"
          severity="secondary"
          (click)="rotate()"
        ></button>
        @if (hit(); as current) {
          <tx-tag severity="info" [value]="current.kind + ': ' + current.id" />
        } @else {
          <tx-tag severity="secondary" value="Nothing under the probe" />
        }
      </div>
      <svg
        class="canvas"
        viewBox="0 0 620 240"
        role="group"
        tabindex="0"
        aria-label="Scene of three nodes and two connectors. Click, or move the probe with the arrow keys."
        (click)="pick($event)"
        (keydown)="move($event)"
      >
        @for (line of lines(); track line.id) {
          <path class="line" [class.picked]="hit()?.id === line.id" [attr.d]="line.d" />
        }
        @for (shape of shapes(); track shape.id) {
          <polygon
            class="shape"
            [class.picked]="hit()?.id === shape.id"
            [attr.points]="shape.points"
          />
          <text class="label" [attr.x]="shape.centre.x" [attr.y]="shape.centre.y">
            {{ shape.id }}
          </text>
        }
        <circle class="probe" r="5" [attr.cx]="probe().x" [attr.cy]="probe().y" />
      </svg>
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
      width: 100%;
      max-width: 620px;
      cursor: pointer;
    }
    .shape {
      fill: var(--tx-surface-card);
      stroke: var(--tx-surface-border);
      stroke-width: 1.5;
    }
    .line {
      fill: none;
      stroke: var(--tx-text-muted);
      stroke-width: 2;
    }
    .picked {
      stroke: var(--tx-primary-base);
    }
    .canvas:focus-visible {
      outline: 2px solid var(--tx-primary-base);
      outline-offset: 2px;
    }
    .probe {
      fill: var(--tx-primary-base);
      pointer-events: none;
    }
    .label {
      fill: var(--tx-text-primary);
      font-size: 13px;
      text-anchor: middle;
      dominant-baseline: middle;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramModelSceneExample {
  private readonly store = createStore();
  private readonly cache = new DiagramSceneCache(this.store, 'page');
  private readonly scene = signal<DiagramScene>(this.cache.scene);
  private sequence = 0;

  readonly types = [
    { label: 'Straight', value: 'straight' },
    { label: 'Polyline', value: 'polyline' },
    { label: 'Orthogonal', value: 'orthogonal' },
    { label: 'Bézier', value: 'bezier' },
  ];
  readonly type = signal<DiagramConnectorType>('orthogonal');
  readonly probe = signal({ x: 310, y: 120 });
  readonly hit = signal<DiagramHit | null>(this.cache.pick(this.probe(), 6));
  readonly shapes = computed(() =>
    [...this.scene().nodes.values()].map((node) => {
      const box = node.localBounds;
      const points = diagramShapePolygon(node.shape, box.width, box.height, box.x, box.y)
        .map((point) => transformDiagramPoint(node.transform, point))
        .map((point) => `${point.x},${point.y}`)
        .join(' ');
      const centre = transformDiagramPoint(node.transform, {
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
      });
      return { id: node.id, points, centre };
    }),
  );
  readonly lines = computed(() =>
    [...this.scene().connectors.values()].map((connector) => ({
      id: connector.id,
      d: diagramPathData(connector.path),
    })),
  );

  constructor() {
    const stop = this.cache.subscribe((scene) => this.scene.set(scene));
    inject(DestroyRef).onDestroy(() => {
      stop();
      this.cache.dispose();
      this.store.dispose();
    });
  }

  setType(type: unknown): void {
    this.type.set(type as DiagramConnectorType);
    this.edit(
      this.store.getOrder('connectors').map((id) => ({
        kind: 'update' as const,
        collection: 'connectors' as const,
        id,
        changes: { type: type as DiagramConnectorType },
      })),
    );
  }

  rotate(): void {
    const check = this.store.getRecord('nodes', 'check');
    if (check) {
      this.edit([
        {
          kind: 'update',
          collection: 'nodes',
          id: 'check',
          changes: { rotation: (check.rotation + 15) % 360 },
        },
      ]);
    }
  }

  pick(event: MouseEvent): void {
    const svg = event.currentTarget as SVGSVGElement;
    const rect = svg.getBoundingClientRect();
    const scale = 620 / rect.width;
    this.probeAt({ x: (event.clientX - rect.left) * scale, y: (event.clientY - rect.top) * scale });
  }

  move(event: KeyboardEvent): void {
    const steps: Record<string, { x: number; y: number }> = {
      ArrowLeft: { x: -10, y: 0 },
      ArrowRight: { x: 10, y: 0 },
      ArrowUp: { x: 0, y: -10 },
      ArrowDown: { x: 0, y: 10 },
    };
    const step = steps[event.key];
    if (step) {
      event.preventDefault();
      const { x, y } = this.probe();
      this.probeAt({
        x: Math.min(620, Math.max(0, x + step.x)),
        y: Math.min(240, Math.max(0, y + step.y)),
      });
    }
  }

  private probeAt(point: { x: number; y: number }): void {
    this.probe.set(point);
    this.hit.set(this.cache.pick(point, 6));
  }

  private edit(commands: Parameters<DiagramStore['transact']>[0]['commands']): void {
    this.sequence += 1;
    this.store.transact({ id: `scene-${this.sequence}`, origin: { kind: 'user' }, commands });
  }
}
