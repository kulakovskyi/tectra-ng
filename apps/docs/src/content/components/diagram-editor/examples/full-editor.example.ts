import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  TxDiagramCommandGroup,
  TxDiagramConnectionPath,
  TxDiagramContextMenu,
  TxDiagramEditor,
  TxDiagramExplorer,
  TxDiagramInspector,
  TxDiagramLayers,
  TxDiagramOverview,
  TxDiagramPages,
  TxDiagramPersistence,
  TxDiagramSelectionActions,
  TxDiagramTools,
  TxDiagramTooltip,
  TxDiagramUserHandle,
  TxDiagramViewControls,
  TxDiagramZoomControls,
} from '@tectra-ng/diagram/editor';
import type { DiagramModelInput, DiagramNodeInput } from '@tectra-ng/diagram/model';

const step = (
  id: string,
  text: string,
  x: number,
  y: number,
  description: string,
  layerId = 'flow',
  pageId = 'process',
): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  pageId,
  layerId,
  bounds: { x, y, width: 150, height: 64 },
  data: { title: text, description },
  labels: [{ id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
});

@Component({
  selector: 'diagram-editor-full-editor-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramEditor,
    TxDiagramTools,
    TxDiagramZoomControls,
    TxDiagramCommandGroup,
    TxDiagramConnectionPath,
    TxDiagramViewControls,
    TxDiagramInspector,
    TxDiagramPages,
    TxDiagramLayers,
    TxDiagramExplorer,
    TxDiagramOverview,
    TxDiagramSelectionActions,
    TxDiagramContextMenu,
    TxDiagramTooltip,
    TxDiagramUserHandle,
    TxDiagramPersistence,
  ],
  template: `
    <tx-diagram-editor class="editor">
      <tx-diagram [value]="process" [pageId]="page()" connectionType="orthogonal">
        <div txDiagramEditorToolbar class="toolbar">
          <tx-diagram-tools [drawing]="drawing" />
          <tx-diagram-command-group [commandIds]="['undo', 'redo']" label="History" />
          <tx-diagram-command-group
            [commandIds]="['front', 'back', 'align-top', 'distribute-x']"
            label="Arrange"
          />
          <tx-diagram-connection-path />
          <tx-diagram-view-controls />
        </div>
        <div txDiagramEditorStart>
          <tx-diagram-pages [(page)]="page" />
          <tx-diagram-layers />
          <tx-diagram-explorer />
          <tx-diagram-overview />
        </div>
        <div txDiagramEditorEnd>
          <tx-diagram-inspector />
          <tx-diagram-persistence [download]="false" />
        </div>
        <tx-diagram-viewport label="Order process" autoFit>
          <tx-diagram-selection-actions />
          <tx-diagram-context-menu />
          <tx-diagram-tooltip />
          <tx-diagram-user-handle commandId="duplicate" />
        </tx-diagram-viewport>
        <div txDiagramEditorStatus>
          <tx-diagram-zoom-controls />
        </div>
      </tx-diagram>
    </tx-diagram-editor>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .editor {
      height: 40rem;
    }
    .toolbar {
      display: contents;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramEditorFullEditorExample {
  readonly page = signal('process');
  readonly drawing = [
    { label: 'Step', spec: { type: 'rectangle' } },
    { label: 'Decision', spec: { type: 'diamond' } },
    { label: 'Note', spec: { type: 'note' } },
  ];
  readonly process: DiagramModelInput = {
    pages: [
      { id: 'process', name: 'Process' },
      { id: 'billing', name: 'Billing' },
    ],
    layers: [
      { id: 'flow', name: 'Flow', pageId: 'process' },
      { id: 'notes', name: 'Notes', pageId: 'process' },
      { id: 'billing-flow', name: 'Flow', pageId: 'billing' },
    ],
    nodes: [
      step('order', 'Order', 0, 0, 'A customer places an order'),
      step('check', 'Check stock', 260, 0, 'Stock is reserved for 30 minutes'),
      step('ship', 'Ship', 520, 0, 'A courier picks the parcel up'),
      {
        ...step('remember', 'Refunds take 5 days', 260, 140, 'Shown to support agents', 'notes'),
        type: 'note',
        bounds: { x: 260, y: 140, width: 170, height: 80 },
      },
      step('invoice', 'Invoice', 0, 0, 'Sent by email', 'billing-flow', 'billing'),
    ],
    connectors: [
      {
        id: 'order-check',
        type: 'orthogonal',
        pageId: 'process',
        layerId: 'flow',
        source: { kind: 'node', nodeId: 'order' },
        target: { kind: 'node', nodeId: 'check' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'check-ship',
        type: 'orthogonal',
        pageId: 'process',
        layerId: 'flow',
        source: { kind: 'node', nodeId: 'check' },
        target: { kind: 'node', nodeId: 'ship' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
    ],
  };
}
