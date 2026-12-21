import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  DiagramDataController,
  type DiagramDataMapping,
  type DiagramStore,
  createDiagramStore,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';

interface Person {
  readonly id: number;
  readonly name: string;
  readonly lead?: number;
}

const created = createDiagramStore({ nodes: [] });
const store = created.ok ? created.value : (null as unknown as DiagramStore);

const mapping: DiagramDataMapping<Person> = {
  namespace: 'people',
  pageId: 'page',
  layerId: 'layer',
  id: (row) => row.id,
  parentId: (row) => row.lead,
  hierarchy: 'connectors',
  hierarchyConnector: () => ({ type: 'orthogonal', targetDecorator: { kind: 'arrow', size: 8 } }),
  node: (row, context) => ({
    type: 'rectangle',
    bounds: { x: context.depth * 220, y: (row.id % 4) * 100, width: 160, height: 60 },
    labels: [
      {
        id: `${context.id}-label`,
        text: row.name,
        position: { x: 0, y: 0 },
        layout: 'centered-inside',
      },
    ],
  }),
  nodeFields: ['labels'],
};

@Component({
  selector: 'diagram-model-data-binding-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton],
  template: `
    <div class="layout">
      <div class="flex">
        <button txButton size="small" label="Rename Ada" (click)="rename()"></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Add a person"
          (click)="add()"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Remove the last"
          [disabled]="rows().length < 2"
          (click)="remove()"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          icon="undo"
          label="Undo"
          (click)="undo()"
        ></button>
      </div>
      <tx-diagram #diagram [store]="store">
        <tx-diagram-viewport label="Bound people" autoFit class="canvas" />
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
    .canvas {
      height: 20rem;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramModelDataBindingExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private readonly binding = new DiagramDataController(store, mapping);
  private undone = 0;
  readonly store = store;
  readonly rows = signal<Person[]>([
    { id: 1, name: 'Ada' },
    { id: 2, name: 'Grace', lead: 1 },
    { id: 3, name: 'Linus', lead: 1 },
  ]);
  readonly last = signal(this.binding.refresh({ nodes: this.rows() }).status);
  readonly status = computed(
    () =>
      `${this.rows().length} rows · ${this.diagram().model()?.nodes.length ?? 0} nodes · last refresh ${this.last()}`,
  );

  private push(rows: Person[]): void {
    this.rows.set(rows);
    this.last.set(this.binding.refresh({ nodes: rows }).status);
  }

  rename(): void {
    this.push(
      this.rows().map((row) =>
        row.id === 1 ? { ...row, name: row.name === 'Ada' ? 'Ada Lovelace' : 'Ada' } : row,
      ),
    );
  }

  add(): void {
    const id = Math.max(...this.rows().map((row) => row.id)) + 1;
    this.push([...this.rows(), { id, name: `Person ${id}`, lead: 1 }]);
  }

  remove(): void {
    this.push(this.rows().slice(0, -1));
  }

  undo(): void {
    this.undone += 1;
    store.undo(`data-undo-${this.undone}`);
  }
}
