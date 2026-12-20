import { ChangeDetectionStrategy, Component, computed, viewChild } from '@angular/core';
import {
  TxDiagram,
  TxDiagramField,
  TxDiagramNodeContent,
  TxDiagramNodeFooter,
  TxDiagramNodeHeader,
  TxDiagramNodeTemplate,
  TxDiagramViewport,
} from '@tectra-ng/diagram';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxInput } from '@tectra-ng/ui/input';
import { TxTextarea } from '@tectra-ng/ui/textarea';

@Component({
  selector: 'diagram-node-fields-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramNodeTemplate,
    TxDiagramNodeContent,
    TxDiagramNodeHeader,
    TxDiagramNodeFooter,
    TxDiagramField,
    TxInput,
    TxTextarea,
    TxButton,
  ],
  template: `
    <div class="layout">
      <div class="flex">
        <button
          txButton
          size="small"
          icon="undo"
          label="Undo"
          severity="secondary"
          [disabled]="!canUndo()"
          (click)="undo()"
        ></button>
        <span class="hint">{{ summary() }}</span>
      </div>
      <tx-diagram #diagram [value]="board">
        <ng-template txDiagramNode="form" let-node>
          <tx-diagram-node-content align="start">
            <strong txDiagramNodeHeader>Release note</strong>
            <input txInput size="small" txDiagramField="title" aria-label="Title" />
            <textarea
              txTextarea
              size="small"
              rows="2"
              txDiagramField="notes"
              aria-label="Notes"
            ></textarea>
            <small txDiagramNodeFooter class="hint">Enter saves · Escape cancels</small>
          </tx-diagram-node-content>
        </ng-template>
        <tx-diagram-viewport label="Editable node" autoFit class="canvas" />
      </tx-diagram>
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
      height: 20rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramNodeFieldsExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private undone = 0;

  readonly board: DiagramModelInput = {
    nodes: [
      {
        id: 'note',
        type: 'form',
        bounds: { x: 0, y: 0, width: 260, height: 190 },
        data: { title: 'Faster search', notes: 'Results appear while typing.' },
      },
      {
        id: 'ship',
        type: 'ellipse',
        bounds: { x: 360, y: 60, width: 140, height: 70 },
        labels: [
          {
            id: 'ship-label',
            text: 'Publish',
            position: { x: 0, y: 0 },
            layout: 'centered-inside',
          },
        ],
      },
    ],
    connectors: [
      {
        id: 'flow',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'note' },
        target: { kind: 'node', nodeId: 'ship' },
        targetDecorator: { kind: 'arrow', size: 9 },
      },
    ],
  };

  readonly summary = computed(() => {
    const data = this.diagram()
      .model()
      ?.nodes.find((node) => node.id === 'note')?.data;
    return `Saved title: ${data?.['title'] ?? ''}`;
  });

  readonly canUndo = computed(() => {
    this.diagram().model();
    return !!this.diagram().activeStore()?.canUndo;
  });

  undo(): void {
    this.undone += 1;
    this.diagram().activeStore()?.undo(`undo-${this.undone}`);
  }
}
