import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type {
  DiagramModelInput,
  DiagramNodeInput,
  DiagramSceneSettings,
} from '@tectra-ng/diagram/model';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

const box = (
  id: string,
  title: string,
  x: number,
  y: number,
  width = 140,
  height = 60,
): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  bounds: { x, y, width, height },
  labels: [{ id: `${id}-label`, text: title, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
});

@Component({
  selector: 'diagram-routing-example',
  imports: [TxDiagram, TxDiagramViewport, TxToggleSwitch, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-toggle-switch label="Route around nodes" [(ngModel)]="enabled" />
        <tx-toggle-switch label="Crossing bridges" [(ngModel)]="bridges" />
        <tx-toggle-switch label="Extra spacing" [(ngModel)]="spacing" />
      </div>
      <tx-diagram #diagram [value]="flow" [sceneOptions]="settings()">
        <tx-diagram-viewport label="Routed flow" autoFit class="canvas" />
      </tx-diagram>
      <p class="status" role="status">{{ status() }}</p>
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
      height: 26rem;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramRoutingExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');

  readonly enabled = signal(true);
  readonly bridges = signal(true);
  readonly spacing = signal(true);

  readonly settings = computed<DiagramSceneSettings>(() => ({
    routing: {
      enabled: this.enabled(),
      bridgeRadius: this.bridges() ? 5 : 0,
      separation: this.spacing() ? 12 : 0,
    },
  }));

  readonly flow: DiagramModelInput = {
    nodes: [
      box('request', 'Request', 0, 40),
      box('audit', 'Audit', 0, 200),
      box('desk', 'Review desk', 220, 0, 120, 180),
      box('approve', 'Approve', 440, 40),
      box('archive', 'Archive', 440, 200),
      box('notify', 'Notify', 220, 300),
    ],
    connectors: [
      {
        id: 'request-approve',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'request' },
        target: { kind: 'node', nodeId: 'approve' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'request-approve-2',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'request' },
        target: { kind: 'node', nodeId: 'approve' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'audit-archive',
        type: 'bezier',
        source: { kind: 'node', nodeId: 'audit' },
        target: { kind: 'node', nodeId: 'archive' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'desk-notify',
        type: 'straight',
        source: { kind: 'node', nodeId: 'desk' },
        target: { kind: 'node', nodeId: 'notify' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
    ],
  };

  readonly status = computed(() => {
    const scene = this.diagram().scene();
    if (!scene) {
      return '';
    }
    const counts = new Map<string, number>();
    for (const connector of scene.connectors.values()) {
      const status = connector.routing?.status ?? 'not routed';
      counts.set(status, (counts.get(status) ?? 0) + 1);
    }
    return [...counts].map(([status, count]) => `${count} ${status}`).join(' · ');
  });
}
