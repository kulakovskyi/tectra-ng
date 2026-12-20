import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  TxDiagramLayout,
  type DiagramLayoutDirection,
  type DiagramLayoutOptions,
  bracketDiagramLayout,
  familyDiagramLayout,
} from '@tectra-ng/diagram/layout';
import type {
  DiagramConnectorInput,
  DiagramModelInput,
  DiagramNodeInput,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const box = (id: string, text: string, width = 112): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  bounds: { x: 0, y: 0, width, height: 40 },
  labels: [{ id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
});
const union = (id: string): DiagramNodeInput => ({
  id,
  type: 'ellipse',
  bounds: { x: 0, y: 0, width: 14, height: 14 },
});
const line = (source: string, target: string): DiagramConnectorInput => ({
  id: `${source}-${target}`,
  type: 'orthogonal',
  source: { kind: 'node', nodeId: source },
  target: { kind: 'node', nodeId: target },
});

const BRACKET: DiagramModelInput = {
  nodes: [
    box('owls', 'Owls'),
    box('foxes', 'Foxes'),
    box('otters', 'Otters'),
    box('falcons', 'Falcons'),
    box('quarter', 'Quarter-final'),
    box('semi', 'Semi-final'),
    box('final', 'Final'),
  ],
  connectors: [
    line('owls', 'quarter'),
    line('foxes', 'quarter'),
    line('quarter', 'semi'),
    line('falcons', 'semi'),
    line('semi', 'final'),
    line('otters', 'final'),
  ],
};

const FAMILY: DiagramModelInput = {
  nodes: [
    box('alex', 'Alex'),
    box('riley', 'Riley'),
    box('casey', 'Casey'),
    box('sam', 'Sam'),
    box('taylor', 'Taylor'),
    box('morgan', 'Morgan'),
    union('union-1'),
    union('union-2'),
  ],
  connectors: [
    line('alex', 'union-1'),
    line('riley', 'union-1'),
    line('union-1', 'sam'),
    line('riley', 'union-2'),
    line('casey', 'union-2'),
    line('union-2', 'taylor'),
  ],
};

@Component({
  selector: 'diagram-layout-bracket-and-family-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramLayout, TxButton, TxSelectButton, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-select-button
          ariaLabel="Layout"
          size="small"
          [options]="kinds"
          [allowEmpty]="false"
          [(ngModel)]="kind"
        />
        <tx-select-button
          ariaLabel="Direction"
          size="small"
          [options]="directions"
          [allowEmpty]="false"
          [(ngModel)]="direction"
        />
        <button
          txButton
          size="small"
          icon="sitemap"
          label="Run layout"
          (click)="arrange()"
        ></button>
      </div>
      @if (kind() === 'bracket') {
        <tx-diagram
          #diagram
          [value]="bracket"
          [txDiagramLayout]="options()"
          [provider]="bracketLayout"
          #layout="txDiagramLayout"
        >
          <tx-diagram-viewport label="Tournament bracket" autoFit class="canvas" />
        </tx-diagram>
      } @else {
        <tx-diagram
          #diagram
          [value]="family"
          [txDiagramLayout]="options()"
          [provider]="familyLayout"
          #layout="txDiagramLayout"
        >
          <tx-diagram-viewport label="Family tree" autoFit class="canvas" />
        </tx-diagram>
      }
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
export default class DiagramLayoutBracketAndFamilyExample {
  private readonly diagram = viewChild<TxDiagram>('diagram');
  private readonly layout = viewChild<TxDiagramLayout>('layout');
  readonly bracket = BRACKET;
  readonly family = FAMILY;
  readonly bracketLayout = bracketDiagramLayout;
  readonly familyLayout = familyDiagramLayout;
  readonly kinds = [
    { label: 'Bracket', value: 'bracket' },
    { label: 'Family', value: 'family' },
  ];
  readonly directions = [
    { label: 'Down', value: 'down' },
    { label: 'Right', value: 'right' },
    { label: 'Up', value: 'up' },
    { label: 'Left', value: 'left' },
  ];
  readonly kind = signal<'bracket' | 'family'>('bracket');
  readonly direction = signal<DiagramLayoutDirection>('right');
  readonly options = computed<DiagramLayoutOptions>(() =>
    this.kind() === 'bracket'
      ? {
          direction: this.direction(),
          bracket: { leafOrder: ['owls', 'foxes', 'falcons', 'otters'] },
        }
      : {
          direction: this.direction(),
          family: {
            unions: [
              { junctionId: 'union-1', partnerIds: ['alex', 'riley'], childIds: ['sam'] },
              { junctionId: 'union-2', partnerIds: ['riley', 'casey'], childIds: ['taylor'] },
            ],
          },
        },
  );
  readonly status = computed(() => {
    const state = this.layout()?.state();
    return !state || state.status === 'idle'
      ? 'Pick a layout and a direction, then run it.'
      : (state.diagnostics[0]?.message ??
          (state.status === 'noop' ? 'Everything is already in place.' : 'Arranged.'));
  });

  async arrange(): Promise<void> {
    const state = await this.layout()?.run();
    if (state?.status === 'committed') {
      this.diagram()?.session()?.fit();
    }
  }
}
