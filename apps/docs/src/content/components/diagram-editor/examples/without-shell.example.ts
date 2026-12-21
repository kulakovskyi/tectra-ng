import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  TxDiagramCommandGroup,
  TxDiagramOverview,
  TxDiagramTools,
  TxDiagramViewControls,
  TxDiagramZoomControls,
} from '@tectra-ng/diagram/editor';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';

@Component({
  selector: 'diagram-editor-without-shell-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramTools,
    TxDiagramCommandGroup,
    TxDiagramZoomControls,
    TxDiagramViewControls,
    TxDiagramOverview,
  ],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-diagram-tools [for]="diagram" [connect]="false" />
        <tx-diagram-command-group [for]="diagram" label="History" />
      </div>
      <div class="row">
        <tx-diagram #diagram [value]="sketch">
          <tx-diagram-viewport label="Sketch" autoFit class="canvas" />
        </tx-diagram>
        <tx-diagram-overview [for]="diagram" class="overview" />
      </div>
      <div class="flex">
        <tx-diagram-zoom-controls [for]="diagram" />
        <tx-diagram-view-controls [for]="diagram" />
      </div>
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
    .row {
      display: grid;
      grid-template-columns: 1fr 12rem;
      gap: var(--tx-space-3);
      align-items: start;
    }
    .canvas {
      height: 20rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramEditorWithoutShellExample {
  readonly sketch: DiagramModelInput = {
    nodes: [
      {
        id: 'idea',
        type: 'note',
        bounds: { x: 0, y: 0, width: 150, height: 100 },
        labels: [
          { id: 'idea-label', text: 'Idea', position: { x: 0, y: 0 }, layout: 'centered-inside' },
        ],
      },
      {
        id: 'test',
        type: 'ellipse',
        bounds: { x: 240, y: 10, width: 140, height: 80 },
        labels: [
          {
            id: 'test-label',
            text: 'Test it',
            position: { x: 0, y: 0 },
            layout: 'centered-inside',
          },
        ],
      },
      {
        id: 'learn',
        type: 'diamond',
        bounds: { x: 120, y: 160, width: 140, height: 100 },
        labels: [
          { id: 'learn-label', text: 'Learn', position: { x: 0, y: 0 }, layout: 'centered-inside' },
        ],
      },
    ],
    connectors: [
      {
        id: 'idea-test',
        type: 'bezier',
        source: { kind: 'node', nodeId: 'idea' },
        target: { kind: 'node', nodeId: 'test' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'test-learn',
        type: 'bezier',
        source: { kind: 'node', nodeId: 'test' },
        target: { kind: 'node', nodeId: 'learn' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
    ],
  };
}
