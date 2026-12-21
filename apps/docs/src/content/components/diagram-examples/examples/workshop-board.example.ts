import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  TxDiagram,
  TxDiagramCommand,
  TxDiagramNodeTemplate,
  TxDiagramViewport,
} from '@tectra-ng/diagram';
import { TxDiagramOutput } from '@tectra-ng/diagram/export';
import type { DiagramModelInput, DiagramNode, DiagramNodeInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxInputGroup } from '@tectra-ng/ui/input-group';
import { TxInput } from '@tectra-ng/ui/input';
import { TxSelect } from '@tectra-ng/ui/select';

const COLUMNS: [string, string][] = [
  ['good', 'Went well'],
  ['better', 'To improve'],
  ['ideas', 'Ideas'],
];
const WIDTH = 220;
const GAP = 24;
const NOTE = 64;

const note = (
  id: string,
  column: number,
  row: number,
  text: string,
  votes: number,
): DiagramNodeInput => ({
  id,
  type: 'sticky',
  parentId: COLUMNS[column][0],
  bounds: {
    x: 12,
    y: 48 + row * (NOTE + 10),
    width: WIDTH - 24,
    height: NOTE,
  },
  data: { text, votes },
});

const BOARD: DiagramModelInput = {
  nodes: [
    ...COLUMNS.map(([id, title], index) => ({
      id,
      type: 'rectangle',
      container: { sizing: 'fixed' as const, clip: true },
      bounds: { x: index * (WIDTH + GAP), y: 0, width: WIDTH, height: 400 },
      labels: [{ id: `${id}-label`, text: title, position: { x: 12, y: 20 } }],
    })),
    note('n1', 0, 0, 'Releases went out on time', 3),
    note('n2', 0, 1, 'Pairing on reviews', 1),
    note('n3', 1, 0, 'Flaky end-to-end tests', 4),
    note('n4', 1, 1, 'Long planning meetings', 2),
    note('n5', 2, 0, 'Demo day every month', 2),
  ],
};

@Component({
  selector: 'diagram-examples-workshop-board-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramNodeTemplate,
    TxDiagramCommand,
    TxDiagramOutput,
    TxButton,
    TxInputGroup,
    TxInput,
    TxSelect,
    FormsModule,
  ],
  template: `
    <tx-diagram #diagram [value]="board" (commit)="revision.set($event.revision)">
      <ng-template txDiagramNode="sticky" let-node>
        <div class="sticky">
          <span class="text">{{ node.data?.['text'] }}</span>
          <button
            type="button"
            class="vote"
            tabindex="-1"
            [attr.aria-label]="node.data?.['votes'] + ' votes, vote for ' + node.data?.['text']"
            (pointerdown)="$event.stopPropagation()"
            (click)="vote(node)"
          >
            <span aria-hidden="true">▲</span> {{ node.data?.['votes'] }}
          </button>
        </div>
      </ng-template>
      <div class="layout">
        <div class="toolbar">
          <tx-select size="small" ariaLabel="Column" [options]="columns" [(ngModel)]="column" />
          <tx-input-group size="small" class="add">
            <input
              txInput
              aria-label="Note text"
              placeholder="Write a note"
              [(ngModel)]="draft"
              (keydown.enter)="add()"
            />
            <button
              txButton
              size="small"
              icon="plus"
              label="Add"
              [disabled]="!draft().trim()"
              (click)="add()"
            ></button>
          </tx-input-group>
          <button
            txButton
            size="small"
            severity="secondary"
            label="Sort by votes"
            (click)="sort()"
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
        </div>
        <tx-diagram-viewport label="Retrospective board" autoFit class="canvas" />
        <p class="status" role="status">{{ total() }} votes on {{ notes().length }} notes</p>
        <tx-diagram-output [for]="diagram" filename="retro" [formats]="formats" />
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
    .toolbar tx-select {
      width: 10rem;
    }
    .add {
      width: 20rem;
    }
    .canvas {
      height: 30rem;
    }
    .sticky {
      box-sizing: border-box;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
      height: 100%;
      padding: 8px 10px;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: 6px;
      background: var(--tx-diagram-note-fill, var(--tx-surface-card));
      font-size: 12px;
    }
    .vote {
      flex: none;
      padding: 2px 8px;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: 10px;
      background: var(--tx-surface-card);
      color: var(--tx-text-primary);
      font: inherit;
      font-size: 11px;
      cursor: pointer;
    }
    .status {
      margin: 0;
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExamplesWorkshopBoardExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private edits = 0;
  readonly board = BOARD;
  readonly formats = ['svg', 'png'] as const;
  readonly columns = COLUMNS.map(([value, label]) => ({ label, value }));
  readonly column = signal('ideas');
  readonly draft = signal('');
  readonly revision = signal(0);
  readonly notes = computed(() => {
    this.revision();
    return (this.diagram().model()?.nodes ?? []).filter((node) => node.type === 'sticky');
  });
  readonly total = computed(() =>
    this.notes().reduce((sum, node) => sum + Number(node.data?.['votes'] ?? 0), 0),
  );

  vote(node: DiagramNode): void {
    this.edits += 1;
    this.diagram()
      .activeStore()
      ?.transact({
        id: `vote-${this.edits}`,
        origin: { kind: 'user' },
        commands: [
          {
            kind: 'update',
            collection: 'nodes',
            id: node.id,
            changes: { data: { ...node.data, votes: Number(node.data?.['votes'] ?? 0) + 1 } },
          },
        ],
      });
  }

  add(): void {
    const text = this.draft().trim();
    const store = this.diagram().activeStore();
    const model = store?.getSnapshot();
    if (!text || !store || !model) {
      return;
    }
    const index = COLUMNS.findIndex(([id]) => id === this.column());
    const row = this.notes().filter((node) => node.parentId === this.column()).length;
    this.edits += 1;
    const record = note(`note-${this.edits}`, index, row, text, 0);
    store.transact({
      id: `note-${this.edits}`,
      origin: { kind: 'user' },
      commands: [
        {
          kind: 'add',
          collection: 'nodes',
          record: {
            ...record,
            pageId: model.pages[0].id,
            layerId: model.layers[0].id,
            rotation: 0,
            ports: [],
            labels: [],
            data: record.data ?? {},
          },
        },
      ],
    });
    this.draft.set('');
  }

  sort(): void {
    const store = this.diagram().activeStore();
    if (!store) {
      return;
    }
    this.edits += 1;
    store.transact({
      id: `sort-${this.edits}`,
      origin: { kind: 'user' },
      commands: COLUMNS.flatMap(([id], index) =>
        this.notes()
          .filter((node) => node.parentId === id)
          .sort((a, b) => Number(b.data?.['votes'] ?? 0) - Number(a.data?.['votes'] ?? 0))
          .map((node, row) => ({
            kind: 'update' as const,
            collection: 'nodes' as const,
            id: node.id,
            changes: { bounds: note(node.id, index, row, '', 0).bounds },
          })),
      ),
    });
  }
}
