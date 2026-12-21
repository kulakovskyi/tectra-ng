import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  TxDiagramCommandGroup,
  TxDiagramConnectionPath,
  TxDiagramContextMenu,
  TxDiagramEditor,
  TxDiagramExplorer,
  TxDiagramInspector,
  TxDiagramSelectionActions,
  TxDiagramTools,
  TxDiagramZoomControls,
} from '@tectra-ng/diagram/editor';
import { TxDiagramOutput } from '@tectra-ng/diagram/export';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';

const step = (id: string, text: string, x: number, y: number, type = 'rectangle') => ({
  id,
  type,
  bounds: { x, y, width: type === 'diamond' ? 130 : 150, height: type === 'diamond' ? 90 : 60 },
  data: { title: text },
  labels: [
    { id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' as const },
  ],
});
const flow = (source: string, target: string, text?: string) => ({
  id: `${source}-${target}`,
  type: 'orthogonal' as const,
  cornerRadius: 12,
  source: { kind: 'node' as const, nodeId: source },
  target: { kind: 'node' as const, nodeId: target },
  targetDecorator: { kind: 'arrow' as const, size: 8 },
  labels: text
    ? [
        {
          id: `${source}-${target}-label`,
          text,
          position: { x: 0, y: -10 },
          path: { fraction: 0.5 },
        },
      ]
    : [],
});

@Component({
  selector: 'diagram-examples-workflow-editor-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramEditor,
    TxDiagramTools,
    TxDiagramCommandGroup,
    TxDiagramConnectionPath,
    TxDiagramExplorer,
    TxDiagramInspector,
    TxDiagramSelectionActions,
    TxDiagramContextMenu,
    TxDiagramZoomControls,
    TxDiagramOutput,
  ],
  template: `
    <tx-diagram #diagram [value]="workflow" connectionType="orthogonal">
      <tx-diagram-editor class="editor">
        <div txDiagramEditorToolbar class="toolbar">
          <tx-diagram-tools [drawing]="drawing" />
          <tx-diagram-command-group [commandIds]="['undo', 'redo']" label="History" />
          <tx-diagram-command-group [commandIds]="['align-top', 'distribute-x']" label="Arrange" />
          <tx-diagram-connection-path />
        </div>
        <div txDiagramEditorStart>
          <tx-diagram-explorer />
        </div>
        <div txDiagramEditorEnd>
          <tx-diagram-inspector />
          <tx-diagram-output [for]="diagram" filename="workflow" />
        </div>
        <tx-diagram-viewport label="Support workflow" autoFit>
          <tx-diagram-selection-actions />
          <tx-diagram-context-menu />
        </tx-diagram-viewport>
        <div txDiagramEditorStatus>
          <tx-diagram-zoom-controls />
        </div>
      </tx-diagram-editor>
    </tx-diagram>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .editor {
      height: 38rem;
    }
    .toolbar {
      display: contents;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExamplesWorkflowEditorExample {
  readonly drawing = [
    { label: 'Step', spec: { type: 'rectangle' } },
    { label: 'Decision', spec: { type: 'diamond' } },
    { label: 'Note', spec: { type: 'note' } },
  ];
  readonly workflow: DiagramModelInput = {
    nodes: [
      step('ticket', 'Ticket opened', 0, 15),
      step('triage', 'Triage', 220, 15),
      step('urgent', 'Urgent?', 440, 0, 'diamond'),
      step('page', 'Page on-call', 650, -80),
      step('queue', 'Add to queue', 650, 110),
      step('solve', 'Solve and reply', 880, 15),
    ],
    connectors: [
      flow('ticket', 'triage'),
      flow('triage', 'urgent'),
      flow('urgent', 'page', 'Yes'),
      flow('urgent', 'queue', 'No'),
      flow('page', 'solve'),
      flow('queue', 'solve'),
    ],
  };
}
