import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { TxDiagram, TxDiagramCommand, TxDiagramViewport } from '@tectra-ng/diagram';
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

function createModel(): DiagramStore {
  const modules = [createDiagramUmlModule()];
  const created = createDiagramStore({ nodes: [] }, { notationModules: modules });
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  const editor = new DiagramUmlEditor(created.value);
  editor.addClassifier({
    id: 'drawable',
    name: 'Drawable',
    classifier: 'interface',
    x: 300,
    y: 0,
    operations: [{ id: 'draw', name: 'draw', parameters: 'context: Context', returnType: 'void' }],
  });
  editor.addClassifier({
    id: 'shape',
    name: 'Shape',
    classifier: 'abstract',
    x: 0,
    y: 0,
    attributes: [{ id: 'origin', name: 'origin', type: 'Point', visibility: 'protected' }],
    operations: [
      { id: 'area', name: 'area', returnType: 'number', visibility: 'public', abstract: true },
    ],
  });
  editor.addClassifier({
    id: 'circle',
    name: 'Circle',
    x: -140,
    y: 220,
    attributes: [{ id: 'radius', name: 'radius', type: 'number', visibility: 'private' }],
    operations: [{ id: 'area', name: 'area', returnType: 'number', visibility: 'public' }],
  });
  editor.addClassifier({
    id: 'square',
    name: 'Square',
    x: 140,
    y: 220,
    attributes: [{ id: 'side', name: 'side', type: 'number', visibility: 'private' }],
    operations: [{ id: 'area', name: 'area', returnType: 'number', visibility: 'public' }],
  });
  editor.addClassifier({
    id: 'canvas',
    name: 'Canvas',
    x: 600,
    y: 0,
    attributes: [{ id: 'shapes', name: 'shapes', type: 'Shape[]', visibility: 'private' }],
    operations: [{ id: 'render', name: 'render', visibility: 'public' }],
  });
  editor.connect({
    id: 'circle-is',
    sourceId: 'circle',
    targetId: 'shape',
    relation: 'generalization',
  });
  editor.connect({
    id: 'square-is',
    sourceId: 'square',
    targetId: 'shape',
    relation: 'generalization',
  });
  editor.connect({
    id: 'shape-draws',
    sourceId: 'shape',
    targetId: 'drawable',
    relation: 'realization',
  });
  editor.connect({
    id: 'canvas-holds',
    sourceId: 'canvas',
    targetId: 'shape',
    relation: 'composition',
    data: { sourceMultiplicity: '1', targetMultiplicity: '*' },
  });
  const clean = createDiagramStore(created.value.getSnapshot(), { notationModules: modules });
  return clean.ok ? clean.value : created.value;
}

@Component({
  selector: 'diagram-uml-class-model-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramCommand, TxDiagramNotationInspector, TxButton],
  template: `
    <tx-diagram [store]="store" (commit)="revision.set($event.revision)">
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
          </div>
          <tx-diagram-viewport label="Shapes class model" autoFit class="canvas" />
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
      grid-template-columns: minmax(0, 1fr) minmax(16rem, 20rem);
      gap: var(--tx-space-4);
    }
    .main {
      display: grid;
      gap: var(--tx-space-3);
      align-content: start;
    }
    .canvas {
      height: 28rem;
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
export default class DiagramUmlClassModelExample {
  readonly store = createModel();
  readonly notation = createDiagramUmlNotation();
  readonly revision = signal(this.store.revision);
  readonly warnings = computed(() => {
    this.revision();
    return diagramNotationWarnings(this.store.getSnapshot(), [this.notation.module]).length;
  });
}
