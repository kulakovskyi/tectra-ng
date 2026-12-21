import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  TxDiagram,
  TxDiagramCommand,
  TxDiagramNodeTemplate,
  TxDiagramViewport,
} from '@tectra-ng/diagram';
import { TxDiagramOutput } from '@tectra-ng/diagram/export';
import {
  TxDiagramLayout,
  type DiagramLayoutOptions,
  treeDiagramLayout,
} from '@tectra-ng/diagram/layout';
import {
  type DiagramNode,
  type DiagramSceneSettings,
  type DiagramStore,
  createDiagramStore,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const PEOPLE: [string, string | null, string, string][] = [
  ['ceo', null, 'Rita Holm', 'Director'],
  ['ops', 'ceo', 'Jon Vik', 'Operations'],
  ['eng', 'ceo', 'Ada Moss', 'Engineering'],
  ['sales', 'ceo', 'Leo Brun', 'Sales'],
  ['ops-1', 'ops', 'Eva Lind', 'Logistics'],
  ['ops-2', 'ops', 'Max Ek', 'Facilities'],
  ['eng-1', 'eng', 'Ida Sand', 'Platform'],
  ['eng-2', 'eng', 'Tor Berg', 'Apps'],
  ['eng-3', 'eng', 'Mia Dahl', 'Quality'],
  ['sales-1', 'sales', 'Ola Strand', 'North'],
  ['sales-2', 'sales', 'Siv Nord', 'South'],
];

const reportsOf = (lead: string) =>
  PEOPLE.filter(([, parent]) => parent === lead).map(([id]) => id);

function place(): Map<string, { x: number; y: number }> {
  const spots = new Map<string, { x: number; y: number }>();
  let leaf = 0;
  const visit = (id: string, depth: number): number => {
    const reports = reportsOf(id);
    const x = reports.length
      ? reports.map((report) => visit(report, depth + 1)).reduce((sum, value) => sum + value, 0) /
        reports.length
      : leaf++ * 180;
    spots.set(id, { x, y: depth * 110 });
    return x;
  };
  visit('ceo', 0);
  return spots;
}

const person = (id: string, spot = { x: 0, y: 0 }) => {
  const [, , name, role] = PEOPLE.find(([key]) => key === id) ?? [];
  return {
    id,
    type: 'person',
    bounds: { ...spot, width: 150, height: 56 },
    data: { name: name ?? '', role: role ?? '' },
  };
};
const line = (lead: string, id: string) => ({
  id: `${lead}-${id}`,
  type: 'orthogonal' as const,
  cornerRadius: 12,
  source: { kind: 'node' as const, nodeId: lead },
  target: { kind: 'node' as const, nodeId: id },
});

function createOrg(): DiagramStore {
  const spots = place();
  const created = createDiagramStore({
    nodes: PEOPLE.map(([id]) => person(id, spots.get(id))),
    connectors: PEOPLE.filter(([, lead]) => lead).map(([id, lead]) => line(lead as string, id)),
  });
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  return created.value;
}

@Component({
  selector: 'diagram-examples-org-chart-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramNodeTemplate,
    TxDiagramCommand,
    TxDiagramLayout,
    TxDiagramOutput,
    TxButton,
    TxSelectButton,
    FormsModule,
  ],
  template: `
    <tx-diagram
      #diagram
      [store]="store"
      [txDiagramLayout]="options()"
      [provider]="tree"
      [sceneOptions]="settings()"
      #layout="txDiagramLayout"
    >
      <ng-template txDiagramNode="person" let-node>
        <div class="person" [class.folded]="collapsed().has(node.id)">
          <div class="who">
            <strong>{{ node.data?.['name'] }}</strong>
            <span>{{ node.data?.['role'] }}</span>
          </div>
          @if (hasReports(node)) {
            <button
              type="button"
              class="fold"
              tabindex="-1"
              [attr.aria-label]="
                (collapsed().has(node.id)
                  ? 'Show the ' + countOf(node.id) + ' people in the team of '
                  : 'Hide the team of ') + node.data?.['name']
              "
              (pointerdown)="$event.stopPropagation()"
              (click)="fold(node.id)"
            >
              {{ collapsed().has(node.id) ? '+' + countOf(node.id) : '−' }}
            </button>
          }
        </div>
      </ng-template>
      <div class="layout">
        <div class="toolbar">
          <tx-select-button
            ariaLabel="Direction"
            size="small"
            [options]="directions"
            [allowEmpty]="false"
            [ngModel]="options().direction"
            (ngModelChange)="turn($event)"
          />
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
        </div>
        <tx-diagram-viewport label="Org chart" autoFit class="canvas" />
        <tx-diagram-output [for]="diagram" filename="org-chart" [formats]="formats" />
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
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--tx-space-2);
    }
    .canvas {
      height: 30rem;
    }
    .person {
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      height: 100%;
      padding: 8px 10px;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: var(--tx-diagram-node-card-radius);
      background: var(--tx-surface-card);
    }
    .folded {
      border-style: dashed;
    }
    .who {
      display: grid;
      font-size: 12px;
    }
    .who span {
      color: var(--tx-text-muted);
    }
    .fold {
      min-width: 28px;
      height: 24px;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: 12px;
      background: var(--tx-surface-ground, transparent);
      color: var(--tx-text-primary);
      font: inherit;
      font-size: 12px;
      cursor: pointer;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExamplesOrgChartExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private readonly layout = viewChild.required<TxDiagramLayout>('layout');
  readonly store = createOrg();
  readonly tree = treeDiagramLayout;
  readonly formats = ['svg', 'png'] as const;
  readonly directions = [
    { label: 'Top down', value: 'down' },
    { label: 'Left to right', value: 'right' },
  ];
  readonly options = signal<DiagramLayoutOptions>({ direction: 'down' });
  readonly settings = computed<DiagramSceneSettings>(() => ({
    routing: {
      bus: { direction: this.options().direction === 'right' ? 'right' : 'down', alignment: 0.5 },
    },
  }));
  readonly collapsed = signal<ReadonlySet<string>>(new Set());
  private edits = 0;

  hasReports(node: DiagramNode): boolean {
    return reportsOf(node.id).length > 0;
  }

  countOf(id: string): number {
    return reportsOf(id).length;
  }

  fold(id: string): void {
    const model = this.store.getSnapshot();
    const layerId = model.layers[0].id;
    const pageId = model.pages[0].id;
    const closing = !this.collapsed().has(id);
    const next = new Set(this.collapsed());
    if (closing) {
      next.add(id);
    } else {
      next.delete(id);
    }
    const shown = new Set<string>();
    const show = (lead: string) => {
      shown.add(lead);
      if (!next.has(lead)) {
        reportsOf(lead).forEach(show);
      }
    };
    show('ceo');
    const present = new Set(model.nodes.map((node) => node.id));
    const lead = model.nodes.find((node) => node.id === id)?.bounds ?? { x: 0, y: 0 };
    this.collapsed.set(next);
    this.edits += 1;
    this.store.transact({
      id: `fold-${this.edits}`,
      origin: { kind: 'user' },
      commands: [
        ...model.connectors
          .filter(
            (connector) => connector.target.kind === 'node' && !shown.has(connector.target.nodeId),
          )
          .map((connector) => ({
            kind: 'remove' as const,
            collection: 'connectors' as const,
            id: connector.id,
          })),
        ...model.nodes
          .filter((node) => !shown.has(node.id))
          .map((node) => ({ kind: 'remove' as const, collection: 'nodes' as const, id: node.id })),
        ...[...shown]
          .filter((key) => !present.has(key))
          .map((key) => ({
            kind: 'add' as const,
            collection: 'nodes' as const,
            record: {
              ...person(key, { x: lead.x, y: lead.y + 110 }),
              pageId,
              layerId,
              rotation: 0,
              ports: [],
              labels: [],
            },
          })),
        ...PEOPLE.filter(([key, parent]) => parent && shown.has(key) && !present.has(key)).map(
          ([key, parent]) => ({
            kind: 'add' as const,
            collection: 'connectors' as const,
            record: { ...line(parent as string, key), pageId, layerId, waypoints: [], labels: [] },
          }),
        ),
      ],
    });
    void this.arrange();
  }

  turn(direction: 'down' | 'right'): void {
    this.options.set({ direction });
    setTimeout(() => void this.arrange());
  }

  private async arrange(): Promise<void> {
    const state = await this.layout().run();
    if (state?.status === 'committed') {
      this.diagram().session()?.fit();
    }
  }
}
