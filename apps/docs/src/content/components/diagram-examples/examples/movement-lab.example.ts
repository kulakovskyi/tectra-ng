import { ChangeDetectionStrategy, Component, computed, viewChild } from '@angular/core';
import { TxDiagram, TxDiagramCommand, TxDiagramViewport } from '@tectra-ng/diagram';
import { TxDiagramOutput } from '@tectra-ng/diagram/export';
import type { DiagramEditCommand, DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';

const card = (id: string, text: string, x: number, y: number, width = 120, height = 56) => ({
  id,
  type: 'rectangle',
  bounds: { x, y, width, height },
  labels: [
    { id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' as const },
  ],
});

const BOARD: DiagramModelInput = {
  nodes: [
    card('north', 'North', 20, 30),
    card('east', 'East', 230, 110, 140, 70),
    card('south', 'South', 90, 230),
    card('west', 'West', 390, 10, 100, 48),
    card('centre', 'Centre', 300, 250, 160, 60),
  ],
  connectors: [
    {
      id: 'north-east',
      type: 'straight',
      source: { kind: 'node', nodeId: 'north' },
      target: { kind: 'node', nodeId: 'east' },
    },
    {
      id: 'east-centre',
      type: 'straight',
      source: { kind: 'node', nodeId: 'east' },
      target: { kind: 'node', nodeId: 'centre' },
    },
  ],
};

interface Tool {
  readonly label: string;
  readonly icon?: string;
  readonly command: DiagramEditCommand;
  readonly needs: number;
}

@Component({
  selector: 'diagram-examples-movement-lab-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramCommand, TxDiagramOutput, TxButton],
  template: `
    <tx-diagram #diagram [value]="board">
      <div class="layout">
        @for (group of groups; track group.name) {
          <div class="toolbar" role="group" [attr.aria-label]="group.name">
            <span class="caption">{{ group.name }}</span>
            @for (tool of group.tools; track tool.label) {
              <button
                txButton
                size="small"
                severity="secondary"
                [label]="tool.label"
                [disabled]="count() < tool.needs"
                (click)="run(tool.command)"
              ></button>
            }
          </div>
        }
        <div class="toolbar">
          <button
            txButton
            size="small"
            severity="secondary"
            label="Select all"
            (click)="selectAll()"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            icon="undo"
            aria-label="Undo"
            txDiagramCommand="undo"
            #undo="txDiagramCommand"
            [disabled]="!undo.available()"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            icon="redo"
            aria-label="Redo"
            txDiagramCommand="redo"
            #redo="txDiagramCommand"
            [disabled]="!redo.available()"
          ></button>
          <span class="caption" role="status">{{ count() }} selected</span>
        </div>
        <tx-diagram-viewport label="Movement lab" autoFit class="canvas" />
        <tx-diagram-output [for]="diagram" filename="movement-lab" [formats]="formats" />
      </div>
    </tx-diagram>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .layout {
      display: grid;
      gap: var(--tx-space-2);
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--tx-space-2);
    }
    .caption {
      min-width: 5.5rem;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
    .canvas {
      height: 28rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExamplesMovementLabExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  readonly board = BOARD;
  readonly formats = ['svg', 'png'] as const;
  readonly groups: { name: string; tools: Tool[] }[] = [
    {
      name: 'Align',
      tools: [
        { label: 'Left', command: { kind: 'align', axis: 'x', edge: 'start' }, needs: 2 },
        { label: 'Centre', command: { kind: 'align', axis: 'x', edge: 'center' }, needs: 2 },
        { label: 'Right', command: { kind: 'align', axis: 'x', edge: 'end' }, needs: 2 },
        { label: 'Top', command: { kind: 'align', axis: 'y', edge: 'start' }, needs: 2 },
        { label: 'Middle', command: { kind: 'align', axis: 'y', edge: 'center' }, needs: 2 },
        { label: 'Bottom', command: { kind: 'align', axis: 'y', edge: 'end' }, needs: 2 },
      ],
    },
    {
      name: 'Spread',
      tools: [
        { label: 'Across', command: { kind: 'distribute', axis: 'x' }, needs: 3 },
        { label: 'Down', command: { kind: 'distribute', axis: 'y' }, needs: 3 },
        { label: 'Same size', command: { kind: 'size', width: 120, height: 56 }, needs: 1 },
      ],
    },
    {
      name: 'Move',
      tools: [
        { label: '← 20', command: { kind: 'move', delta: { x: -20, y: 0 } }, needs: 1 },
        { label: '→ 20', command: { kind: 'move', delta: { x: 20, y: 0 } }, needs: 1 },
        { label: 'Rotate 15°', command: { kind: 'rotate', degrees: 15 }, needs: 1 },
        { label: 'To front', command: { kind: 'order', direction: 'front' }, needs: 1 },
      ],
    },
  ];
  readonly count = computed(() => this.diagram().interaction()?.selectedIds.length ?? 0);

  run(command: DiagramEditCommand): void {
    const diagram = this.diagram();
    diagram.editor()?.edit(command, diagram.interaction()?.selectedIds ?? []);
  }

  selectAll(): void {
    this.diagram()
      .session()
      ?.select(this.board.nodes.map((node) => node.id));
  }
}
