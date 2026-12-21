import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramCommand, TxDiagramViewport } from '@tectra-ng/diagram';
import { TxDiagramLayout, type DiagramLayoutOptions } from '@tectra-ng/diagram/layout';
import type { DiagramModelInput, DiagramNodeInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

const card = (
  id: string,
  text: string,
  x: number,
  y: number,
  parentId?: string,
): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  ...(parentId ? { parentId } : {}),
  bounds: { x, y, width: 104, height: 40 },
  labels: [{ id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
});

const MODEL: DiagramModelInput = {
  nodes: [
    {
      id: 'delivery',
      type: 'rectangle',
      bounds: { x: 0, y: 0, width: 520, height: 220 },
      container: { sizing: 'fixed', padding: 16 },
      labels: [{ id: 'delivery-label', text: 'Delivery', position: { x: 0.04, y: 0.08 } }],
    },
    card('intake', 'Intake', 300, 140, 'delivery'),
    card('review', 'Review', 40, 150, 'delivery'),
    card('done', 'Done', 200, 40, 'delivery'),
    card('outside', 'Outside', 620, 80),
  ],
  connectors: [
    {
      id: 'intake-review',
      type: 'straight',
      source: { kind: 'node', nodeId: 'intake' },
      target: { kind: 'node', nodeId: 'review' },
    },
    {
      id: 'review-done',
      type: 'straight',
      source: { kind: 'node', nodeId: 'review' },
      target: { kind: 'node', nodeId: 'done' },
    },
    {
      id: 'done-outside',
      type: 'straight',
      source: { kind: 'node', nodeId: 'done' },
      target: { kind: 'node', nodeId: 'outside' },
    },
  ],
};

@Component({
  selector: 'diagram-layout-scoped-example',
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
    <tx-diagram [value]="model" [txDiagramLayout]="options()" #layout="txDiagramLayout">
      <div class="layout">
        <div class="flex">
          <button
            txButton
            size="small"
            icon="sitemap"
            label="Run layout"
            [disabled]="layout.running()"
            (click)="layout.run()"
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
          <tx-toggle-switch size="small" label="Use page scope" [(ngModel)]="pageScope" />
        </div>
        <tx-diagram-viewport label="Delivery container" autoFit class="canvas" />
        <p class="status" role="status">{{ status() }}</p>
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
      height: 22rem;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramLayoutScopedExample {
  private readonly layout = viewChild.required<TxDiagramLayout>('layout');
  readonly model = MODEL;
  readonly pageScope = signal(false);
  readonly options = computed<DiagramLayoutOptions>(() =>
    this.pageScope() ? { direction: 'right' } : { direction: 'right', parentId: 'delivery' },
  );
  readonly status = computed(() => {
    const state = this.layout().state();
    const scope = this.pageScope() ? 'the page' : 'the Delivery container';
    return state.status === 'idle'
      ? `Arranges ${scope}.`
      : (state.diagnostics[0]?.message ??
          (state.status === 'noop' ? `Nothing to move in ${scope}.` : `Arranged ${scope}.`));
  });
}
