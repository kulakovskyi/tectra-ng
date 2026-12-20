import { ChangeDetectionStrategy, Component, computed, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type {
  DiagramConnector,
  DiagramConnectorType,
  DiagramDecoratorKind,
  DiagramModelInput,
  DiagramNodeInput,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelect } from '@tectra-ng/ui/select';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const box = (id: string, title: string, x: number, y: number): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  bounds: { x, y, width: 140, height: 64 },
  labels: [{ id: `${id}-label`, text: title, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
});

@Component({
  selector: 'diagram-editing-connectors-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton, TxSelect, TxSelectButton, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-select-button
          ariaLabel="Path type"
          size="small"
          [options]="paths"
          [allowEmpty]="false"
          [disabled]="!connector()"
          [ngModel]="connector()?.type"
          (ngModelChange)="convert($event)"
        />
        <tx-select
          class="control"
          ariaLabel="Start marker"
          size="small"
          [options]="markers"
          [disabled]="!connector()"
          [ngModel]="connector()?.sourceDecorator?.kind ?? 'none'"
          (ngModelChange)="mark('source', $event)"
        />
        <tx-select
          class="control"
          ariaLabel="End marker"
          size="small"
          [options]="markers"
          [disabled]="!connector()"
          [ngModel]="connector()?.targetDecorator?.kind ?? 'none'"
          (ngModelChange)="mark('target', $event)"
        />
        <button
          txButton
          size="small"
          severity="secondary"
          label="Dashed"
          [disabled]="!connector()"
          (click)="dash()"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Reset path"
          [disabled]="!connector()"
          (click)="reset()"
        ></button>
      </div>
      <tx-diagram #diagram [value]="routes">
        <tx-diagram-viewport label="Editable connectors" autoFit class="canvas" />
      </tx-diagram>
    </div>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .control {
      width: 11rem;
    }
    .layout {
      display: grid;
      gap: var(--tx-space-3);
    }
    .canvas {
      height: 24rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramEditingConnectorsExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');

  readonly paths = [
    { label: 'Straight', value: 'straight' },
    { label: 'Polyline', value: 'polyline' },
    { label: 'Orthogonal', value: 'orthogonal' },
    { label: 'Bézier', value: 'bezier' },
  ];
  readonly markers = [
    { label: 'No marker', value: 'none' },
    { label: 'Arrow', value: 'arrow' },
    { label: 'Open arrow', value: 'open-arrow' },
    { label: 'Diamond', value: 'diamond' },
    { label: 'Hollow diamond', value: 'hollow-diamond' },
    { label: 'Circle', value: 'circle' },
    { label: 'Slash', value: 'slash' },
  ];

  readonly routes: DiagramModelInput = {
    nodes: [
      box('api', 'API', 0, 0),
      box('queue', 'Queue', 320, -100),
      box('worker', 'Worker', 320, 120),
      box('store', 'Storage', 640, 0),
    ],
    connectors: [
      {
        id: 'api-queue',
        type: 'polyline',
        source: { kind: 'node', nodeId: 'api' },
        target: { kind: 'node', nodeId: 'queue' },
        waypoints: [{ x: 200, y: -68 }],
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'api-worker',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'api' },
        target: { kind: 'node', nodeId: 'worker' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'queue-store',
        type: 'bezier',
        source: { kind: 'node', nodeId: 'queue' },
        target: { kind: 'node', nodeId: 'store' },
        targetDecorator: { kind: 'open-arrow', size: 10 },
      },
      {
        id: 'worker-store',
        type: 'straight',
        source: { kind: 'node', nodeId: 'worker' },
        target: { kind: 'node', nodeId: 'store' },
        sourceDecorator: { kind: 'circle', size: 6 },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
    ],
  };

  readonly connector = computed<DiagramConnector | null>(() => {
    const diagram = this.diagram();
    diagram.model();
    const ids = diagram.interaction()?.selectedIds ?? [];
    return ids.length === 1
      ? (diagram.activeStore()?.getRecord('connectors', ids[0]) ?? null)
      : null;
  });

  convert(type: DiagramConnectorType): void {
    const connections = this.diagram().connections();
    const id = this.connector()?.id;
    const command = id ? connections?.convertCommand(id, type) : null;
    if (command) {
      connections?.execute(command);
    }
  }

  mark(end: 'source' | 'target', kind: DiagramDecoratorKind | 'none'): void {
    const id = this.connector()?.id;
    if (id) {
      this.diagram()
        .connections()
        ?.execute({
          kind: 'decorate',
          id,
          end,
          decorator: kind === 'none' ? null : { kind, size: kind === 'circle' ? 8 : 12 },
        });
    }
  }

  dash(): void {
    const connector = this.connector();
    if (connector) {
      const dashed = !connector.strokeDash;
      this.diagram()
        .activeStore()
        ?.transact({
          id: `dash-${connector.id}-${Date.now()}`,
          origin: { kind: 'user' },
          commands: [
            {
              kind: 'update',
              collection: 'connectors',
              id: connector.id,
              changes: { strokeDash: dashed ? [8, 4] : undefined },
            },
          ],
        });
    }
  }

  reset(): void {
    const connections = this.diagram().connections();
    const id = this.connector()?.id;
    const command = id ? connections?.resetCommand(id) : null;
    if (command) {
      connections?.execute(command);
    }
  }
}
