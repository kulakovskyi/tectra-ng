import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { TxCodeHighlight } from '@tectra-ng/code-editor/highlight';
import {
  type DiagramCommand,
  type DiagramStore,
  type DiagramTransactionResult,
  createDiagramStore,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxTag } from '@tectra-ng/ui/tag';

function createStore(): DiagramStore {
  const result = createDiagramStore({
    nodes: [
      { id: 'request', type: 'rectangle', bounds: { x: 0, y: 0, width: 160, height: 80 } },
      { id: 'review', type: 'rectangle', bounds: { x: 240, y: 0, width: 160, height: 80 } },
    ],
    connectors: [
      {
        id: 'flow',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'request' },
        target: { kind: 'node', nodeId: 'review' },
      },
    ],
  });
  if (!result.ok) {
    throw new Error(result.diagnostics[0].message);
  }
  return result.value;
}

@Component({
  selector: 'diagram-model-transactions-example',
  imports: [TxButton, TxTag, TxCodeHighlight],
  template: `
    <div class="layout">
      <div class="flex">
        <button txButton label="Move request" icon="arrow-right" (click)="moveRequest()"></button>
        <button
          txButton
          label="Rotate review"
          severity="secondary"
          (click)="rotateReview()"
        ></button>
        <button
          txButton
          label="Remove request"
          severity="danger"
          variant="outlined"
          (click)="removeRequest()"
        ></button>
      </div>
      <div class="flex">
        <button
          txButton
          label="Undo"
          icon="undo"
          variant="text"
          [disabled]="!state().canUndo"
          (click)="undo()"
        ></button>
        <button
          txButton
          label="Redo"
          icon="redo"
          variant="text"
          [disabled]="!state().canRedo"
          (click)="redo()"
        ></button>
        <tx-tag severity="secondary" [value]="'revision ' + state().revision" />
        <tx-tag severity="secondary" [value]="state().history + ' undo steps'" />
        @if (last(); as result) {
          <tx-tag
            [severity]="result.status === 'committed' ? 'success' : 'danger'"
            [value]="result.status"
          />
        }
      </div>
      @if (last()?.diagnostics?.[0]; as problem) {
        <p class="hint">{{ problem.path }} — {{ problem.message }}</p>
      }
      <tx-code-highlight language="json" [code]="nodes()" ariaLabel="Nodes of the model" />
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
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramModelTransactionsExample {
  private readonly store = createStore();
  private readonly revision = signal(0);
  private sequence = 0;

  readonly last = signal<DiagramTransactionResult | null>(null);
  readonly state = computed(() => {
    this.revision();
    return {
      revision: this.store.revision,
      history: this.store.historySize,
      canUndo: this.store.canUndo,
      canRedo: this.store.canRedo,
    };
  });
  readonly nodes = computed(() => {
    this.revision();
    const nodes = this.store
      .getSnapshot()
      .nodes.map(({ id, bounds, rotation }) => ({ id, bounds, rotation }));
    return JSON.stringify(nodes, null, 2);
  });

  constructor() {
    const stop = this.store.subscribeTransactions((result) => {
      this.last.set(result);
      this.revision.update((value) => value + 1);
    });
    inject(DestroyRef).onDestroy(() => {
      stop();
      this.store.dispose();
    });
  }

  moveRequest(): void {
    const request = this.store.getRecord('nodes', 'request');
    if (request) {
      this.run([
        {
          kind: 'update',
          collection: 'nodes',
          id: 'request',
          changes: { bounds: { ...request.bounds, x: request.bounds.x + 40 } },
        },
      ]);
    }
  }

  rotateReview(): void {
    const review = this.store.getRecord('nodes', 'review');
    if (review) {
      this.run([
        {
          kind: 'update',
          collection: 'nodes',
          id: 'review',
          changes: { rotation: (review.rotation + 15) % 360 },
        },
      ]);
    }
  }

  removeRequest(): void {
    this.run([{ kind: 'remove', collection: 'nodes', id: 'request' }]);
  }

  undo(): void {
    this.store.undo(this.nextId());
  }

  redo(): void {
    this.store.redo(this.nextId());
  }

  private run(commands: DiagramCommand[]): void {
    this.store.transact({ id: this.nextId(), origin: { kind: 'user' }, commands });
  }

  private nextId(): string {
    this.sequence += 1;
    return `edit-${this.sequence}`;
  }
}
