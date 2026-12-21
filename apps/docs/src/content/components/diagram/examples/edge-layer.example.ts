import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TxDiagram, TxDiagramViewport, type TxDiagramEdgeLayer } from '@tectra-ng/diagram';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const label = (id: string, text: string) => [
  { id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' as const },
];

@Component({
  selector: 'diagram-edge-layer-example',
  imports: [TxDiagram, TxDiagramViewport, TxSelectButton],
  template: `
    <div class="layout">
      <tx-select-button
        ariaLabel="Connector paint order"
        size="small"
        [options]="orders"
        [allowEmpty]="false"
        [(value)]="order"
      />
      <tx-diagram [value]="board">
        <tx-diagram-viewport
          label="Connector paint order"
          autoFit
          class="canvas"
          [edgeLayer]="order()"
        />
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
      height: 18rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramEdgeLayerExample {
  readonly orders = [
    { label: 'Below', value: 'below' },
    { label: 'Endpoint', value: 'endpoint' },
    { label: 'Above', value: 'above' },
  ];
  readonly order = signal<TxDiagramEdgeLayer>('below');
  readonly board: DiagramModelInput = {
    nodes: [
      {
        id: 'left',
        type: 'rectangle',
        bounds: { x: 0, y: 60, width: 120, height: 60 },
        labels: label('left', 'Source'),
      },
      {
        id: 'cover',
        type: 'rectangle',
        bounds: { x: 200, y: 30, width: 140, height: 120 },
        labels: label('cover', 'Covering body'),
      },
      {
        id: 'right',
        type: 'rectangle',
        bounds: { x: 420, y: 60, width: 120, height: 60 },
        labels: label('right', 'Target'),
      },
    ],
    connectors: [
      {
        id: 'through',
        type: 'straight',
        source: { kind: 'node', nodeId: 'left' },
        target: { kind: 'node', nodeId: 'right' },
        targetDecorator: { kind: 'arrow', size: 10 },
      },
    ],
  };
}
