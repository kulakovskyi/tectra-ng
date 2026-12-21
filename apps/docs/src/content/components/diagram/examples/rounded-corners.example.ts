import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type {
  DiagramConnectorInput,
  DiagramModelInput,
  DiagramNodeInput,
} from '@tectra-ng/diagram/model';
import { TxSlider } from '@tectra-ng/ui/slider';

const card = (id: string, text: string, x: number, y: number): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  bounds: { x, y, width: 140, height: 52 },
  labels: [{ id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
});

const STEPS: DiagramNodeInput[] = [
  card('request', 'Request', 0, 120),
  card('review', 'Review', 240, 0),
  card('estimate', 'Estimate', 240, 240),
  card('approve', 'Approve', 500, 0),
  card('plan', 'Plan', 500, 240),
  card('deliver', 'Deliver', 760, 120),
  {
    id: 'wall',
    type: 'rectangle',
    bounds: { x: 640, y: 96, width: 60, height: 100 },
    labels: [
      { id: 'wall-label', text: 'Hold', position: { x: 0, y: 0 }, layout: 'centered-inside' },
    ],
  },
];

const FLOWS: [string, string, DiagramConnectorInput['type']][] = [
  ['request', 'review', 'orthogonal'],
  ['request', 'estimate', 'orthogonal'],
  ['review', 'approve', 'orthogonal'],
  ['estimate', 'plan', 'orthogonal'],
  ['approve', 'deliver', 'orthogonal'],
  ['plan', 'deliver', 'polyline'],
];

@Component({
  selector: 'diagram-rounded-corners-example',
  imports: [TxDiagram, TxDiagramViewport, TxSlider, FormsModule],
  template: `
    <div class="layout">
      <div class="toolbar">
        <span class="caption" id="rounded-corners-radius">Corner radius</span>
        <tx-slider
          class="slider"
          ariaLabelledBy="rounded-corners-radius"
          [min]="0"
          [max]="32"
          [(ngModel)]="radius"
        />
        <span class="value">{{ radius() }}</span>
      </div>
      <tx-diagram [value]="flow()">
        <tx-diagram-viewport label="Rounded connectors" autoFit class="canvas" />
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
    .toolbar {
      display: flex;
      align-items: center;
      gap: var(--tx-space-3);
    }
    .caption {
      font-size: var(--tx-font-size-sm);
    }
    .slider {
      width: 14rem;
    }
    .value {
      min-width: 2ch;
      font-size: var(--tx-font-size-sm);
      font-variant-numeric: tabular-nums;
    }
    .canvas {
      height: 30rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramRoundedCornersExample {
  readonly radius = signal(16);
  readonly flow = computed<DiagramModelInput>(() => ({
    nodes: STEPS,
    connectors: FLOWS.map(([source, target, type]) => ({
      id: `${source}-${target}`,
      type,
      cornerRadius: this.radius(),
      source: { kind: 'node', nodeId: source },
      target: { kind: 'node', nodeId: target },
      targetDecorator: { kind: 'arrow', size: 9 },
      ...(type === 'polyline'
        ? {
            waypoints: [
              { x: 730, y: 266 },
              { x: 730, y: 172 },
            ],
          }
        : {}),
    })),
  }));
}
