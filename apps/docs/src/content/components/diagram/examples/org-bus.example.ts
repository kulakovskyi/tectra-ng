import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type {
  DiagramBusOptions,
  DiagramModelInput,
  DiagramNodeInput,
  DiagramSceneSettings,
} from '@tectra-ng/diagram/model';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const person = (id: string, name: string, x: number, y: number): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  bounds: { x, y, width: 140, height: 56 },
  labels: [{ id: `${id}-label`, text: name, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
});
const report = (parent: string, child: string) => ({
  id: `${parent}-${child}`,
  type: 'orthogonal' as const,
  source: { kind: 'node' as const, nodeId: parent },
  target: { kind: 'node' as const, nodeId: child },
});

@Component({
  selector: 'diagram-org-bus-example',
  imports: [TxDiagram, TxDiagramViewport, TxSelectButton, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-select-button
          ariaLabel="Bus position"
          size="small"
          [options]="alignments"
          [allowEmpty]="false"
          [(ngModel)]="alignment"
        />
      </div>
      <tx-diagram [value]="team" [sceneOptions]="settings()">
        <tx-diagram-viewport label="Team map" autoFit class="canvas" />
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
      height: 24rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramOrgBusExample {
  readonly alignments = [
    { label: 'Near the lead', value: 0 },
    { label: 'Middle', value: 0.5 },
    { label: 'Near the reports', value: 1 },
  ];
  readonly alignment = signal(0.5);

  readonly settings = computed<DiagramSceneSettings>(() => {
    const bus: DiagramBusOptions = { direction: 'down', alignment: this.alignment() };
    return { routing: { bus } };
  });

  readonly team: DiagramModelInput = {
    nodes: [
      person('lead', 'Head of product', 360, 0),
      person('design', 'Design lead', 60, 140),
      person('eng', 'Engineering lead', 360, 140),
      person('data', 'Data lead', 660, 140),
      person('ui', 'UI designer', 0, 280),
      person('ux', 'UX researcher', 160, 280),
      person('web', 'Web', 320, 280),
      person('apps', 'Apps', 480, 280),
      person('platform', 'Platform', 640, 280),
    ],
    connectors: [
      report('lead', 'design'),
      report('lead', 'eng'),
      report('lead', 'data'),
      report('design', 'ui'),
      report('design', 'ux'),
      report('eng', 'web'),
      report('eng', 'apps'),
      report('eng', 'platform'),
    ],
  };
}
