import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type {
  DiagramAidOptions,
  DiagramEditCommand,
  DiagramModelInput,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';
import { FormsModule } from '@angular/forms';

const label = (id: string, text: string) => [
  { id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' as const },
];

@Component({
  selector: 'diagram-editing-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton, TxSelectButton, TxToggleSwitch, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-select-button
          ariaLabel="Tool"
          size="small"
          [options]="tools"
          [allowEmpty]="false"
          [ngModel]="tool()"
          (ngModelChange)="setTool($event)"
        />
        <tx-toggle-switch
          label="Snap"
          [ngModel]="aids().snap"
          (ngModelChange)="setAid('snap', $event)"
        />
        <tx-toggle-switch
          label="Rulers"
          [ngModel]="aids().rulers"
          (ngModelChange)="setAid('rulers', $event)"
        />
        <button
          txButton
          size="small"
          severity="secondary"
          icon="plus"
          label="Add note"
          (click)="diagram.insert({ type: 'note' })"
        ></button>
      </div>
      <div class="flex">
        <button
          txButton
          size="small"
          severity="secondary"
          icon="undo"
          aria-label="Undo"
          [disabled]="!canUndo()"
          (click)="history('undo')"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          icon="redo"
          aria-label="Redo"
          [disabled]="!canRedo()"
          (click)="history('redo')"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Align tops"
          [disabled]="count() < 2"
          (click)="edit({ kind: 'align', axis: 'y', edge: 'start' })"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Distribute"
          [disabled]="count() < 3"
          (click)="edit({ kind: 'distribute', axis: 'x' })"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="To front"
          [disabled]="count() < 1"
          (click)="edit({ kind: 'order', direction: 'front' })"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Duplicate"
          [disabled]="count() < 1"
          (click)="edit({ kind: 'duplicate' })"
        ></button>
        <button
          txButton
          size="small"
          severity="danger"
          variant="text"
          icon="trash"
          aria-label="Delete"
          [disabled]="count() < 1"
          (click)="edit({ kind: 'delete' })"
        ></button>
      </div>
      <tx-diagram #diagram [value]="board" [(aidOptions)]="aids">
        <tx-diagram-viewport label="Editable board" autoFit class="canvas" />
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
      height: 26rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramEditingExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private sequence = 0;

  readonly tools = [
    { label: 'Select', value: 'select' },
    { label: 'Rectangle', value: 'rectangle' },
    { label: 'Ellipse', value: 'ellipse' },
    { label: 'Diamond', value: 'diamond' },
    { label: 'Text', value: 'text' },
    { label: 'Note', value: 'note' },
  ];
  readonly aids = signal<DiagramAidOptions>({ snap: true, rulers: false });

  readonly state = computed(() => this.diagram().interaction());
  readonly tool = computed(() => this.state()?.drawing?.type ?? 'select');
  readonly count = computed(() => this.state()?.selectedIds.length ?? 0);
  readonly canUndo = computed(() => {
    this.diagram().model();
    return !!this.diagram().activeStore()?.canUndo;
  });
  readonly canRedo = computed(() => {
    this.diagram().model();
    return !!this.diagram().activeStore()?.canRedo;
  });

  readonly board: DiagramModelInput = {
    nodes: [
      {
        id: 'idea',
        type: 'note',
        rotation: -3,
        bounds: { x: 0, y: 0, width: 160, height: 120 },
        labels: label('idea', 'Start with a thought'),
      },
      {
        id: 'plan',
        type: 'rectangle',
        bounds: { x: 240, y: 30, width: 160, height: 70 },
        labels: label('plan', 'Make a plan'),
      },
      {
        id: 'check',
        type: 'diamond',
        bounds: { x: 470, y: 10, width: 130, height: 110 },
        labels: label('check', 'Worth it?'),
      },
      {
        id: 'title',
        type: 'text',
        bounds: { x: 0, y: -80, width: 300, height: 40 },
        labels: [
          {
            id: 'title-label',
            text: 'Sketch board',
            position: { x: 0, y: 20 },
            verticalAlign: 'middle',
            font: { size: 22, weight: 700 },
          },
        ],
      },
    ],
    connectors: [
      {
        id: 'idea-plan',
        type: 'bezier',
        source: { kind: 'node', nodeId: 'idea' },
        target: { kind: 'node', nodeId: 'plan' },
        targetDecorator: { kind: 'arrow', size: 9 },
      },
      {
        id: 'plan-check',
        type: 'straight',
        source: { kind: 'node', nodeId: 'plan' },
        target: { kind: 'node', nodeId: 'check' },
        targetDecorator: { kind: 'arrow', size: 9 },
      },
    ],
  };

  setAid(key: 'snap' | 'rulers', value: boolean): void {
    this.aids.update((aids) => ({ ...aids, [key]: value }));
  }

  setTool(tool: string): void {
    const session = this.diagram().session();
    if (tool === 'select') {
      session?.setDrawingTool(null);
    } else {
      session?.setDrawingTool({ type: tool });
    }
  }

  edit(command: DiagramEditCommand): void {
    const diagram = this.diagram();
    const ids = diagram.interaction()?.selectedIds ?? [];
    const result = diagram.editor()?.edit(command, ids);
    if (result?.createdIds.length) {
      diagram.session()?.select(result.createdIds);
    }
  }

  history(direction: 'undo' | 'redo'): void {
    this.sequence += 1;
    const store = this.diagram().activeStore();
    if (direction === 'undo') {
      store?.undo(`undo-${this.sequence}`);
    } else {
      store?.redo(`redo-${this.sequence}`);
    }
  }
}
