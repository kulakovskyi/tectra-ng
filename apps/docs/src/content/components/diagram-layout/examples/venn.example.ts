import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramNodeTemplate, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  TxDiagramLayout,
  type DiagramLayoutOptions,
  vennDiagramLayout,
} from '@tectra-ng/diagram/layout';
import type { DiagramModelInput, DiagramNode, DiagramNodeInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const circle = (id: string, text: string, size: number): DiagramNodeInput => ({
  id,
  type: 'ellipse',
  bounds: { x: 0, y: 0, width: size, height: size },
  data: { name: text },
});
const person = (id: string, text: string): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  bounds: { x: 0, y: 0, width: 72, height: 28 },
  labels: [{ id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
});

const PEOPLE: [string, string, string[]][] = [
  ['jordan', 'Jordan', ['design', 'code']],
  ['ada', 'Ada', ['design']],
  ['linus', 'Linus', ['code']],
  ['grace', 'Grace', ['design', 'code', 'research']],
  ['rosa', 'Rosa', ['research']],
  ['morgan', 'Morgan', []],
];

@Component({
  selector: 'diagram-layout-venn-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramNodeTemplate,
    TxDiagramLayout,
    TxButton,
    TxSelectButton,
    FormsModule,
  ],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-select-button
          ariaLabel="Sets"
          size="small"
          [options]="counts"
          [allowEmpty]="false"
          [(ngModel)]="count"
        />
        <button
          txButton
          size="small"
          icon="sitemap"
          label="Run layout"
          (click)="arrange()"
        ></button>
      </div>
      @for (current of [count()]; track current) {
        <tx-diagram
          #diagram
          [value]="model()"
          [txDiagramLayout]="options()"
          [provider]="venn"
          #layout="txDiagramLayout"
        >
          <ng-template txDiagramNode="ellipse" let-node>
            <div class="set" [attr.data-set]="node.id">
              <span class="set-name">{{ nameOf(node) }}</span>
            </div>
          </ng-template>
          <tx-diagram-viewport label="Skills overlap" autoFit class="canvas" />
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
    .set {
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      border: 1.5px solid var(--tx-primary-base);
      border-radius: 50%;
      background: color-mix(in srgb, var(--tx-primary-base) 10%, transparent);
    }
    .set[data-set='code'] {
      border-color: var(--tx-success-base);
      background: color-mix(in srgb, var(--tx-success-base) 10%, transparent);
    }
    .set[data-set='research'] {
      border-color: var(--tx-warn-base);
      background: color-mix(in srgb, var(--tx-warn-base) 10%, transparent);
    }
    .set-name {
      position: absolute;
      top: 8%;
      left: 50%;
      transform: translateX(-50%);
      font-size: var(--tx-font-size-sm);
      font-weight: 600;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramLayoutVennExample {
  private readonly diagram = viewChild<TxDiagram>('diagram');
  private readonly layout = viewChild<TxDiagramLayout>('layout');
  readonly venn = vennDiagramLayout;
  readonly counts = [
    { label: 'Two sets', value: 2 },
    { label: 'Three sets', value: 3 },
  ];
  readonly count = signal(2);
  readonly sets = computed(() =>
    this.count() === 2 ? ['design', 'code'] : ['design', 'code', 'research'],
  );
  readonly people = computed(() =>
    PEOPLE.filter(([, , sets]) => this.count() === 3 || !sets.includes('research')),
  );
  readonly model = computed<DiagramModelInput>(() => ({
    nodes: [
      ...this.sets().map((id) =>
        circle(id, id[0].toUpperCase() + id.slice(1), this.count() === 2 ? 260 : 340),
      ),
      ...this.people().map(([id, text], index) => ({
        ...person(id, text),
        bounds: { x: index * 90, y: 300, width: 72, height: 28 },
      })),
    ],
  }));
  readonly options = computed<DiagramLayoutOptions>(() => ({
    venn: { sets: this.sets(), members: this.people().map(([id, , sets]) => ({ id, sets })) },
  }));
  readonly status = computed(() => {
    const state = this.layout()?.state();
    return !state || state.status === 'idle'
      ? 'Run the layout to place every name in its region.'
      : (state.diagnostics[0]?.message ?? 'Every name is in its region.');
  });

  nameOf(node: DiagramNode): string {
    return String(node.data?.['name'] ?? '');
  }

  async arrange(): Promise<void> {
    const state = await this.layout()?.run();
    if (state?.status === 'committed') {
      this.diagram()?.session()?.fit();
    }
  }
}
