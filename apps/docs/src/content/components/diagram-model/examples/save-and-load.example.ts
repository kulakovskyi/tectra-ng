import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  type DiagramStore,
  createDiagramStore,
  deserializeDiagramModel,
  serializeDiagramModel,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxField } from '@tectra-ng/ui/field';
import { TxMessage } from '@tectra-ng/ui/message';
import { TxTag } from '@tectra-ng/ui/tag';
import { TxTextarea } from '@tectra-ng/ui/textarea';

function createStore(): DiagramStore {
  const result = createDiagramStore({
    nodes: [
      {
        id: 'note',
        type: 'note',
        bounds: { x: 0, y: 0, width: 180, height: 120 },
        data: { text: 'Draft' },
      },
    ],
  });
  if (!result.ok) {
    throw new Error(result.diagnostics[0].message);
  }
  return result.value;
}

@Component({
  selector: 'diagram-model-save-and-load-example',
  imports: [FormsModule, TxButton, TxField, TxMessage, TxTag, TxTextarea],
  template: `
    <div class="layout">
      <div class="flex">
        <button txButton label="Edit the note" severity="secondary" (click)="edit()"></button>
        <button
          txButton
          label="Undo"
          icon="undo"
          variant="text"
          [disabled]="!state().canUndo"
          (click)="undo()"
        ></button>
        <button txButton label="Save" icon="save" (click)="save()"></button>
        <tx-tag
          [severity]="state().dirty ? 'warn' : 'success'"
          [value]="state().dirty ? 'Unsaved changes' : 'Saved'"
        />
      </div>
      <tx-field label="Stored JSON" hint="Change it and load it back.">
        <textarea id="save-and-load-json" txTextarea fluid rows="7" [(ngModel)]="stored"></textarea>
      </tx-field>
      <div class="flex">
        <button txButton label="Load" icon="upload" variant="outlined" (click)="load()"></button>
        @if (loaded(); as text) {
          <span class="hint">{{ text }}</span>
        }
      </div>
      @for (problem of problems(); track problem) {
        <tx-message severity="danger" [text]="problem" />
      }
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
export default class DiagramModelSaveAndLoadExample {
  private store = createStore();
  private readonly changes = signal(0);
  private sequence = 0;
  private stop: () => void = () => undefined;

  readonly stored = signal('');
  readonly loaded = signal('');
  readonly problems = signal<string[]>([]);
  readonly state = computed(() => {
    this.changes();
    return { dirty: this.store.isDirty, canUndo: this.store.canUndo };
  });

  constructor() {
    this.watch();
    this.save();
    inject(DestroyRef).onDestroy(() => {
      this.stop();
      this.store.dispose();
    });
  }

  edit(): void {
    this.sequence += 1;
    this.store.transact({
      id: `edit-${this.sequence}`,
      origin: { kind: 'user' },
      commands: [
        {
          kind: 'update',
          collection: 'nodes',
          id: 'note',
          changes: { data: { text: `Draft ${this.sequence}` } },
        },
      ],
    });
  }

  undo(): void {
    this.sequence += 1;
    this.store.undo(`undo-${this.sequence}`);
  }

  save(): void {
    const checkpoint = this.store.createSaveCheckpoint();
    const text = serializeDiagramModel(checkpoint.model);
    if (text.ok) {
      this.stored.set(JSON.stringify(JSON.parse(text.value), null, 2));
      this.store.acknowledgeSave(checkpoint);
      this.changes.update((value) => value + 1);
    }
  }

  load(): void {
    const result = deserializeDiagramModel(this.stored());
    if (!result.ok) {
      this.problems.set(
        result.diagnostics.map((problem) => `${problem.path || 'document'} — ${problem.message}`),
      );
      return;
    }
    const next = createDiagramStore(result.value);
    if (next.ok) {
      this.stop();
      this.store.dispose();
      this.store = next.value;
      this.watch();
      this.problems.set([]);
      this.loaded.set(`Loaded ${result.value.nodes.length} node(s).`);
      this.changes.update((value) => value + 1);
    }
  }

  private watch(): void {
    this.stop = this.store.subscribeTransactions(() => this.changes.update((value) => value + 1));
  }
}
