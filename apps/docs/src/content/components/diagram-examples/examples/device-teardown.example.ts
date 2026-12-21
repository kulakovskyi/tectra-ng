import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  TxDiagram,
  TxDiagramCommand,
  TxDiagramNodeTemplate,
  TxDiagramViewport,
} from '@tectra-ng/diagram';
import { TxDiagramOutput } from '@tectra-ng/diagram/export';
import type { DiagramModelInput, DiagramNode } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

interface Part {
  readonly name: string;
  readonly grams: number;
  readonly note: string;
  readonly inner: boolean;
}

const PARTS: [string, Part][] = [
  [
    'glass',
    {
      name: 'Cover glass',
      grams: 18,
      note: 'Bonded to the display with a thin adhesive frame.',
      inner: false,
    },
  ],
  [
    'display',
    { name: 'Display', grams: 24, note: 'Connects to the board with one flex cable.', inner: true },
  ],
  [
    'frame',
    { name: 'Mid frame', grams: 31, note: 'Carries the antennas and the buttons.', inner: false },
  ],
  [
    'board',
    {
      name: 'Logic board',
      grams: 12,
      note: 'Processor, memory and radios on one side.',
      inner: true,
    },
  ],
  ['battery', { name: 'Battery', grams: 46, note: 'Held by two pull tabs, no glue.', inner: true }],
  [
    'back',
    { name: 'Back panel', grams: 22, note: 'Four screws along the bottom edge.', inner: false },
  ],
];

const WIDTH = 150;
const HEIGHT = 230;
const assembled = (index: number) => ({ x: index * 8, y: index * 8 });
const exploded = (index: number) => ({ x: index * (WIDTH + 30), y: (index % 2) * 30 });

const DEVICE: DiagramModelInput = {
  nodes: PARTS.map(([id, part], index) => ({
    id,
    type: 'part',
    bounds: { ...exploded(index), width: WIDTH, height: HEIGHT },
    data: { ...part },
  })),
};

@Component({
  selector: 'diagram-examples-device-teardown-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramNodeTemplate,
    TxDiagramCommand,
    TxDiagramOutput,
    TxButton,
    TxToggleSwitch,
    FormsModule,
  ],
  template: `
    <tx-diagram #diagram [value]="device" (commit)="revision.set($event.revision)">
      <ng-template txDiagramNode="part" let-node>
        @let part = partOf(node);
        <div class="part" [class.hidden]="shellOnly() && part.inner" [attr.data-part]="node.id">
          <strong>{{ part.name }}</strong>
          <span>{{ part.grams }} g</span>
        </div>
      </ng-template>
      <div class="layout">
        <div class="toolbar">
          <button
            txButton
            size="small"
            [label]="spread() ? 'Assemble' : 'Explode'"
            (click)="toggle()"
          ></button>
          <tx-toggle-switch label="Shell only" [(ngModel)]="shellOnly" />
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
            label="Fit"
            txDiagramCommand="fit"
          ></button>
        </div>
        <tx-diagram-viewport label="Device teardown" autoFit class="canvas" />
        <p class="status" role="status">{{ details() }}</p>
        <tx-diagram-output [for]="diagram" filename="teardown" [formats]="formats" />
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
      gap: var(--tx-space-3);
    }
    .canvas {
      height: 28rem;
    }
    .part {
      box-sizing: border-box;
      display: grid;
      gap: 4px;
      align-content: end;
      height: 100%;
      padding: 12px;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: 18px;
      background: var(--tx-surface-card);
      font-size: 12px;
      transition: opacity var(--tx-motion-duration-fast, 120ms);
    }
    .part span {
      color: var(--tx-text-muted);
    }
    .hidden {
      opacity: 0.12;
    }
    .status {
      margin: 0;
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExamplesDeviceTeardownExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private edits = 0;
  readonly device = DEVICE;
  readonly formats = ['svg', 'png'] as const;
  readonly revision = signal(0);
  readonly shellOnly = signal(false);
  readonly spread = computed(() => {
    this.revision();
    const battery = this.diagram()
      .model()
      ?.nodes.find((node) => node.id === 'battery');
    return (battery?.bounds.x ?? 0) > WIDTH;
  });
  readonly details = computed(() => {
    const id = this.diagram().interaction()?.selectedIds[0];
    const part = PARTS.find(([key]) => key === id)?.[1];
    const total = PARTS.reduce((sum, [, entry]) => sum + entry.grams, 0);
    return part
      ? `${part.name} · ${part.grams} g · ${part.note}`
      : `${PARTS.length} parts · ${total} g in total · select a part to read about it`;
  });

  partOf(node: DiagramNode): Part {
    return node.data as unknown as Part;
  }

  toggle(): void {
    const store = this.diagram().activeStore();
    if (!store) {
      return;
    }
    const spread = this.spread();
    this.edits += 1;
    store.transact({
      id: `teardown-${this.edits}`,
      origin: { kind: 'user' },
      commands: PARTS.map(([id], index) => ({
        kind: 'update' as const,
        collection: 'nodes' as const,
        id,
        changes: {
          bounds: {
            ...(spread ? assembled(index) : exploded(index)),
            width: WIDTH,
            height: HEIGHT,
          },
        },
      })),
    });
    this.diagram().session()?.fit();
  }
}
