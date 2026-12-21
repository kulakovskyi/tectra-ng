import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { TxDiagram, TxDiagramCommand, TxDiagramViewport } from '@tectra-ng/diagram';
import { TxDiagramOutput } from '@tectra-ng/diagram/export';
import {
  type DiagramStore,
  createDiagramStore,
  diagramNotationWarnings,
} from '@tectra-ng/diagram/model';
import { TxDiagramNotationInspector } from '@tectra-ng/diagram/notation';
import {
  DiagramUmlEditor,
  createDiagramUmlModule,
  createDiagramUmlNotation,
} from '@tectra-ng/diagram/uml';
import { TxButton } from '@tectra-ng/ui/button';

const MODULES = [createDiagramUmlModule()];

function createLibrary(): DiagramStore {
  const created = createDiagramStore({ nodes: [] }, { notationModules: MODULES });
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  const editor = new DiagramUmlEditor(created.value);
  editor.addClassifier({
    id: 'item',
    name: 'Item',
    classifier: 'abstract',
    x: 200,
    y: 0,
    attributes: [
      { id: 'title', name: 'title', type: 'string', visibility: 'public' },
      { id: 'year', name: 'year', type: 'number', visibility: 'public' },
    ],
    operations: [
      { id: 'label', name: 'label', returnType: 'string', visibility: 'public', abstract: true },
    ],
  });
  editor.addClassifier({
    id: 'book',
    name: 'Book',
    x: 0,
    y: 240,
    attributes: [{ id: 'isbn', name: 'isbn', type: 'string', visibility: 'private' }],
    operations: [{ id: 'label', name: 'label', returnType: 'string', visibility: 'public' }],
  });
  editor.addClassifier({
    id: 'film',
    name: 'Film',
    x: 300,
    y: 240,
    attributes: [{ id: 'minutes', name: 'minutes', type: 'number', visibility: 'private' }],
    operations: [{ id: 'label', name: 'label', returnType: 'string', visibility: 'public' }],
  });
  editor.addClassifier({
    id: 'loan',
    name: 'Loan',
    x: 560,
    y: 0,
    attributes: [{ id: 'due', name: 'due', type: 'Date', visibility: 'public' }],
    operations: [{ id: 'overdue', name: 'isOverdue', returnType: 'boolean', visibility: 'public' }],
  });
  editor.addClassifier({
    id: 'member',
    name: 'Member',
    x: 560,
    y: 240,
    attributes: [{ id: 'name', name: 'name', type: 'string', visibility: 'public' }],
  });
  editor.connect({ id: 'book-is', sourceId: 'book', targetId: 'item', relation: 'generalization' });
  editor.connect({ id: 'film-is', sourceId: 'film', targetId: 'item', relation: 'generalization' });
  editor.connect({ id: 'loan-item', sourceId: 'loan', targetId: 'item', relation: 'association' });
  editor.connect({
    id: 'member-loans',
    sourceId: 'member',
    targetId: 'loan',
    relation: 'aggregation',
  });
  const clean = createDiagramStore(created.value.getSnapshot(), { notationModules: MODULES });
  return clean.ok ? clean.value : created.value;
}

@Component({
  selector: 'diagram-examples-schema-modeler-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramCommand,
    TxDiagramNotationInspector,
    TxDiagramOutput,
    TxButton,
  ],
  template: `
    <tx-diagram #diagram [store]="store" (commit)="revision.set($event.revision)">
      <div class="layout">
        <div class="main">
          <div class="toolbar">
            <button
              txButton
              size="small"
              icon="plus"
              label="Add class"
              (click)="addClass()"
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
            <span class="status" role="status">{{ warnings() }}</span>
          </div>
          <tx-diagram-viewport label="Library class model" autoFit class="canvas" />
          <tx-diagram-output [for]="diagram" filename="class-model" [formats]="formats" />
        </div>
        <tx-diagram-notation-inspector [notation]="notation" />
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
      grid-template-columns: minmax(0, 1fr);
      gap: var(--tx-space-4);
    }
    .main {
      display: grid;
      gap: var(--tx-space-3);
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--tx-space-2);
    }
    .status {
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
    .canvas {
      height: 30rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExamplesSchemaModelerExample {
  private added = 0;
  readonly store = createLibrary();
  readonly notation = createDiagramUmlNotation();
  readonly formats = ['svg', 'png'] as const;
  readonly revision = signal(0);
  readonly warnings = computed(() => {
    this.revision();
    const count = diagramNotationWarnings(this.store.getSnapshot(), MODULES).length;
    return count ? `${count} notation warnings` : 'No notation warnings';
  });

  addClass(): void {
    this.added += 1;
    new DiagramUmlEditor(this.store).addClassifier({
      id: `class-${this.added}`,
      name: `NewClass${this.added}`,
      x: 860,
      y: (this.added - 1) * 160,
    });
  }
}
