import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import {
  TxDiagram,
  TxDiagramCommand,
  TxDiagramNodeTemplate,
  TxDiagramViewport,
} from '@tectra-ng/diagram';
import {
  type DiagramEditConstraints,
  type DiagramEditingOptions,
  type DiagramModel,
  type DiagramNode,
  type DiagramStore,
  createDiagramStore,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';

interface Task {
  readonly name: string;
  readonly team: string;
  readonly duration: number;
}

const DAY = 80;
const ROW = 64;
const LEFT = 120;
const TOP = 40;
const DAYS = 17;
const TEAMS = ['Design', 'Platform', 'Frontend', 'Assurance', 'Release'];

const TASKS: [string, Task][] = [
  ['research', { name: 'Research', team: 'Design', duration: 2 }],
  ['mockups', { name: 'Mockups', team: 'Design', duration: 3 }],
  ['api', { name: 'API', team: 'Platform', duration: 4 }],
  ['interface', { name: 'Interface', team: 'Frontend', duration: 3 }],
  ['testing', { name: 'Testing', team: 'Assurance', duration: 2 }],
  ['launch', { name: 'Launch', team: 'Release', duration: 1 }],
];
const LINKS: [string, string][] = [
  ['research', 'mockups'],
  ['research', 'api'],
  ['mockups', 'interface'],
  ['api', 'interface'],
  ['api', 'testing'],
  ['interface', 'testing'],
  ['testing', 'launch'],
];

interface Plan {
  readonly start: ReadonlyMap<string, number>;
  readonly critical: ReadonlySet<string>;
  readonly finish: number;
}

function schedule(durations: ReadonlyMap<string, number>): Plan {
  const start = new Map<string, number>();
  for (const [id] of TASKS) {
    const before = LINKS.filter(([, target]) => target === id).map(
      ([source]) => (start.get(source) ?? 0) + (durations.get(source) ?? 0),
    );
    start.set(id, Math.max(0, ...before));
  }
  const finish = Math.max(...TASKS.map(([id]) => (start.get(id) ?? 0) + (durations.get(id) ?? 0)));
  const critical = new Set<string>();
  const walk = (id: string) => {
    critical.add(id);
    for (const [source, target] of LINKS) {
      if (
        target === id &&
        (start.get(source) ?? 0) + (durations.get(source) ?? 0) === start.get(id)
      ) {
        walk(source);
      }
    }
  };
  for (const [id] of TASKS) {
    if ((start.get(id) ?? 0) + (durations.get(id) ?? 0) === finish) {
      walk(id);
    }
  }
  return { start, critical, finish };
}

const bounds = (id: string, start: number, duration: number) => ({
  x: LEFT + start * DAY,
  y: TOP + TEAMS.indexOf(TASKS.find(([key]) => key === id)?.[1].team ?? '') * ROW + 12,
  width: duration * DAY - 8,
  height: ROW - 24,
});

function createPlan(): DiagramStore {
  const durations = new Map(TASKS.map(([id, task]) => [id, task.duration]));
  const plan = schedule(durations);
  const created = createDiagramStore({
    nodes: [
      ...Array.from({ length: DAYS }, (_, day) => ({
        id: `day-${day}`,
        type: 'header',
        bounds: { x: LEFT + day * DAY, y: 0, width: DAY, height: TOP - 8 },
        data: { text: day === 0 ? 'Start' : `Day ${day}` },
      })),
      ...TEAMS.map((team, row) => ({
        id: `team-${row}`,
        type: 'header',
        bounds: { x: 0, y: TOP + row * ROW, width: LEFT - 12, height: ROW },
        data: { text: team },
      })),
      ...TASKS.map(([id, task]) => ({
        id,
        type: 'task',
        bounds: bounds(id, plan.start.get(id) ?? 0, task.duration),
        data: { ...task },
        ports: [
          { id: `${id}-start`, position: { x: 0, y: (ROW - 24) / 2 } },
          { id: `${id}-finish`, position: { x: task.duration * DAY - 8, y: (ROW - 24) / 2 } },
        ],
      })),
    ],
    connectors: LINKS.map(([source, target]) => ({
      id: `${source}-${target}`,
      type: 'orthogonal' as const,
      cornerRadius: 8,
      source: { kind: 'node' as const, nodeId: source, portId: `${source}-finish` },
      target: { kind: 'node' as const, nodeId: target, portId: `${target}-start` },
      targetDecorator: { kind: 'arrow' as const, size: 7 },
    })),
  });
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  return created.value;
}

const FIXED: DiagramEditConstraints = {
  move: false,
  resize: false,
  rotate: false,
  delete: false,
  duplicate: false,
};

@Component({
  selector: 'diagram-showcase-delivery-planner-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramNodeTemplate, TxDiagramCommand, TxButton],
  template: `
    <tx-diagram
      #diagram
      [store]="store"
      [editingOptions]="editing"
      (commit)="revision.set($event.revision)"
    >
      <ng-template txDiagramNode="header" let-node>
        <span class="header">{{ textOf(node) }}</span>
      </ng-template>
      <ng-template txDiagramNode="task" let-node>
        <div class="bar" [class.critical]="plan().critical.has(node.id)">
          <strong>{{ taskOf(node).name }}</strong>
          <span>{{ taskOf(node).duration }}d</span>
        </div>
      </ng-template>
      <div class="layout">
        <div class="toolbar">
          <span class="caption">{{ selectedName() ?? 'Select a task' }}</span>
          <button
            txButton
            size="small"
            severity="secondary"
            icon="minus"
            aria-label="Shorten the task by a day"
            [disabled]="!canShorten()"
            (click)="change(-1)"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            icon="plus"
            aria-label="Lengthen the task by a day"
            [disabled]="!selected()"
            (click)="change(1)"
          ></button>
          <button
            txButton
            size="small"
            variant="outlined"
            label="Delay interface by 2 days"
            (click)="delay()"
          ></button>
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
        </div>
        <tx-diagram-viewport label="Delivery plan" autoFit class="canvas" />
        <p class="status" role="status">
          Release on day {{ plan().finish }} · critical path: {{ criticalNames() }}
        </p>
      </div>
    </tx-diagram>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--tx-space-2);
    }
    .toolbar tx-select {
      width: 15rem;
    }
    .layout {
      display: grid;
      gap: var(--tx-space-3);
    }
    .caption {
      min-width: 7rem;
      font-size: var(--tx-font-size-sm);
      font-weight: 600;
    }
    .canvas {
      height: 32rem;
    }
    .header {
      display: flex;
      align-items: center;
      height: 100%;
      color: var(--tx-text-muted);
      font-size: 12px;
    }
    .bar {
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      height: 100%;
      padding: 0 8px;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: 8px;
      background: var(--tx-surface-card);
      font-size: 12px;
    }
    .bar strong {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .bar span {
      flex: none;
      color: var(--tx-text-muted);
    }
    .critical {
      border-color: var(--tx-primary-base);
      background: var(--tx-primary-soft, var(--tx-surface-card));
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramShowcaseDeliveryPlannerExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private edits = 0;
  readonly store = createPlan();
  readonly revision = signal(0);
  readonly editing: DiagramEditingOptions = {
    constraints: new Map(
      [
        ...Array.from({ length: DAYS }, (_, day) => `day-${day}`),
        ...TEAMS.map((_, row) => `team-${row}`),
        ...TASKS.map(([id]) => id),
      ].map((id) => [id, FIXED]),
    ),
  };
  readonly durations = computed(() => {
    this.revision();
    const model = this.diagram().model();
    return new Map(TASKS.map(([id, task]) => [id, this.durationIn(model, id) ?? task.duration]));
  });
  readonly plan = computed(() => schedule(this.durations()));
  readonly criticalNames = computed(() =>
    TASKS.filter(([id]) => this.plan().critical.has(id))
      .map(([, task]) => task.name)
      .join(' → '),
  );
  readonly selected = computed(() => {
    const id = this.diagram().interaction()?.selectedIds[0];
    return TASKS.some(([key]) => key === id) ? (id as string) : null;
  });
  readonly selectedName = computed(
    () => TASKS.find(([id]) => id === this.selected())?.[1].name ?? null,
  );
  readonly canShorten = computed(() => {
    const id = this.selected();
    return !!id && (this.durations().get(id) ?? 1) > 1;
  });

  textOf(node: DiagramNode): string {
    return String(node.data?.['text'] ?? '');
  }

  taskOf(node: DiagramNode): Task {
    return node.data as unknown as Task;
  }

  change(days: number): void {
    const id = this.selected();
    if (id) {
      this.apply(id, days);
    }
  }

  delay(): void {
    this.apply('interface', 2);
  }

  private durationIn(model: DiagramModel | null, id: string): number | undefined {
    const value = model?.nodes.find((node) => node.id === id)?.data?.['duration'];
    return typeof value === 'number' ? value : undefined;
  }

  private apply(id: string, days: number): void {
    const durations = new Map(this.durations());
    durations.set(id, Math.max(1, (durations.get(id) ?? 1) + days));
    const plan = schedule(durations);
    const model = this.store.getSnapshot();
    this.edits += 1;
    this.store.transact({
      id: `plan-${this.edits}`,
      origin: { kind: 'user' },
      commands: TASKS.map(([key]) => {
        const node = model.nodes.find((entry) => entry.id === key) as DiagramNode;
        const duration = durations.get(key) ?? 1;
        return {
          kind: 'update' as const,
          collection: 'nodes' as const,
          id: key,
          changes: {
            bounds: bounds(key, plan.start.get(key) ?? 0, duration),
            data: { ...node.data, duration },
            ports: node.ports.map((port) =>
              port.id.endsWith('-finish')
                ? { ...port, position: { x: duration * DAY - 8, y: port.position.y } }
                : port,
            ),
          },
        };
      }),
    });
  }
}
