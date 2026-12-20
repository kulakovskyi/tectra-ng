import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type {
  DiagramConnectorInput,
  DiagramDecorator,
  DiagramModelInput,
  DiagramNodeInput,
} from '@tectra-ng/diagram/model';

const box = (id: string, x: number, y: number, text: string): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  bounds: { x, y, width: 110, height: 44 },
  labels: [{ id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
});

const row = (
  id: string,
  y: number,
  type: DiagramConnectorInput['type'],
  extra: Partial<DiagramConnectorInput> = {},
): [DiagramNodeInput, DiagramNodeInput, DiagramConnectorInput] => [
  box(`${id}-a`, 0, y, id),
  box(`${id}-b`, 360, y + (type === 'straight' ? 0 : 40), 'target'),
  {
    id,
    type,
    source: { kind: 'node', nodeId: `${id}-a` },
    target: { kind: 'node', nodeId: `${id}-b` },
    ...extra,
  },
];

const marker = (
  kind: DiagramDecorator['kind'],
  cardinality?: DiagramDecorator['cardinality'],
): DiagramDecorator => ({ kind, size: 12, ...(cardinality ? { cardinality } : {}) });

@Component({
  selector: 'diagram-connectors-example',
  imports: [TxDiagram, TxDiagramViewport],
  template: `
    <tx-diagram [value]="lines">
      <tx-diagram-viewport label="Connector types and markers" autoFit class="canvas" />
    </tx-diagram>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .canvas {
      height: 30rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramConnectorsExample {
  readonly lines: DiagramModelInput;

  constructor() {
    const rows = [
      row('straight', 0, 'straight', {
        targetDecorator: marker('arrow'),
        sourceDecorator: marker('circle'),
      }),
      row('polyline', 90, 'polyline', {
        waypoints: [{ x: 230, y: 112 }],
        targetDecorator: marker('open-arrow'),
        sourceDecorator: marker('slash'),
      }),
      row('orthogonal', 220, 'orthogonal', {
        targetDecorator: marker('hollow-triangle'),
        sourceDecorator: marker('diamond'),
        strokeDash: [8, 4],
      }),
      row('bezier', 350, 'bezier', {
        targetDecorator: marker('hollow-diamond'),
        sourceDecorator: marker('open-circle'),
        strokeDash: [0, 6],
        lineCap: 'round',
        labels: [
          {
            id: 'bezier-label',
            text: 'along the path',
            position: { x: 0, y: 0 },
            path: { fraction: 0.5, offset: -14, rotate: 'upright' },
          },
        ],
      }),
      row('er', 480, 'orthogonal', {
        sourceDecorator: marker('crow-foot', '1..1'),
        targetDecorator: marker('crow-foot', '0..many'),
        midpointAdornment: {
          outline: [
            { x: -7, y: -7 },
            { x: 7, y: -7 },
            { x: 7, y: 7 },
            { x: -7, y: 7 },
          ],
          strokes: [
            [
              { x: -4, y: 0 },
              { x: 4, y: 0 },
            ],
          ],
          fill: 'surface',
        },
      }),
    ];
    this.lines = {
      nodes: rows.flatMap(([a, b]) => [a, b]),
      connectors: rows.map(([, , connector]) => connector),
    };
  }
}
