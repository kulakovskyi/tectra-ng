import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { TxDiagram, TxDiagramCommand, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  TxDiagramLayout,
  TxDiagramLayoutSettings,
  type DiagramLayoutOptions,
  type DiagramLayoutProvider,
  mindMapDiagramLayout,
  radialDiagramLayout,
  treeDiagramLayout,
} from '@tectra-ng/diagram/layout';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';

const topics: [string, string, string | null][] = [
  ['product', 'Product', null],
  ['design', 'Design', 'product'],
  ['research', 'Research', 'design'],
  ['visual', 'Visual', 'design'],
  ['engineering', 'Engineering', 'product'],
  ['web', 'Web', 'engineering'],
  ['mobile', 'Mobile', 'engineering'],
  ['platform', 'Platform', 'engineering'],
  ['marketing', 'Marketing', 'product'],
  ['launch', 'Launch', 'marketing'],
];

const MODEL: DiagramModelInput = {
  nodes: topics.map(([id, text], index) => ({
    id,
    type: 'rectangle',
    bounds: { x: (index % 4) * 150, y: Math.floor(index / 4) * 90, width: 116, height: 44 },
    labels: [{ id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
  })),
  connectors: topics
    .filter(([, , parent]) => parent)
    .map(([id, , parent]) => ({
      id: `${parent}-${id}`,
      type: 'straight' as const,
      source: { kind: 'node' as const, nodeId: parent as string },
      target: { kind: 'node' as const, nodeId: id },
    })),
};

@Component({
  selector: 'diagram-layout-trees-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramCommand,
    TxDiagramLayout,
    TxDiagramLayoutSettings,
    TxButton,
  ],
  template: `
    <tx-diagram
      #diagram
      [value]="model"
      [txDiagramLayout]="runOptions()"
      [provider]="provider()"
      #layout="txDiagramLayout"
    >
      <div class="layout">
        <div class="side">
          <tx-diagram-layout-settings
            [for]="layout"
            [providers]="providers"
            [(provider)]="provider"
            [(options)]="options"
            delegateRun
            (runRequested)="arrange()"
          />
          <div class="flex">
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
        </div>
        <tx-diagram-viewport label="Product map" autoFit class="canvas" />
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
      grid-template-columns: minmax(14rem, 18rem) minmax(0, 1fr);
      gap: var(--tx-space-4);
    }
    .side {
      display: grid;
      align-content: start;
      gap: var(--tx-space-3);
    }
    .canvas {
      height: 26rem;
    }
    @media (max-width: 720px) {
      .layout {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramLayoutTreesExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private readonly layout = viewChild.required<TxDiagramLayout>('layout');
  readonly model = MODEL;
  readonly providers = [treeDiagramLayout, mindMapDiagramLayout, radialDiagramLayout];
  readonly provider = signal<DiagramLayoutProvider>(treeDiagramLayout);
  readonly options = signal<DiagramLayoutOptions>({});
  readonly runOptions = computed<DiagramLayoutOptions>(() =>
    this.provider() === mindMapDiagramLayout
      ? { ...this.options(), branchSides: { design: 'opposite' } }
      : this.options(),
  );

  async arrange(): Promise<void> {
    const state = await this.layout().run();
    if (state?.status === 'committed') {
      this.diagram().session()?.fit();
    }
  }
}
