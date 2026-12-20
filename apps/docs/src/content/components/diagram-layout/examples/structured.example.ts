import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  TxDiagramLayout,
  type DiagramStructuredOptions,
  structuredDiagramLayout,
} from '@tectra-ng/diagram/layout';
import type {
  DiagramConnectorInput,
  DiagramModelInput,
  DiagramNodeInput,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

type Kind = DiagramStructuredOptions['kind'];

const box = (id: string, text: string, width = 96, height = 40): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  bounds: { x: 0, y: 0, width, height },
  labels: [{ id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
});
const line = (source: string, target: string): DiagramConnectorInput => ({
  id: `${source}-${target}`,
  type: 'straight',
  source: { kind: 'node', nodeId: source },
  target: { kind: 'node', nodeId: target },
});

const ELEMENTS = ['H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O'];
const YEARS: [string, string, number, number][] = [
  ['idea', 'Idea', 2018, 0],
  ['seed', 'Seed round', 2019, 0],
  ['beta', 'Public beta', 2019.4, 0],
  ['v1', 'Version 1', 2021, 0],
  ['hire', 'First hire', 2019.2, 1],
  ['office', 'New office', 2022, 1],
];
const STEPS = ['Plan', 'Draft', 'Review', 'Revise', 'Approve', 'Publish', 'Measure'];

const MODELS: Record<Kind, DiagramModelInput> = {
  grid: { nodes: ELEMENTS.map((symbol) => box(symbol.toLowerCase(), symbol, 56, 56)) },
  timeline: { nodes: YEARS.map(([id, text]) => box(id, text, 104)) },
  serpentine: {
    nodes: STEPS.map((text) => box(text.toLowerCase(), text)),
    connectors: STEPS.slice(1).map((text, index) =>
      line(STEPS[index].toLowerCase(), text.toLowerCase()),
    ),
  },
  neural: {
    nodes: ['x1', 'x2', 'h1', 'h2', 'out'].map((id) => ({
      ...box(id, id === 'out' ? 'Output' : id.toUpperCase(), 64, 64),
      type: 'ellipse',
    })),
    connectors: [
      line('x1', 'h1'),
      line('x1', 'h2'),
      line('x2', 'h1'),
      line('x2', 'h2'),
      line('h1', 'out'),
      line('h2', 'out'),
    ],
  },
};

const OPTIONS: Record<Kind, DiagramStructuredOptions> = {
  grid: {
    kind: 'grid',
    rows: 2,
    columns: 8,
    slots: [
      { id: 'h', row: 0, column: 0 },
      { id: 'he', row: 0, column: 7 },
      ...ELEMENTS.slice(2).map((symbol, index) => ({
        id: symbol.toLowerCase(),
        row: 1,
        column: index === 0 ? 0 : index === 1 ? 1 : index + 1,
      })),
    ],
  },
  timeline: {
    kind: 'timeline',
    origin: 2018,
    scale: 140,
    events: YEARS.map(([id, , time, lane]) => ({ id, time, lane })),
  },
  serpentine: { kind: 'serpentine', order: STEPS.map((text) => text.toLowerCase()), wrap: 3 },
  neural: { kind: 'neural', layers: [['x1', 'x2'], ['h1', 'h2'], ['out']] },
};

@Component({
  selector: 'diagram-layout-structured-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramLayout, TxButton, TxSelectButton, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-select-button
          ariaLabel="Structure"
          size="small"
          [options]="kinds"
          [allowEmpty]="false"
          [(ngModel)]="kind"
        />
        <button
          txButton
          size="small"
          icon="sitemap"
          label="Run layout"
          (click)="arrange()"
        ></button>
      </div>
      @for (current of [kind()]; track current) {
        <tx-diagram
          #diagram
          [value]="models[current]"
          [txDiagramLayout]="options()"
          [provider]="structured"
          #layout="txDiagramLayout"
        >
          <tx-diagram-viewport [label]="current + ' layout'" autoFit class="canvas" />
        </tx-diagram>
      }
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
      height: 22rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramLayoutStructuredExample {
  private readonly diagram = viewChild<TxDiagram>('diagram');
  private readonly layout = viewChild<TxDiagramLayout>('layout');
  readonly structured = structuredDiagramLayout;
  readonly models = MODELS;
  readonly kinds = [
    { label: 'Grid', value: 'grid' },
    { label: 'Timeline', value: 'timeline' },
    { label: 'Serpentine', value: 'serpentine' },
    { label: 'Neural', value: 'neural' },
  ];
  readonly kind = signal<Kind>('grid');
  readonly options = computed(() => ({
    direction: this.kind() === 'timeline' ? ('right' as const) : ('down' as const),
    structured: OPTIONS[this.kind()],
  }));

  async arrange(): Promise<void> {
    const state = await this.layout()?.run();
    if (state?.status === 'committed') {
      this.diagram()?.session()?.fit();
    }
  }
}
