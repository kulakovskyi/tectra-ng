import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import {
  TxDiagram,
  TxDiagramCommand,
  TxDiagramNodeTemplate,
  TxDiagramViewport,
} from '@tectra-ng/diagram';
import { TxDiagramOutput } from '@tectra-ng/diagram/export';
import type { DiagramModel, DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';

type Part = 'switch' | 'and' | 'or' | 'not' | 'lamp';

const part = (id: string, kind: Part, x: number, y: number, inputs: number) => ({
  id,
  type: 'logic',
  bounds: { x, y, width: 96, height: 64 },
  data: { kind, name: kind === 'switch' ? id.toUpperCase() : kind.toUpperCase() },
  ports: [
    ...Array.from({ length: inputs }, (_, index) => ({
      id: `${id}-in-${index}`,
      position: { x: 0, y: inputs === 1 ? 32 : 18 + index * 28 },
    })),
    ...(kind === 'lamp' ? [] : [{ id: `${id}-out`, position: { x: 96, y: 32 } }]),
  ],
});
const wire = (source: string, target: string, slot = 0) => ({
  id: `${source}-${target}-${slot}`,
  type: 'orthogonal' as const,
  cornerRadius: 8,
  source: { kind: 'node' as const, nodeId: source, portId: `${source}-out` },
  target: { kind: 'node' as const, nodeId: target, portId: `${target}-in-${slot}` },
});

const CIRCUIT: DiagramModelInput = {
  nodes: [
    part('a', 'switch', 0, 0, 0),
    part('b', 'switch', 0, 110, 0),
    part('c', 'switch', 0, 220, 0),
    part('and', 'and', 200, 40, 2),
    part('not', 'not', 200, 220, 1),
    part('or', 'or', 400, 120, 2),
    part('lamp', 'lamp', 600, 120, 1),
  ],
  connectors: [
    wire('a', 'and', 0),
    wire('b', 'and', 1),
    wire('c', 'not'),
    wire('and', 'or', 0),
    wire('not', 'or', 1),
    wire('or', 'lamp'),
  ],
};

function evaluate(
  model: DiagramModel | null,
  switches: ReadonlySet<string>,
): Map<string, boolean | null> {
  const values = new Map<string, boolean | null>();
  const nodes = new Map((model?.nodes ?? []).map((node) => [node.id, node]));
  const feeds = (id: string, slot: number) =>
    model?.connectors.find(
      (connector) =>
        connector.target.kind === 'node' &&
        connector.target.nodeId === id &&
        connector.target.portId === `${id}-in-${slot}`,
    );
  const value = (id: string, depth: number): boolean | null => {
    if (depth > 20) {
      return null;
    }
    const kind = nodes.get(id)?.data?.['kind'] as Part | undefined;
    if (kind === 'switch') {
      return switches.has(id);
    }
    const read = (slot: number) => {
      const source = feeds(id, slot)?.source;
      return source?.kind === 'node' ? value(source.nodeId, depth + 1) : null;
    };
    const [first, second] = [read(0), read(1)];
    if (kind === 'not' || kind === 'lamp') {
      return first === null ? null : kind === 'not' ? !first : first;
    }
    if (first === null || second === null) {
      return null;
    }
    return kind === 'and' ? first && second : first || second;
  };
  nodes.forEach((_, id) => values.set(id, value(id, 0)));
  return values;
}

@Component({
  selector: 'diagram-examples-signal-studio-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramNodeTemplate,
    TxDiagramCommand,
    TxDiagramOutput,
    TxButton,
  ],
  template: `
    <tx-diagram
      #diagram
      [value]="circuit"
      connectionType="orthogonal"
      (commit)="revision.set($event.revision)"
    >
      <ng-template txDiagramNode="logic" let-node>
        @let state = values().get(node.id);
        <div
          class="part"
          [attr.data-kind]="node.data?.['kind']"
          [class.on]="state === true"
          [class.open]="state === null"
        >
          @if (node.data?.['kind'] === 'switch') {
            <button
              type="button"
              class="switch"
              tabindex="-1"
              [attr.aria-pressed]="state === true"
              (pointerdown)="$event.stopPropagation()"
              (click)="flip(node.id)"
            >
              Switch {{ node.data?.['name'] }} · {{ state ? 'on' : 'off' }}
            </button>
          } @else {
            <strong>{{ node.data?.['name'] }}</strong>
            <span>{{ state === null ? 'not wired' : state ? '1' : '0' }}</span>
          }
        </div>
      </ng-template>
      <div class="layout">
        <div class="toolbar">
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
            label="Connect tool"
            txDiagramCommand="connect"
          ></button>
          <span class="status" role="status"
            >Lamp is {{ lamp() === null ? 'not wired' : lamp() ? 'on' : 'off' }} · (A and B) or not
            C</span
          >
        </div>
        <tx-diagram-viewport label="Logic circuit" autoFit class="canvas" />
        <tx-diagram-output [for]="diagram" filename="circuit" [formats]="formats" />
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
      gap: var(--tx-space-3);
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--tx-space-2);
    }
    .status {
      font-size: var(--tx-font-size-sm);
    }
    .canvas {
      height: 28rem;
    }
    .part {
      box-sizing: border-box;
      display: grid;
      place-items: center;
      align-content: center;
      height: 100%;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: 10px;
      background: var(--tx-surface-card);
      font-size: 12px;
    }
    .part[data-kind='lamp'] {
      border-radius: 32px;
    }
    .part span {
      color: var(--tx-text-muted);
    }
    .on {
      border-color: var(--tx-primary-base);
      box-shadow: inset 0 0 0 1px var(--tx-primary-base);
    }
    .open {
      border-style: dashed;
    }
    .switch {
      width: calc(100% - 12px);
      height: calc(100% - 12px);
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExamplesSignalStudioExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  readonly circuit = CIRCUIT;
  readonly formats = ['svg', 'png'] as const;
  readonly revision = signal(0);
  readonly switches = signal<ReadonlySet<string>>(new Set(['a']));
  readonly values = computed(() => {
    this.revision();
    return evaluate(this.diagram().model(), this.switches());
  });
  readonly lamp = computed(() => this.values().get('lamp') ?? null);

  flip(id: string): void {
    this.switches.update((set) => {
      const next = new Set(set);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }
}
