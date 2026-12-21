import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramCommand, TxDiagramViewport } from '@tectra-ng/diagram';
import type { DiagramAidOptions, DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

const text = (id: string, value: string) => [
  { id: `${id}-label`, text: value, position: { x: 0, y: 0 }, layout: 'centered-inside' as const },
];

const BOARD: DiagramModelInput = {
  nodes: [
    {
      id: 'note',
      type: 'note',
      rotation: -2,
      bounds: { x: 0, y: 0, width: 170, height: 120 },
      labels: text('note', 'Ideas for the next sprint'),
    },
    {
      id: 'search',
      type: 'rectangle',
      bounds: { x: 260, y: 30, width: 150, height: 64 },
      labels: text('search', 'Faster search'),
    },
    {
      id: 'export',
      type: 'ellipse',
      bounds: { x: 480, y: 20, width: 150, height: 84 },
      labels: text('export', 'Export to PDF'),
    },
    {
      id: 'keep',
      type: 'diamond',
      bounds: { x: 300, y: 170, width: 140, height: 100 },
      labels: text('keep', 'Keep both?'),
    },
  ],
  connectors: [
    {
      id: 'note-search',
      type: 'straight',
      source: { kind: 'node', nodeId: 'note' },
      target: { kind: 'node', nodeId: 'search' },
      targetDecorator: { kind: 'arrow', size: 9 },
    },
    {
      id: 'search-keep',
      type: 'straight',
      source: { kind: 'node', nodeId: 'search' },
      target: { kind: 'node', nodeId: 'keep' },
      targetDecorator: { kind: 'arrow', size: 9 },
    },
    {
      id: 'export-keep',
      type: 'straight',
      source: { kind: 'node', nodeId: 'export' },
      target: { kind: 'node', nodeId: 'keep' },
      targetDecorator: { kind: 'arrow', size: 9 },
    },
  ],
};

@Component({
  selector: 'diagram-showcase-drawing-board-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramCommand,
    TxButton,
    TxSelectButton,
    TxToggleSwitch,
    FormsModule,
  ],
  template: `
    <tx-diagram #diagram [value]="board" connectionType="straight" [(aidOptions)]="aids">
      <div class="layout">
        <div class="toolbar">
          <tx-select-button
            ariaLabel="Tool"
            size="small"
            [options]="tools"
            [allowEmpty]="false"
            [ngModel]="tool()"
            (ngModelChange)="setTool($event)"
          />
          <tx-toggle-switch
            label="Grid"
            [ngModel]="aids().grid"
            (ngModelChange)="setAid('grid', $event)"
          />
          <tx-toggle-switch
            label="Snap"
            [ngModel]="aids().snap"
            (ngModelChange)="setAid('snap', $event)"
          />
        </div>
        <tx-diagram-viewport label="Drawing board" autoFit class="canvas" />
        <div class="toolbar bar">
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
          <span class="hint">{{ hint() }}</span>
          <button
            txButton
            size="small"
            severity="secondary"
            icon="minus"
            aria-label="Zoom out"
            txDiagramCommand="zoom-out"
          ></button>
          <span class="zoom">{{ zoom() }}</span>
          <button
            txButton
            size="small"
            severity="secondary"
            icon="plus"
            aria-label="Zoom in"
            txDiagramCommand="zoom-in"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            label="Fit"
            txDiagramCommand="fit"
          ></button>
        </div>
      </div>
    </tx-diagram>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--tx-space-2);
    }
    .toolbar tx-select {
      width: 15rem;
    }
    .layout {
      display: grid;
      gap: var(--tx-space-3);
    }
    .canvas {
      height: 34rem;
    }
    .hint {
      flex: 1;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
    .zoom {
      min-width: 3rem;
      text-align: center;
      font-size: var(--tx-font-size-sm);
      font-variant-numeric: tabular-nums;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramShowcaseDrawingBoardExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  readonly board = BOARD;
  readonly aids = signal<DiagramAidOptions>({ snap: true, grid: true });
  readonly tools = [
    { label: 'Select', value: 'select' },
    { label: 'Pan', value: 'pan' },
    { label: 'Rectangle', value: 'rectangle' },
    { label: 'Ellipse', value: 'ellipse' },
    { label: 'Diamond', value: 'diamond' },
    { label: 'Text', value: 'text' },
    { label: 'Note', value: 'note' },
    { label: 'Connect', value: 'connect' },
  ];
  readonly state = computed(() => this.diagram().interaction());
  readonly tool = computed(() => this.state()?.drawing?.type ?? this.state()?.tool ?? 'select');
  readonly zoom = computed(() => `${Math.round((this.state()?.viewport.zoom ?? 1) * 100)}%`);
  readonly hint = computed(() => {
    const tool = this.tool();
    if (tool === 'connect') {
      return 'Drag from one shape to another to connect them.';
    }
    if (tool === 'select' || tool === 'pan') {
      return 'Double-click a shape to edit its text.';
    }
    return 'Drag on the canvas, or press Enter, to place it.';
  });

  setTool(tool: string): void {
    const session = this.diagram().session();
    if (tool === 'select' || tool === 'pan' || tool === 'connect') {
      session?.setDrawingTool(null);
      session?.setTool(tool);
    } else {
      session?.setTool('select');
      session?.setDrawingTool({ type: tool });
    }
  }

  setAid(key: 'grid' | 'snap', value: boolean): void {
    this.aids.update((aids) => ({ ...aids, [key]: value }));
  }
}
