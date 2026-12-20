import { ChangeDetectionStrategy, Component, computed, viewChild } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';

const box = (id: string, x: number, y: number, type = 'rectangle') => ({
  id,
  type,
  bounds: { x, y, width: 120, height: 60 },
  labels: [
    {
      id: `${id}-label`,
      text: id[0].toUpperCase() + id.slice(1),
      position: { x: 0, y: 0 },
      layout: 'centered-inside' as const,
    },
  ],
});

@Component({
  selector: 'diagram-selection-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton],
  template: `
    <div class="layout">
      <div class="flex">
        <button
          txButton
          size="small"
          severity="secondary"
          label="Select all"
          (click)="session()?.selectAll()"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Clear"
          (click)="session()?.select([])"
        ></button>
        <span class="hint">{{ summary() }}</span>
      </div>
      <tx-diagram #diagram [value]="board">
        <tx-diagram-viewport label="Selectable items" autoFit class="canvas" />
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
      height: 18rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramSelectionExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');

  readonly session = computed(() => this.diagram().session());
  readonly summary = computed(() => {
    const state = this.diagram().interaction();
    const selected = state?.selectedIds.length ? state.selectedIds.join(', ') : 'nothing';
    return `Selected: ${selected} · focus: ${state?.focusedId ?? 'none'}`;
  });

  readonly board: DiagramModelInput = {
    nodes: [
      box('inbox', 0, 0),
      box('triage', 200, 0, 'diamond'),
      box('fix', 400, -60),
      box('close', 400, 60, 'ellipse'),
    ],
    connectors: [
      {
        id: 'to-triage',
        type: 'straight',
        source: { kind: 'node', nodeId: 'inbox' },
        target: { kind: 'node', nodeId: 'triage' },
        targetDecorator: { kind: 'arrow', size: 9 },
      },
      {
        id: 'to-fix',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'triage' },
        target: { kind: 'node', nodeId: 'fix' },
        targetDecorator: { kind: 'arrow', size: 9 },
      },
      {
        id: 'to-close',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'triage' },
        target: { kind: 'node', nodeId: 'close' },
        targetDecorator: { kind: 'arrow', size: 9 },
      },
    ],
  };
}
