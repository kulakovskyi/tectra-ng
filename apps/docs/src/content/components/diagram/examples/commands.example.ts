import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TxDiagram, TxDiagramCommand, TxDiagramViewport } from '@tectra-ng/diagram';
import type { DiagramCommandDefinition, DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';

const card = (id: string, text: string, x: number, y: number) => ({
  id,
  type: 'rectangle',
  bounds: { x, y, width: 140, height: 64 },
  labels: [
    { id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' as const },
  ],
});

@Component({
  selector: 'diagram-commands-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramCommand, TxButton],
  template: `
    <tx-diagram [value]="board" [commands]="commands">
      <div class="layout">
        <div class="flex">
          @for (tool of tools; track tool.id) {
            <button
              txButton
              size="small"
              severity="secondary"
              variant="outlined"
              [label]="tool.label"
              [txDiagramCommand]="tool.id"
              #command="txDiagramCommand"
              [disabled]="!command.available()"
            ></button>
          }
        </div>
        <div class="flex">
          @for (item of actions; track item.id) {
            <button
              txButton
              size="small"
              severity="secondary"
              [icon]="item.icon"
              [attr.aria-label]="item.label"
              [txDiagramCommand]="item.id"
              #command="txDiagramCommand"
              [disabled]="!command.available()"
            ></button>
          }
          <button
            txButton
            size="small"
            label="Stamp"
            txDiagramCommand="stamp"
            #stamp="txDiagramCommand"
            [disabled]="!stamp.available()"
          ></button>
        </div>
        <tx-diagram-viewport label="Board with commands" autoFit class="canvas" />
        <p class="status" role="status">
          Stamped {{ stamped() }} time{{ stamped() === 1 ? '' : 's' }}
        </p>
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
      gap: var(--tx-space-3);
    }
    .canvas {
      height: 22rem;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramCommandsExample {
  readonly stamped = signal(0);

  readonly tools = [
    { id: 'select', label: 'Select' },
    { id: 'pan', label: 'Pan' },
    { id: 'connect', label: 'Connect' },
  ];
  readonly actions = [
    { id: 'undo', label: 'Undo', icon: 'undo' },
    { id: 'redo', label: 'Redo', icon: 'redo' },
    { id: 'copy', label: 'Copy', icon: 'copy' },
    { id: 'paste', label: 'Paste', icon: 'clipboard' },
    { id: 'duplicate', label: 'Duplicate', icon: 'clone' },
    { id: 'delete', label: 'Delete', icon: 'trash' },
    { id: 'align-left', label: 'Align left', icon: 'align-left' },
    { id: 'distribute-x', label: 'Distribute horizontally', icon: 'arrows-h' },
    { id: 'zoom-in', label: 'Zoom in', icon: 'search-plus' },
    { id: 'zoom-out', label: 'Zoom out', icon: 'search-minus' },
    { id: 'fit', label: 'Fit', icon: 'expand' },
  ];

  readonly commands: DiagramCommandDefinition[] = [
    {
      id: 'stamp',
      label: 'Stamp',
      shortcuts: ['S'],
      availability: (context) =>
        context.session.state.selectedIds.length > 0
          ? { available: true, diagnostics: [] }
          : {
              available: false,
              diagnostics: [
                { code: 'invalid-command', path: '', message: 'Select something to stamp.' },
              ],
            },
      run: () => this.stamped.update((value) => value + 1),
    },
  ];

  readonly board: DiagramModelInput = {
    nodes: [
      card('one', 'Collect', 0, 0),
      card('two', 'Sort', 220, 60),
      card('three', 'Ship', 440, -20),
    ],
    connectors: [
      {
        id: 'one-two',
        type: 'bezier',
        source: { kind: 'node', nodeId: 'one' },
        target: { kind: 'node', nodeId: 'two' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'two-three',
        type: 'bezier',
        source: { kind: 'node', nodeId: 'two' },
        target: { kind: 'node', nodeId: 'three' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
    ],
  };
}
