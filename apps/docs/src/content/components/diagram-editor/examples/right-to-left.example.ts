import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  TxDiagramCommandGroup,
  TxDiagramEditor,
  TxDiagramInspector,
  TxDiagramLayers,
  TxDiagramZoomControls,
} from '@tectra-ng/diagram/editor';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';

@Component({
  selector: 'diagram-editor-right-to-left-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramEditor,
    TxDiagramCommandGroup,
    TxDiagramInspector,
    TxDiagramLayers,
    TxDiagramZoomControls,
  ],
  template: `
    <tx-diagram [value]="board">
      <tx-diagram-editor dir="rtl" density="compact" class="editor" [fullScreenToggle]="false">
        <div txDiagramEditorToolbar>
          <tx-diagram-command-group
            [commandIds]="['undo', 'redo', 'duplicate', 'delete']"
            label="Edit"
          />
          <tx-diagram-zoom-controls />
        </div>
        <div txDiagramEditorStart><tx-diagram-layers /></div>
        <div txDiagramEditorEnd><tx-diagram-inspector /></div>
        <tx-diagram-viewport label="Board" autoFit />
      </tx-diagram-editor>
    </tx-diagram>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .editor {
      height: 28rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramEditorRightToLeftExample {
  readonly board: DiagramModelInput = {
    nodes: [
      {
        id: 'a',
        type: 'rectangle',
        bounds: { x: 0, y: 0, width: 140, height: 60 },
        labels: [
          { id: 'a-label', text: 'Start', position: { x: 0, y: 0 }, layout: 'centered-inside' },
        ],
      },
      {
        id: 'b',
        type: 'rectangle',
        bounds: { x: 240, y: 0, width: 140, height: 60 },
        labels: [
          { id: 'b-label', text: 'Finish', position: { x: 0, y: 0 }, layout: 'centered-inside' },
        ],
      },
    ],
    connectors: [
      {
        id: 'ab',
        type: 'straight',
        source: { kind: 'node', nodeId: 'a' },
        target: { kind: 'node', nodeId: 'b' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
    ],
  };
}
