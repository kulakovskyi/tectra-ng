import { ChangeDetectionStrategy, Component, computed, viewChild } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';

const label = (id: string, text: string) => [
  { id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' as const },
];

@Component({
  selector: 'diagram-layers-and-containers-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton],
  template: `
    <div class="layout">
      <div class="flex">
        <button
          txButton
          size="small"
          severity="secondary"
          [label]="notesVisible() ? 'Hide notes layer' : 'Show notes layer'"
          (click)="toggleNotes()"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          [label]="collapsed() ? 'Expand team' : 'Collapse team'"
          (click)="toggleTeam()"
        ></button>
      </div>
      <tx-diagram #diagram [value]="board">
        <tx-diagram-viewport label="Layers and containers" autoFit class="canvas" />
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
      height: 22rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramLayersAndContainersExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private sequence = 0;

  readonly notesVisible = computed(
    () =>
      this.diagram()
        .model()
        ?.layers.find((layer) => layer.id === 'notes')?.visible !== false,
  );
  readonly collapsed = computed(
    () =>
      !!this.diagram()
        .model()
        ?.nodes.find((node) => node.id === 'team')?.container?.collapsed,
  );

  readonly board: DiagramModelInput = {
    layers: [
      { id: 'flow', name: 'Flow' },
      { id: 'notes', name: 'Notes' },
    ],
    nodes: [
      {
        id: 'team',
        type: 'container',
        layerId: 'flow',
        bounds: { x: 0, y: 0, width: 300, height: 200 },
        container: { sizing: 'children', padding: 24, clip: true },
        labels: [{ id: 'team-label', text: 'Review team', position: { x: 12, y: 18 } }],
      },
      {
        id: 'draft',
        type: 'rectangle',
        layerId: 'flow',
        parentId: 'team',
        bounds: { x: 24, y: 40, width: 120, height: 56 },
        labels: label('draft', 'Draft'),
      },
      {
        id: 'check',
        type: 'rectangle',
        layerId: 'flow',
        parentId: 'team',
        bounds: { x: 180, y: 110, width: 120, height: 56 },
        labels: label('check', 'Check'),
      },
      {
        id: 'publish',
        type: 'ellipse',
        layerId: 'flow',
        bounds: { x: 460, y: 60, width: 140, height: 70 },
        labels: label('publish', 'Publish'),
      },
      {
        id: 'note',
        type: 'note',
        layerId: 'notes',
        bounds: { x: 440, y: 170, width: 170, height: 80 },
        labels: label('note', 'Publish on Mondays'),
      },
    ],
    connectors: [
      {
        id: 'draft-check',
        type: 'orthogonal',
        layerId: 'flow',
        source: { kind: 'node', nodeId: 'draft' },
        target: { kind: 'node', nodeId: 'check' },
        targetDecorator: { kind: 'arrow', size: 9 },
      },
      {
        id: 'check-publish',
        type: 'orthogonal',
        layerId: 'flow',
        source: { kind: 'node', nodeId: 'check' },
        target: { kind: 'node', nodeId: 'publish' },
        targetDecorator: { kind: 'arrow', size: 9 },
      },
      {
        id: 'note-publish',
        type: 'straight',
        layerId: 'notes',
        source: { kind: 'node', nodeId: 'note' },
        target: { kind: 'node', nodeId: 'publish' },
        strokeDash: [3, 4],
      },
    ],
  };

  toggleNotes(): void {
    this.edit([
      {
        kind: 'update',
        collection: 'layers',
        id: 'notes',
        changes: { visible: !this.notesVisible() },
      },
    ]);
  }

  toggleTeam(): void {
    const team = this.diagram()
      .model()
      ?.nodes.find((node) => node.id === 'team');
    if (team) {
      this.edit([
        {
          kind: 'update',
          collection: 'nodes',
          id: 'team',
          changes: { container: { ...team.container, collapsed: !this.collapsed() } },
        },
      ]);
    }
  }

  private edit(
    commands: Parameters<
      NonNullable<ReturnType<TxDiagram['activeStore']>>['transact']
    >[0]['commands'],
  ): void {
    this.sequence += 1;
    this.diagram()
      .activeStore()
      ?.transact({ id: `layers-${this.sequence}`, origin: { kind: 'user' }, commands });
  }
}
