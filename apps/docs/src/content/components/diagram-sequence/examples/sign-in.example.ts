import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { TxDiagram, TxDiagramCommand, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  type DiagramStore,
  createDiagramStore,
  diagramNotationWarnings,
} from '@tectra-ng/diagram/model';
import { TxDiagramNotationInspector } from '@tectra-ng/diagram/notation';
import {
  DiagramSequenceEditor,
  createDiagramSequenceModule,
  createDiagramSequenceNotation,
} from '@tectra-ng/diagram/sequence';
import { TxButton } from '@tectra-ng/ui/button';

function createSignIn(): DiagramStore {
  const modules = [createDiagramSequenceModule()];
  const created = createDiagramStore({ nodes: [] }, { notationModules: modules });
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  const editor = new DiagramSequenceEditor(created.value);
  editor.addParticipant('User', 'actor', 'user');
  editor.addParticipant('Web app', 'boundary', 'web');
  editor.addParticipant('Auth service', 'control', 'auth');
  editor.addParticipant('Users', 'database', 'db');
  editor.addParticipant('Session', 'entity', 'session');
  editor.addMessage({ id: 'm1', from: 'user', to: 'web', text: 'sign in(email, password)' });
  editor.addMessage({ id: 'm2', from: 'web', to: 'auth', text: 'verify(email, password)' });
  editor.addMessage({ id: 'm3', from: 'auth', to: 'db', text: 'find user' });
  editor.addMessage({ id: 'm4', from: 'db', to: 'auth', sort: 'reply', text: 'user' });
  editor.addMessage({ id: 'm5', from: 'auth', to: 'session', sort: 'create', text: 'create' });
  editor.addMessage({ id: 'm6', from: 'auth', to: 'web', sort: 'reply', text: 'token' });
  editor.addMessage({
    id: 'm7',
    from: 'auth',
    to: 'web',
    sort: 'reply',
    text: 'invalid credentials',
  });
  editor.addMessage({
    id: 'm8',
    from: 'web',
    to: 'user',
    sort: 'asynchronous',
    text: 'show result',
  });
  editor.addExecution('web', 'm1', 'm8', 'web-busy');
  editor.addExecution('auth', 'm2', 'm7', 'auth-busy');
  editor.addFragment({
    id: 'outcome',
    operator: 'alt',
    covers: ['web', 'auth', 'session'],
    operands: [
      { id: 'ok', guard: 'password matches', from: 'm5', to: 'm6' },
      { id: 'no', guard: 'else', from: 'm7', to: 'm7' },
    ],
  });
  const clean = createDiagramStore(created.value.getSnapshot(), { notationModules: modules });
  return clean.ok ? clean.value : created.value;
}

@Component({
  selector: 'diagram-sequence-sign-in-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramCommand, TxDiagramNotationInspector, TxButton],
  template: `
    <tx-diagram #diagram [store]="store" (commit)="revision.set($event.revision)">
      <div class="layout">
        <div class="main">
          <div class="flex">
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
            <button
              txButton
              size="small"
              severity="secondary"
              label="Fit"
              txDiagramCommand="fit"
            ></button>
            <button
              txButton
              size="small"
              severity="secondary"
              icon="arrow-up"
              label="Message up"
              [disabled]="!selectedMessage()"
              (click)="move(-1)"
            ></button>
            <button
              txButton
              size="small"
              severity="secondary"
              icon="arrow-down"
              label="Message down"
              [disabled]="!selectedMessage()"
              (click)="move(1)"
            ></button>
          </div>
          <tx-diagram-viewport label="Sign-in sequence" autoFit class="canvas" />
          <p class="status" role="status">
            Revision {{ revision() }} · {{ warnings() }} completeness warning{{
              warnings() === 1 ? '' : 's'
            }}
          </p>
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
      grid-template-columns: minmax(0, 1fr) minmax(16rem, 18rem);
      gap: var(--tx-space-4);
    }
    .main {
      display: grid;
      gap: var(--tx-space-3);
      align-content: start;
    }
    .canvas {
      height: 36rem;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
    @media (max-width: 860px) {
      .layout {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramSequenceSignInExample {
  readonly store = createSignIn();
  readonly notation = createDiagramSequenceNotation();
  readonly revision = signal(this.store.revision);
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  readonly warnings = computed(() => {
    this.revision();
    return diagramNotationWarnings(this.store.getSnapshot(), [this.notation.module]).length;
  });
  readonly selectedMessage = computed(() => {
    this.revision();
    const id = this.diagram().interaction()?.selectedIds[0];
    return id && this.store.getRecord('connectors', id) ? id : null;
  });

  move(offset: number): void {
    const id = this.selectedMessage();
    if (id) {
      new DiagramSequenceEditor(this.store).moveMessage(id, offset);
    }
  }
}
