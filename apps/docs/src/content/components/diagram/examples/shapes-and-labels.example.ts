import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type { DiagramLabel, DiagramModelInput } from '@tectra-ng/diagram/model';

const inside = (id: string, text: string): DiagramLabel => ({
  id,
  text,
  position: { x: 0, y: 0 },
  layout: 'centered-inside',
});

@Component({
  selector: 'diagram-shapes-and-labels-example',
  imports: [TxDiagram, TxDiagramViewport],
  template: `
    <tx-diagram [value]="shapes">
      <tx-diagram-viewport label="Built-in shapes" autoFit class="canvas" />
    </tx-diagram>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .canvas {
      height: 22rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramShapesAndLabelsExample {
  readonly shapes: DiagramModelInput = {
    nodes: [
      {
        id: 'frame',
        type: 'frame',
        frame: true,
        bounds: { x: -20, y: -40, width: 820, height: 340 },
        labels: [{ id: 'frame-label', text: 'Shapes', position: { x: 12, y: 22 } }],
      },
      {
        id: 'rect',
        type: 'rectangle',
        bounds: { x: 0, y: 0, width: 140, height: 80 },
        labels: [inside('rect-label', 'Rectangle')],
      },
      {
        id: 'ellipse',
        type: 'ellipse',
        bounds: { x: 200, y: 0, width: 140, height: 80 },
        labels: [inside('ellipse-label', 'Ellipse')],
      },
      {
        id: 'diamond',
        type: 'diamond',
        bounds: { x: 400, y: -10, width: 120, height: 100 },
        labels: [inside('diamond-label', 'Diamond')],
      },
      {
        id: 'rotated',
        type: 'rectangle',
        rotation: 12,
        bounds: { x: 580, y: 0, width: 140, height: 80 },
        labels: [inside('rotated-label', 'Rotated 12°')],
      },
      {
        id: 'note',
        type: 'note',
        rotation: -3,
        bounds: { x: 0, y: 140, width: 160, height: 110 },
        labels: [inside('note-label', 'A sticky note\nwith two lines')],
      },
      {
        id: 'text',
        type: 'text',
        bounds: { x: 220, y: 160, width: 200, height: 40 },
        labels: [
          {
            id: 'text-label',
            text: 'Plain text, no outline',
            position: { x: 0, y: 20 },
            verticalAlign: 'middle',
            font: { size: 16 },
          },
        ],
      },
      {
        id: 'labels',
        type: 'rectangle',
        bounds: { x: 480, y: 150, width: 220, height: 100 },
        labels: [
          { id: 'top-left', text: 'start / top', position: { x: 8, y: 8 }, verticalAlign: 'top' },
          {
            id: 'centre',
            text: 'centre / middle',
            position: { x: 110, y: 50 },
            align: 'center',
            verticalAlign: 'middle',
            font: { weight: 700 },
          },
          {
            id: 'bottom-right',
            text: 'end / bottom',
            position: { x: 212, y: 92 },
            align: 'end',
            verticalAlign: 'bottom',
          },
          {
            id: 'outside',
            text: 'outside the body',
            position: { x: 110, y: -8 },
            align: 'center',
            verticalAlign: 'bottom',
            font: { size: 11 },
          },
        ],
      },
    ],
  };
}
