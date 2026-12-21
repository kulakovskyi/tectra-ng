import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TxDiagram, TxDiagramNodeTemplate, TxDiagramViewport } from '@tectra-ng/diagram';
import { TxDiagramOutput, type TxDiagramOutputFile } from '@tectra-ng/diagram/export';
import type { DiagramModelInput, DiagramNode } from '@tectra-ng/diagram/model';
import { TxAvatar } from '@tectra-ng/ui/avatar';
import { TxTag } from '@tectra-ng/ui/tag';

interface Task {
  readonly title: string;
  readonly owner: string;
  readonly status: string;
  readonly tone: 'info' | 'warn' | 'success';
}

const task = (id: string, x: number, y: number, data: Task) => ({
  id,
  type: 'task',
  bounds: { x, y, width: 200, height: 92 },
  data: { ...data },
});
const flow = (source: string, target: string) => ({
  id: `${source}-${target}`,
  type: 'orthogonal' as const,
  source: { kind: 'node' as const, nodeId: source },
  target: { kind: 'node' as const, nodeId: target },
  targetDecorator: { kind: 'arrow' as const, size: 8 },
});

const MODEL: DiagramModelInput = {
  nodes: [
    task('brief', 0, 0, { title: 'Write the brief', owner: 'AL', status: 'Done', tone: 'success' }),
    task('design', 280, 0, {
      title: 'Design review',
      owner: 'GH',
      status: 'In review',
      tone: 'warn',
    }),
    task('ship', 560, 0, {
      title: 'Ship to customers',
      owner: 'LT',
      status: 'Planned',
      tone: 'info',
    }),
  ],
  connectors: [flow('brief', 'design'), flow('design', 'ship')],
};

@Component({
  selector: 'diagram-export-export-panel-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramNodeTemplate, TxDiagramOutput, TxTag, TxAvatar],
  template: `
    <tx-diagram [value]="model">
      <ng-template txDiagramNode="task" let-node>
        @let item = taskOf(node);
        <article class="card">
          <div class="head">
            <tx-tag size="small" [severity]="item.tone" [value]="item.status" />
            <tx-avatar size="small" shape="circle" [label]="item.owner" />
          </div>
          <strong>{{ item.title }}</strong>
        </article>
      </ng-template>
      <div class="layout">
        <tx-diagram-viewport label="Release plan" autoFit class="canvas" />
        <tx-diagram-output filename="release-plan" (exported)="last.set($event)" />
      </div>
    </tx-diagram>
    <p class="status">
      {{ last() ? 'Last file: ' + last()?.filename + ' · ' + size() : 'Nothing exported yet.' }}
    </p>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(14rem, 17rem);
      gap: var(--tx-space-4);
    }
    .canvas {
      height: 20rem;
    }
    .card {
      box-sizing: border-box;
      display: grid;
      gap: var(--tx-space-2);
      height: 100%;
      padding: 12px 14px;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: var(--tx-diagram-node-card-radius);
      background: var(--tx-surface-card);
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .status {
      margin: var(--tx-space-3) 0 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
    @media (max-width: 720px) {
      .layout {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExportExportPanelExample {
  readonly model = MODEL;
  readonly last = signal<TxDiagramOutputFile | null>(null);

  taskOf(node: DiagramNode): Task {
    return node.data as unknown as Task;
  }

  size(): string {
    const bytes = this.last()?.blob.size ?? 0;
    return bytes > 1024 ? `${Math.round(bytes / 1024)} kB` : `${bytes} B`;
  }
}
