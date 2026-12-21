import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';

const arrow = { kind: 'arrow', size: 9 } as const;

@Component({
  selector: 'diagram-basic-example',
  imports: [TxDiagram, TxDiagramViewport],
  template: `
    <tx-diagram [value]="flow">
      <tx-diagram-viewport label="Approval flow" autoFit class="canvas" />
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
export default class DiagramBasicExample {
  readonly flow: DiagramModelInput = {
    nodes: [
      {
        id: 'start',
        type: 'ellipse',
        bounds: { x: 0, y: 40, width: 120, height: 60 },
        labels: [
          {
            id: 'start-label',
            text: 'Request',
            position: { x: 0, y: 0 },
            layout: 'centered-inside',
          },
        ],
      },
      {
        id: 'review',
        type: 'rectangle',
        bounds: { x: 200, y: 35, width: 150, height: 70 },
        labels: [
          {
            id: 'review-label',
            text: 'Review',
            position: { x: 0, y: 0 },
            layout: 'centered-inside',
          },
        ],
      },
      {
        id: 'decide',
        type: 'diamond',
        bounds: { x: 430, y: 20, width: 120, height: 100 },
        labels: [
          {
            id: 'decide-label',
            text: 'Approved?',
            position: { x: 0, y: 0 },
            layout: 'centered-inside',
          },
        ],
      },
      {
        id: 'ship',
        type: 'rectangle',
        bounds: { x: 640, y: 35, width: 140, height: 70 },
        labels: [
          { id: 'ship-label', text: 'Ship', position: { x: 0, y: 0 }, layout: 'centered-inside' },
        ],
      },
      {
        id: 'revise',
        type: 'rectangle',
        bounds: { x: 420, y: 200, width: 140, height: 70 },
        labels: [
          {
            id: 'revise-label',
            text: 'Revise',
            position: { x: 0, y: 0 },
            layout: 'centered-inside',
          },
        ],
      },
    ],
    connectors: [
      {
        id: 'to-review',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'start' },
        target: { kind: 'node', nodeId: 'review' },
        targetDecorator: arrow,
      },
      {
        id: 'to-decide',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'review' },
        target: { kind: 'node', nodeId: 'decide' },
        targetDecorator: arrow,
      },
      {
        id: 'yes',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'decide' },
        target: { kind: 'node', nodeId: 'ship' },
        targetDecorator: arrow,
        labels: [
          {
            id: 'yes-label',
            text: 'Yes',
            position: { x: 0, y: 0 },
            path: { fraction: 0.5, offset: -12 },
          },
        ],
      },
      {
        id: 'no',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'decide' },
        target: { kind: 'node', nodeId: 'revise' },
        targetDecorator: arrow,
        labels: [
          {
            id: 'no-label',
            text: 'No',
            position: { x: 0, y: 0 },
            path: { fraction: 0.5, offset: 14 },
          },
        ],
      },
      {
        id: 'back',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'revise' },
        target: { kind: 'node', nodeId: 'review' },
        waypoints: [{ x: 275, y: 235 }],
        targetDecorator: arrow,
      },
    ],
  };
}
