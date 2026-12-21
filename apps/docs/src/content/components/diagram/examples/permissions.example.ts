import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type { DiagramEditingOptions, DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

const label = (id: string, text: string) => [
  { id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' as const },
];

@Component({
  selector: 'diagram-permissions-example',
  imports: [TxDiagram, TxDiagramViewport, TxToggleSwitch, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-toggle-switch label="Read only" [(ngModel)]="readOnly" />
        <tx-toggle-switch label="Lock the team" [(ngModel)]="lockTeam" />
      </div>
      <tx-diagram [value]="board" [editingOptions]="policy()">
        <tx-diagram-viewport label="Edit policy" autoFit class="canvas" />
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
      height: 20rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramPermissionsExample {
  readonly readOnly = signal(false);
  readonly lockTeam = signal(true);
  readonly policy = computed<DiagramEditingOptions>(() => ({
    readOnly: this.readOnly(),
    constraints: new Map([
      ['team', { locked: this.lockTeam() }],
      ['fixed', { move: false, rotate: false }],
      ['sized', { minWidth: 120, maxWidth: 260, minHeight: 60, maxHeight: 120, aspectRatio: true }],
    ]),
  }));

  readonly board: DiagramModelInput = {
    nodes: [
      {
        id: 'team',
        type: 'container',
        bounds: { x: 0, y: 0, width: 260, height: 180 },
        labels: [{ id: 'team-label', text: 'Locked with its content', position: { x: 12, y: 18 } }],
      },
      {
        id: 'member',
        type: 'rectangle',
        parentId: 'team',
        bounds: { x: 40, y: 60, width: 160, height: 70 },
        labels: label('member', 'Inside the team'),
      },
      {
        id: 'fixed',
        type: 'rectangle',
        bounds: { x: 330, y: 20, width: 160, height: 70 },
        labels: label('fixed', 'Resize only'),
      },
      {
        id: 'sized',
        type: 'ellipse',
        bounds: { x: 330, y: 130, width: 180, height: 90 },
        labels: label('sized', '120–260 wide, keeps ratio'),
      },
    ],
  };
}
