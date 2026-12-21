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
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxProgressBar } from '@tectra-ng/ui/progress-bar';

interface Device {
  readonly name: string;
  readonly units: number;
  readonly watts: number;
}

const UNIT = 30;
const UNITS = 12;
const BUDGET = 2000;
const CATALOG: Device[] = [
  { name: 'Switch', units: 1, watts: 120 },
  { name: 'Server', units: 2, watts: 450 },
  { name: 'Storage', units: 4, watts: 600 },
  { name: 'Battery', units: 3, watts: 80 },
];

const RACK: DiagramModelInput = {
  nodes: [
    { id: 'rack', type: 'rack', bounds: { x: -24, y: -12, width: 328, height: UNITS * UNIT + 24 } },
    {
      id: 'switch-1',
      type: 'device',
      bounds: { x: 0, y: 0, width: 280, height: UNIT },
      data: { ...CATALOG[0] },
    },
    {
      id: 'server-1',
      type: 'device',
      bounds: { x: 0, y: 2 * UNIT, width: 280, height: 2 * UNIT },
      data: { ...CATALOG[1] },
    },
  ],
};

const slotOf = (node: DiagramNode) => Math.round(node.bounds.y / UNIT);
const devices = (model: DiagramModel | null) =>
  (model?.nodes ?? []).filter((node) => node.type === 'device');

function free(model: DiagramModel | null, units: number, ignore?: string): number[] {
  const used = new Set<number>();
  for (const node of devices(model)) {
    if (node.id !== ignore) {
      const size = Number(node.data?.['units'] ?? 1);
      for (let unit = 0; unit < size; unit += 1) {
        used.add(slotOf(node) + unit);
      }
    }
  }
  const starts: number[] = [];
  for (let start = 0; start + units <= UNITS; start += 1) {
    if (Array.from({ length: units }, (_, unit) => start + unit).every((unit) => !used.has(unit))) {
      starts.push(start);
    }
  }
  return starts;
}

@Component({
  selector: 'diagram-examples-rack-builder-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramNodeTemplate,
    TxDiagramCommand,
    TxDiagramOutput,
    TxButton,
    TxProgressBar,
  ],
  template: `
    <tx-diagram
      #diagram
      [value]="rack"
      [editingOptions]="editing"
      (commit)="revision.set($event.revision)"
    >
      <ng-template txDiagramNode="rack" let-node>
        <div class="rack"></div>
      </ng-template>
      <ng-template txDiagramNode="device" let-node>
        <div class="device" [attr.data-units]="node.data?.['units']">
          <strong>{{ node.data?.['name'] }}</strong>
          <span>{{ node.data?.['units'] }}U · {{ node.data?.['watts'] }} W</span>
        </div>
      </ng-template>
      <div class="layout">
        <div class="toolbar">
          @for (device of catalog; track device.name) {
            <button
              txButton
              size="small"
              severity="secondary"
              icon="plus"
              [label]="device.name + ' ' + device.units + 'U'"
              [disabled]="!fits(device)"
              (click)="add(device)"
            ></button>
          }
        </div>
        <div class="toolbar">
          <button
            txButton
            size="small"
            severity="secondary"
            label="Move up"
            [disabled]="!canMove(-1)"
            (click)="move(-1)"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            label="Move down"
            [disabled]="!canMove(1)"
            (click)="move(1)"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            label="Remove"
            [disabled]="!selected()"
            (click)="remove()"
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
        <tx-diagram-viewport label="Server rack" autoFit class="canvas" />
        <div class="power">
          <span
            >Power {{ watts() }} of {{ budget }} W · {{ usedUnits() }} of {{ units }}U used</span
          >
          <tx-progress-bar [value]="percent()" [showValue]="false" ariaLabel="Power budget" />
        </div>
        <tx-diagram-output [for]="diagram" filename="rack" [formats]="formats" />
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
    .rack {
      box-sizing: border-box;
      height: 100%;
      border: 2px solid var(--tx-diagram-node-stroke);
      border-radius: 10px;
      background: var(--tx-surface-ground, transparent);
    }
    .device {
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 100%;
      padding: 0 10px;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: 4px;
      background: var(--tx-surface-card);
      font-size: 11px;
    }
    .device span {
      color: var(--tx-text-muted);
    }
    .power {
      display: grid;
      gap: var(--tx-space-2);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExamplesRackBuilderExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private added = 0;
  readonly rack = RACK;
  readonly catalog = CATALOG;
  readonly budget = BUDGET;
  readonly units = UNITS;
  readonly formats = ['svg', 'png'] as const;
  readonly editing: DiagramEditingOptions = { constraints: new Map([['rack', { locked: true }]]) };
  readonly revision = signal(0);
  readonly model = computed(() => {
    this.revision();
    return this.diagram().model();
  });
  readonly watts = computed(() =>
    devices(this.model()).reduce((sum, node) => sum + Number(node.data?.['watts'] ?? 0), 0),
  );
  readonly usedUnits = computed(() =>
    devices(this.model()).reduce((sum, node) => sum + Number(node.data?.['units'] ?? 0), 0),
  );
  readonly percent = computed(() => Math.min(100, Math.round((this.watts() / BUDGET) * 100)));
  readonly selected = computed(() => {
    const id = this.diagram().interaction()?.selectedIds[0];
    return devices(this.model()).find((node) => node.id === id) ?? null;
  });

  fits(device: Device): boolean {
    return free(this.model(), device.units).length > 0 && this.watts() + device.watts <= BUDGET;
  }

  canMove(step: number): boolean {
    const node = this.selected();
    return (
      !!node &&
      free(this.model(), Number(node.data?.['units'] ?? 1), node.id).includes(slotOf(node) + step)
    );
  }

  add(device: Device): void {
    const store = this.diagram().activeStore();
    const model = store?.getSnapshot();
    const slot = free(model ?? null, device.units)[0];
    if (!store || !model || slot === undefined) {
      return;
    }
    this.added += 1;
    const id = `${device.name.toLowerCase()}-added-${this.added}`;
    store.transact({
      id: `add-${id}`,
      origin: { kind: 'user' },
      commands: [
        {
          kind: 'add',
          collection: 'nodes',
          record: {
            id,
            type: 'device',
            pageId: model.pages[0].id,
            layerId: model.layers[0].id,
            bounds: { x: 0, y: slot * UNIT, width: 280, height: device.units * UNIT },
            rotation: 0,
            ports: [],
            labels: [],
            data: { ...device },
          },
        },
      ],
    });
    this.diagram().session()?.select([id]);
  }

  move(step: number): void {
    const node = this.selected();
    if (node && this.canMove(step)) {
      this.diagram()
        .editor()
        ?.edit({ kind: 'move', delta: { x: 0, y: step * UNIT } }, [node.id]);
    }
  }

  remove(): void {
    const node = this.selected();
    if (node) {
      this.diagram().editor()?.edit({ kind: 'delete' }, [node.id]);
    }
  }
}
