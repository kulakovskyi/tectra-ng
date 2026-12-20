import { ChangeDetectionStrategy, Component } from '@angular/core';
import {
  TxDiagram,
  TxDiagramNodePorts,
  TxDiagramPort,
  TxDiagramViewport,
} from '@tectra-ng/diagram';
import type { DiagramModelInput, DiagramNodeInput } from '@tectra-ng/diagram/model';

const service = (id: string, title: string, x: number, y: number): DiagramNodeInput => ({
  id,
  type: 'service',
  bounds: { x, y, width: 160, height: 72 },
  data: { title },
  labels: [{ id: `${id}-label`, text: title, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
  ports: [
    {
      id: `${id}-in`,
      position: { x: 0, y: 0.5 },
      mode: 'dynamic',
      direction: 'input',
      data: { title: 'Input' },
    },
    {
      id: `${id}-out`,
      position: { x: 1, y: 0.5 },
      mode: 'dynamic',
      direction: 'output',
      data: { title: 'Output' },
    },
  ],
});

@Component({
  selector: 'diagram-port-controls-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramNodePorts, TxDiagramPort],
  template: `
    <tx-diagram [value]="services" connectionType="bezier">
      <ng-template txDiagramNodePorts="service" let-node let-active="active">
        <button
          type="button"
          class="port in"
          [class.shown]="active"
          [txDiagramPort]="node.id + '-in'"
        ></button>
        <button
          type="button"
          class="port out"
          [class.shown]="active"
          [txDiagramPort]="node.id + '-out'"
        ></button>
      </ng-template>
      <tx-diagram-viewport label="Services with port buttons" autoFit class="canvas" />
    </tx-diagram>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .canvas {
      height: 20rem;
    }
    .port {
      position: absolute;
      top: 50%;
      width: 14px;
      height: 14px;
      padding: 0;
      border: 2px solid var(--tx-primary-base);
      border-radius: var(--tx-radius-xs);
      background: var(--tx-surface-card);
      cursor: crosshair;
      opacity: 0.4;
      transition: opacity var(--tx-motion-duration) var(--tx-motion-easing);
    }
    .port.shown,
    .port:focus-visible {
      opacity: 1;
    }
    .port.in {
      left: -7px;
      transform: translateY(-50%);
    }
    .port.out {
      right: -7px;
      transform: translateY(-50%);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramPortControlsExample {
  readonly services: DiagramModelInput = {
    nodes: [
      service('gateway', 'Gateway', 0, 0),
      service('auth', 'Auth', 280, -80),
      service('orders', 'Orders', 280, 80),
    ],
    connectors: [
      {
        id: 'gateway-auth',
        type: 'bezier',
        source: { kind: 'node', nodeId: 'gateway', portId: 'gateway-out' },
        target: { kind: 'node', nodeId: 'auth', portId: 'auth-in' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
    ],
  };
}
