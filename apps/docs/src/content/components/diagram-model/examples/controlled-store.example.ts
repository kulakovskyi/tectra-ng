import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { type DiagramStore, createDiagramStore } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxTag } from '@tectra-ng/ui/tag';

function createStore(): DiagramStore {
  const result = createDiagramStore(
    { nodes: [{ id: 'card', type: 'rectangle', bounds: { x: 0, y: 0, width: 160, height: 80 } }] },
    { mode: 'controlled' },
  );
  if (!result.ok) {
    throw new Error(result.diagnostics[0].message);
  }
  return result.value;
}

@Component({
  selector: 'diagram-model-controlled-store-example',
  imports: [TxButton, TxTag],
  template: `
    <div class="stack">
      <div class="flex">
        <button
          txButton
          label="Propose a move"
          [disabled]="!!state().pending"
          (click)="propose()"
        ></button>
        <button
          txButton
          label="Accept"
          severity="success"
          [disabled]="!state().pending"
          (click)="answer('accepted')"
        ></button>
        <button
          txButton
          label="Reject"
          severity="danger"
          variant="outlined"
          [disabled]="!state().pending"
          (click)="answer('rejected')"
        ></button>
      </div>
      <div class="flex">
        <tx-tag severity="secondary" [value]="'saved x ' + state().x" />
        <tx-tag severity="secondary" [value]="'revision ' + state().revision" />
        @if (state().pending; as pending) {
          <tx-tag severity="warn" [value]="'waiting: x ' + pending" />
        }
      </div>
      <p class="hint">{{ message() }}</p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramModelControlledStoreExample {
  private readonly store = createStore();
  private readonly changes = signal(0);
  private sequence = 0;

  readonly message = signal('The host answers every change.');
  readonly state = computed(() => {
    this.changes();
    const proposal = this.store.pendingProposal;
    return {
      x: this.store.getRecord('nodes', 'card')?.bounds.x ?? 0,
      revision: this.store.revision,
      pending: proposal ? proposal.model.nodes[0].bounds.x : null,
    };
  });

  constructor() {
    const stop = this.store.subscribeTransactions((result) => {
      this.message.set(`Last answer: ${result.status}.`);
      this.changes.update((value) => value + 1);
    });
    inject(DestroyRef).onDestroy(() => {
      stop();
      this.store.dispose();
    });
  }

  propose(): void {
    const card = this.store.getRecord('nodes', 'card');
    if (!card) {
      return;
    }
    this.sequence += 1;
    this.store.transact({
      id: `move-${this.sequence}`,
      origin: { kind: 'user' },
      commands: [
        {
          kind: 'update',
          collection: 'nodes',
          id: 'card',
          changes: { bounds: { ...card.bounds, x: card.bounds.x + 40 } },
        },
      ],
    });
  }

  answer(status: 'accepted' | 'rejected'): void {
    const proposal = this.store.pendingProposal;
    if (proposal) {
      this.store.acknowledge({
        transactionId: proposal.transactionId,
        status,
        baseRevision: proposal.baseRevision,
      });
    }
  }
}
