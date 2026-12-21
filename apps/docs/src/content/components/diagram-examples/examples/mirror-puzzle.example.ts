import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import {
  TxDiagram,
  TxDiagramCommand,
  TxDiagramNodeTemplate,
  TxDiagramViewport,
} from '@tectra-ng/diagram';
import { TxDiagramOutput } from '@tectra-ng/diagram/export';
import type {
  DiagramEditingOptions,
  DiagramModel,
  DiagramModelInput,
  DiagramNode,
  DiagramPoint,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';

type Tilt = 'slash' | 'backslash';

const CELL = 64;
const COLUMNS = 6;
const ROWS = 6;
const LAMP = { column: 0, row: 0 };
const SENSOR = { column: 1, row: 5 };
const START: Record<string, [number, number, Tilt]> = {
  a: [3, 0, 'slash'],
  b: [3, 3, 'backslash'],
  c: [1, 3, 'backslash'],
};

const center = (column: number, row: number): DiagramPoint => ({
  x: column * CELL + CELL / 2,
  y: row * CELL + CELL / 2,
});

interface Beam {
  readonly points: DiagramPoint[];
  readonly solved: boolean;
}

function trace(mirrors: ReadonlyMap<string, Tilt>): Beam {
  let column = LAMP.column;
  let row = LAMP.row;
  let dx = 1;
  let dy = 0;
  const points = [center(column, row)];
  for (let step = 0; step < 40; step += 1) {
    column += dx;
    row += dy;
    if (column < 0 || row < 0 || column >= COLUMNS || row >= ROWS) {
      points.push({
        x: Math.min(Math.max(column, -0.5), COLUMNS - 0.5) * CELL + CELL / 2,
        y: Math.min(Math.max(row, -0.5), ROWS - 0.5) * CELL + CELL / 2,
      });
      return { points, solved: false };
    }
    if (column === SENSOR.column && row === SENSOR.row) {
      points.push(center(column, row));
      return { points, solved: true };
    }
    const tilt = mirrors.get(`${column}:${row}`);
    if (tilt) {
      points.push(center(column, row));
      [dx, dy] = tilt === 'slash' ? [-dy, -dx] : [dy, dx];
    }
  }
  return { points, solved: false };
}

function tilts(model: DiagramModel | null): Map<string, Tilt> {
  const map = new Map<string, Tilt>();
  for (const node of model?.nodes ?? []) {
    if (node.type === 'mirror') {
      map.set(
        `${Math.floor(node.bounds.x / CELL)}:${Math.floor(node.bounds.y / CELL)}`,
        node.data?.['tilt'] as Tilt,
      );
    }
  }
  return map;
}

function level(): DiagramModelInput {
  const mirrors = new Map(
    Object.values(START).map(([column, row, tilt]) => [`${column}:${row}`, tilt]),
  );
  const beam = trace(mirrors);
  return {
    layers: [
      { id: 'board-layer', name: 'Board' },
      { id: 'pieces', name: 'Pieces' },
    ],
    nodes: [
      {
        id: 'board',
        type: 'rectangle',
        layerId: 'board-layer',
        bounds: { x: 0, y: 0, width: COLUMNS * CELL, height: ROWS * CELL },
      },
      {
        id: 'lamp',
        layerId: 'pieces',
        type: 'piece',
        bounds: { x: 8, y: 8, width: CELL - 16, height: CELL - 16 },
        data: { label: 'Lamp' },
      },
      {
        id: 'sensor',
        layerId: 'pieces',
        type: 'piece',
        bounds: {
          x: SENSOR.column * CELL + 8,
          y: SENSOR.row * CELL + 8,
          width: CELL - 16,
          height: CELL - 16,
        },
        data: { label: 'Sensor' },
      },
      ...Object.entries(START).map(([id, [column, row, tilt]]) => ({
        id,
        type: 'mirror',
        layerId: 'pieces',
        bounds: { x: column * CELL + 4, y: row * CELL + 4, width: CELL - 8, height: CELL - 8 },
        data: { tilt, name: id.toUpperCase() },
      })),
    ],
    connectors: [
      {
        id: 'beam',
        layerId: 'pieces',
        type: 'polyline',
        source: { kind: 'point', point: beam.points[0] },
        target: { kind: 'point', point: beam.points[beam.points.length - 1] },
        waypoints: beam.points.slice(1, -1),
        strokeDash: [6, 4],
      },
    ],
  };
}

@Component({
  selector: 'diagram-examples-mirror-puzzle-example',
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
      [value]="board"
      [editingOptions]="editing"
      (commit)="revision.set($event.revision)"
    >
      <ng-template txDiagramNode="piece" let-node>
        <span class="piece" [class.lit]="node.id === 'sensor' && solved()">{{
          node.data?.['label']
        }}</span>
      </ng-template>
      <ng-template txDiagramNode="mirror" let-node>
        <button
          type="button"
          class="mirror"
          tabindex="-1"
          [attr.data-tilt]="node.data?.['tilt']"
          [attr.aria-label]="'Turn mirror ' + node.data?.['name']"
          (pointerdown)="$event.stopPropagation()"
          (click)="turn(node)"
        >
          <span class="glass"></span>
          <span class="name">{{ node.data?.['name'] }}</span>
        </button>
      </ng-template>
      <div class="layout">
        <div class="toolbar">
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
            label="Restart"
            (click)="restart()"
          ></button>
          <span class="status" role="status">{{
            solved() ? 'Solved — the sensor is lit.' : turns() + ' turns · reach the sensor'
          }}</span>
        </div>
        <tx-diagram-viewport label="Mirror puzzle" autoFit class="canvas" />
        <tx-diagram-output [for]="diagram" filename="mirror-puzzle" [formats]="formats" />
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
    }
    .canvas {
      height: 26rem;
    }
    .piece {
      display: grid;
      place-items: center;
      height: 100%;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: 50%;
      background: var(--tx-surface-card);
      font-size: 11px;
    }
    .lit {
      border-color: var(--tx-success-base, var(--tx-primary-base));
      box-shadow: 0 0 0 4px var(--tx-primary-soft, transparent);
    }
    .mirror {
      position: relative;
      width: 100%;
      height: 100%;
      border: 1px dashed var(--tx-diagram-node-stroke);
      border-radius: 8px;
      background: transparent;
      cursor: pointer;
    }
    .glass {
      position: absolute;
      top: 50%;
      left: 10%;
      width: 80%;
      height: 4px;
      border-radius: 2px;
      background: var(--tx-primary-base);
      transform: rotate(-45deg);
      transition: transform var(--tx-motion-duration-fast, 120ms);
    }
    .mirror[data-tilt='backslash'] .glass {
      transform: rotate(45deg);
    }
    .name {
      position: absolute;
      top: 2px;
      left: 4px;
      color: var(--tx-text-muted);
      font-size: 10px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExamplesMirrorPuzzleExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private edits = 0;
  readonly board = level();
  readonly editing: DiagramEditingOptions = { readOnly: true };
  readonly formats = ['svg', 'png'] as const;
  readonly revision = signal(0);
  readonly turns = signal(0);
  readonly solved = computed(() => {
    this.revision();
    return trace(tilts(this.diagram().model())).solved;
  });

  turn(node: DiagramNode): void {
    const store = this.diagram().activeStore();
    const model = this.diagram().model();
    if (!store || !model || this.solved()) {
      return;
    }
    const tilt: Tilt = node.data?.['tilt'] === 'slash' ? 'backslash' : 'slash';
    const mirrors = tilts(model);
    mirrors.set(`${Math.floor(node.bounds.x / CELL)}:${Math.floor(node.bounds.y / CELL)}`, tilt);
    const beam = trace(mirrors);
    this.edits += 1;
    this.turns.update((count) => count + 1);
    store.transact({
      id: `turn-${this.edits}`,
      origin: { kind: 'user' },
      commands: [
        {
          kind: 'update',
          collection: 'nodes',
          id: node.id,
          changes: { data: { ...node.data, tilt } },
        },
        {
          kind: 'update',
          collection: 'connectors',
          id: 'beam',
          changes: {
            source: { kind: 'point', point: beam.points[0] },
            target: { kind: 'point', point: beam.points[beam.points.length - 1] },
            waypoints: beam.points.slice(1, -1),
          },
        },
      ],
    });
  }

  restart(): void {
    const store = this.diagram().activeStore();
    const fresh = level();
    if (!store) {
      return;
    }
    this.edits += 1;
    this.turns.set(0);
    store.transact({
      id: `restart-${this.edits}`,
      origin: { kind: 'user' },
      commands: [
        ...Object.entries(START).map(([id, [, , tilt]]) => ({
          kind: 'update' as const,
          collection: 'nodes' as const,
          id,
          changes: { data: { tilt, name: id.toUpperCase() } },
        })),
        {
          kind: 'update' as const,
          collection: 'connectors' as const,
          id: 'beam',
          changes: {
            source: fresh.connectors?.[0].source,
            target: fresh.connectors?.[0].target,
            waypoints: fresh.connectors?.[0].waypoints,
          },
        },
      ],
    });
  }
}
