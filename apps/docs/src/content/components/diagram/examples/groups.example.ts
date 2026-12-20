import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type {
  DiagramContainer,
  DiagramModelInput,
  DiagramNodeInput,
  DiagramStructureCommand,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelect } from '@tectra-ng/ui/select';

const card = (
  id: string,
  text: string,
  x: number,
  y: number,
  extra: Partial<DiagramNodeInput> = {},
): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  bounds: { x, y, width: 130, height: 56 },
  labels: [{ id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
  ...extra,
});

@Component({
  selector: 'diagram-groups-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton, TxSelect, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <button
          txButton
          size="small"
          severity="secondary"
          label="Group selection"
          [disabled]="count() === 0"
          (click)="run({ kind: 'group', ids: selection() })"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Ungroup"
          [disabled]="count() !== 1"
          (click)="run({ kind: 'ungroup', id: selection()[0] })"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Move into team"
          [disabled]="count() === 0"
          (click)="run({ kind: 'reparent', ids: selection(), parentId: 'team' })"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Move out"
          [disabled]="count() === 0"
          (click)="run({ kind: 'reparent', ids: selection(), parentId: null })"
        ></button>
        <tx-select
          class="control"
          ariaLabel="Team behaviour"
          size="small"
          [options]="behaviours"
          [(ngModel)]="behaviour"
          (ngModelChange)="apply($event)"
        />
      </div>
      <tx-diagram #diagram [value]="board">
        <tx-diagram-viewport label="Groups and containers" autoFit class="canvas" />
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
    .control {
      width: 13rem;
    }
    .canvas {
      height: 24rem;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramGroupsExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  readonly message = signal('Select cards, then group them or move them into the team.');

  readonly behaviours: { label: string; value: string; container: DiagramContainer }[] = [
    { label: 'Fixed size', value: 'fixed', container: { padding: 12 } },
    {
      label: 'Size to children',
      value: 'children',
      container: { sizing: 'children', padding: 16 },
    },
    { label: 'Clip children', value: 'clip', container: { clip: true } },
    {
      label: 'Keep children inside',
      value: 'inside',
      container: { containment: 'inside', padding: 8 },
    },
    { label: 'Collapsed', value: 'collapsed', container: { collapsed: true } },
  ];
  readonly behaviour = signal('fixed');

  readonly board: DiagramModelInput = {
    nodes: [
      {
        id: 'team',
        type: 'container',
        rotation: 8,
        bounds: { x: 300, y: 0, width: 280, height: 220 },
        container: { padding: 12 },
        labels: [{ id: 'team-label', text: 'Review team', position: { x: 12, y: 18 } }],
      },
      card('lead', 'Team lead', 70, 60, { parentId: 'team' }),
      card('draft', 'Draft', 0, 0),
      card('check', 'Check', 0, 120),
      card('ship', 'Ship', 680, 80),
    ],
    connectors: [
      {
        id: 'draft-check',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'draft' },
        target: { kind: 'node', nodeId: 'check' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'lead-ship',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'lead' },
        target: { kind: 'node', nodeId: 'ship' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
    ],
  };

  readonly selection = computed(
    () =>
      this.diagram()
        .interaction()
        ?.selectedIds.filter((id) => this.diagram().scene()?.nodes.has(id)) ?? [],
  );
  readonly count = computed(() => this.selection().length);
  readonly status = computed(() => {
    const team = this.diagram().scene()?.nodes.get('team');
    const inside =
      this.diagram()
        .model()
        ?.nodes.filter((node) => node.parentId === 'team').length ?? 0;
    return `${this.message()} · team holds ${inside} · ${team ? `${Math.round(team.localBounds.width)} × ${Math.round(team.localBounds.height)}` : 'gone'}`;
  });

  run(command: DiagramStructureCommand): void {
    const result = this.diagram().structure()?.execute(command);
    this.message.set(
      result?.status === 'committed'
        ? `${command.kind} done`
        : (result?.diagnostics[0]?.message ?? 'Not available'),
    );
    if (result?.createdIds.length) {
      this.diagram().session()?.select(result.createdIds);
    }
  }

  apply(value: string): void {
    const container = this.behaviours.find((item) => item.value === value)?.container ?? {};
    this.run({ kind: 'container', id: 'team', value: container });
  }
}
