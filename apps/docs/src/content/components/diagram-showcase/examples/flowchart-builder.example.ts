import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramCommand, TxDiagramViewport } from '@tectra-ng/diagram';
import { TxDiagramOutput } from '@tectra-ng/diagram/export';
import {
  type DiagramAidOptions,
  type DiagramModelInput,
  DiagramSymbolRegistry,
} from '@tectra-ng/diagram/model';
import {
  TxDiagramPalette,
  createDiagramFlowchartLibrary,
  createDiagramLibraryPalette,
  registerDiagramPaletteSymbols,
} from '@tectra-ng/diagram/palette';
import { TxButton } from '@tectra-ng/ui/button';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

const step = (
  id: string,
  text: string,
  laneId: string,
  x: number,
  y: number,
  type = 'rectangle',
) => ({
  id,
  type,
  parentId: laneId,
  bounds: { x, y, width: 120, height: type === 'diamond' ? 80 : 52 },
  labels: [
    { id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' as const },
  ],
});
const flow = (source: string, target: string, label?: string) => ({
  id: `${source}-${target}`,
  type: 'orthogonal' as const,
  cornerRadius: 10,
  source: { kind: 'node' as const, nodeId: source },
  target: { kind: 'node' as const, nodeId: target },
  targetDecorator: { kind: 'arrow' as const, size: 8 },
  labels: label
    ? [
        {
          id: `${source}-${target}-label`,
          text: label,
          position: { x: 0, y: -10 },
          path: { fraction: 0.5 },
        },
      ]
    : [],
});

const APPROVAL: DiagramModelInput = {
  nodes: [
    {
      id: 'pool',
      type: 'pool',
      bounds: { x: 0, y: 0, width: 820, height: 320 },
      container: { sizing: 'fixed', clip: true },
      labels: [{ id: 'pool-label', text: 'Request approval', position: { x: 0, y: 0 } }],
      pool: {
        orientation: 'horizontal',
        lanes: [
          { id: 'requester', name: 'Requester', size: 160, minSize: 120 },
          { id: 'review', name: 'Review team', size: 160, minSize: 120 },
        ],
      },
    },
    {
      id: 'requester',
      type: 'lane',
      parentId: 'pool',
      laneOf: 'pool',
      bounds: { x: 32, y: 0, width: 788, height: 160 },
      container: { sizing: 'fixed', clip: true },
    },
    {
      id: 'review',
      type: 'lane',
      parentId: 'pool',
      laneOf: 'pool',
      bounds: { x: 32, y: 160, width: 788, height: 160 },
      container: { sizing: 'fixed', clip: true },
    },
    step('submit', 'Submit request', 'requester', 100, 54, 'ellipse'),
    step('update', 'Update request', 'requester', 480, 54),
    step('check', 'Check request', 'review', 100, 54),
    step('ok', 'Approved?', 'review', 290, 40, 'diamond'),
    step('done', 'Notify', 'review', 480, 54),
  ],
  connectors: [
    flow('submit', 'check'),
    flow('check', 'ok'),
    flow('ok', 'done', 'Yes'),
    flow('ok', 'update', 'No'),
    flow('update', 'check', 'Update'),
  ],
};

@Component({
  selector: 'diagram-showcase-flowchart-builder-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramCommand,
    TxDiagramPalette,
    TxDiagramOutput,
    TxButton,
    TxToggleSwitch,
    FormsModule,
  ],
  template: `
    <div class="layout">
      <aside class="side">
        <strong class="heading">Shapes</strong>
        <tx-diagram-palette [for]="diagram" [palette]="palette" />
      </aside>
      <tx-diagram
        #diagram
        [value]="approval"
        [symbols]="registry"
        connectionType="orthogonal"
        [(aidOptions)]="aids"
      >
        <div class="main">
          <div class="toolbar">
            <tx-toggle-switch
              label="Snap &amp; guides"
              [ngModel]="aids().snap"
              (ngModelChange)="setSnap($event)"
            />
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
              icon="redo"
              aria-label="Redo"
              txDiagramCommand="redo"
              #redo="txDiagramCommand"
              [disabled]="!redo.available()"
            ></button>
            <button
              txButton
              size="small"
              severity="secondary"
              label="Fit"
              txDiagramCommand="fit"
            ></button>
          </div>
          <tx-diagram-viewport label="Request approval flowchart" autoFit class="canvas" />
          <tx-diagram-output [for]="diagram" filename="request-approval" [formats]="formats" />
        </div>
      </tx-diagram>
    </div>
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
      grid-template-columns: 15rem minmax(0, 1fr);
      gap: var(--tx-space-4);
    }
    .side {
      display: grid;
      align-content: start;
      gap: var(--tx-space-2);
      max-height: 32rem;
      overflow: auto;
    }
    .heading {
      font-size: var(--tx-font-size-sm);
    }
    .main {
      display: grid;
      gap: var(--tx-space-3);
    }
    .canvas {
      height: 34rem;
    }
    @media (max-width: 760px) {
      .layout {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramShowcaseFlowchartBuilderExample {
  readonly approval = APPROVAL;
  readonly registry = new DiagramSymbolRegistry();
  readonly palette = createDiagramLibraryPalette([createDiagramFlowchartLibrary()]);
  readonly aids = signal<DiagramAidOptions>({ snap: true });
  readonly formats = ['svg', 'png'] as const;

  constructor() {
    registerDiagramPaletteSymbols(this.registry, this.palette);
  }

  setSnap(snap: boolean): void {
    this.aids.update((aids) => ({ ...aids, snap }));
  }
}
