import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramCommand, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  TxDiagramLayout,
  TxDiagramLayoutSettings,
  type DiagramLayoutOptions,
  layeredDiagramLayout,
} from '@tectra-ng/diagram/layout';
import { type DiagramStore, createDiagramStore } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

const card = (id: string, text: string, x: number, y: number) => ({
  id,
  type: 'rectangle',
  bounds: { x, y, width: 132, height: 52 },
  labels: [
    { id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' as const },
  ],
});
const link = (source: string, target: string) => ({
  id: `${source}-${target}`,
  type: 'orthogonal' as const,
  source: { kind: 'node' as const, nodeId: source },
  target: { kind: 'node' as const, nodeId: target },
  targetDecorator: { kind: 'arrow' as const, size: 8 },
});

function createStore(): DiagramStore {
  const created = createDiagramStore({
    nodes: [
      card('intake', 'Intake', 420, 260),
      card('design', 'Design', 40, 40),
      card('build', 'Build', 260, 300),
      card('review', 'Review', 60, 220),
      card('launch', 'Launch', 520, 40),
      card('audit', 'Audit', 300, 120),
    ],
    connectors: [
      link('intake', 'design'),
      link('design', 'build'),
      link('design', 'review'),
      link('build', 'review'),
      link('review', 'launch'),
    ],
  });
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  return created.value;
}

@Component({
  selector: 'diagram-layout-layered-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramCommand,
    TxDiagramLayout,
    TxDiagramLayoutSettings,
    TxButton,
    TxToggleSwitch,
    FormsModule,
  ],
  template: `
    <tx-diagram #diagram [store]="store" [txDiagramLayout]="options()" #layout="txDiagramLayout">
      <div class="layout">
        <div class="side">
          <tx-diagram-layout-settings
            [for]="layout"
            [providers]="providers"
            [(options)]="options"
            delegateRun
            (runRequested)="arrange()"
          />
          <tx-toggle-switch
            size="small"
            label="Return edge Launch → Intake"
            [ngModel]="cycle()"
            (ngModelChange)="toggleCycle($event)"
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
        </div>
        <tx-diagram-viewport label="Delivery process" autoFit class="canvas" />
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
export default class DiagramLayoutLayeredExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private readonly layout = viewChild.required<TxDiagramLayout>('layout');
  readonly store = createStore();
  readonly providers = [layeredDiagramLayout];
  readonly options = signal<DiagramLayoutOptions>({ direction: 'right' });
  readonly cycle = signal(false);
  private edits = 0;

  async arrange(): Promise<void> {
    const state = await this.layout().run();
    if (state?.status === 'committed') {
      this.diagram().session()?.fit();
    }
  }

  toggleCycle(on: boolean): void {
    this.cycle.set(on);
    this.edits += 1;
    const edge = link('launch', 'intake');
    this.store.transact({
      id: `cycle-${this.edits}`,
      origin: { kind: 'user' },
      commands: on
        ? [
            {
              kind: 'add',
              collection: 'connectors',
              record: {
                ...edge,
                waypoints: [],
                labels: [],
                layerId: this.store.getSnapshot().layers[0].id,
                pageId: this.store.getSnapshot().pages[0].id,
              },
            },
          ]
        : [{ kind: 'remove', collection: 'connectors', id: edge.id }],
    });
  }
}
