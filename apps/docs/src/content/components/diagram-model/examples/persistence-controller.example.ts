import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  DiagramPersistenceController,
  type DiagramPersistenceState,
  type DiagramStore,
  createDiagramStore,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

const created = createDiagramStore({
  nodes: [
    {
      id: 'draft',
      type: 'note',
      bounds: { x: 0, y: 0, width: 170, height: 90 },
      labels: [
        {
          id: 'draft-label',
          text: 'Move me, then save',
          position: { x: 0, y: 0 },
          layout: 'centered-inside',
        },
      ],
    },
  ],
});
const store = created.ok ? created.value : (null as unknown as DiagramStore);

@Component({
  selector: 'diagram-model-persistence-controller-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton, TxToggleSwitch, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <button
          txButton
          size="small"
          icon="save"
          label="Save"
          [loading]="state().status === 'saving'"
          (click)="save()"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Retry"
          [disabled]="state().status !== 'error'"
          (click)="retry()"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          icon="folder-open"
          label="Load saved"
          [disabled]="!stored()"
          (click)="load()"
        ></button>
        <tx-toggle-switch label="Server fails" [(ngModel)]="failing" />
      </div>
      <tx-diagram [store]="store">
        <tx-diagram-viewport label="Saved document" autoFit class="canvas" />
      </tx-diagram>
      <p class="status" role="status">{{ summary() }}</p>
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
      height: 16rem;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramModelPersistenceControllerExample {
  private readonly files = new DiagramPersistenceController(store);
  readonly store = store;
  readonly failing = signal(false);
  readonly stored = signal('');
  readonly state = signal<DiagramPersistenceState>(this.files.state);
  readonly revision = signal(store.revision);
  readonly summary = computed(() => {
    this.revision();
    const state = this.state();
    return `${state.status}${state.message ? `: ${state.message}` : ''} · ${store.isDirty ? 'unsaved changes' : 'everything saved'} · ${this.stored().length} bytes stored`;
  });

  constructor() {
    this.files.subscribe((state) => this.state.set(state));
    store.subscribeCommits(() => this.revision.set(store.revision));
  }

  save(): void {
    void this.files.save((text) => this.server(text));
  }

  retry(): void {
    void this.files.retry();
  }

  load(): void {
    void this.files.load(async () => this.stored());
  }

  private server(text: string): Promise<string> {
    return new Promise((resolve, reject) =>
      setTimeout(() => {
        if (this.failing()) {
          reject(new Error('The server is down'));
        } else {
          this.stored.set(text);
          resolve(text);
        }
      }, 1000),
    );
  }
}
