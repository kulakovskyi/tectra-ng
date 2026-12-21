import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import {
  TxDiagram,
  TxDiagramCommand,
  TxDiagramNodeTemplate,
  TxDiagramViewport,
} from '@tectra-ng/diagram';
import type { DiagramModelInput, DiagramNode } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxTag } from '@tectra-ng/ui/tag';

interface Step {
  readonly category: 'Trigger' | 'Condition' | 'Action' | 'Outcome';
  readonly title: string;
  readonly detail: string;
  readonly setting: string;
}

const TONES = {
  Trigger: 'info',
  Condition: 'warn',
  Action: 'secondary',
  Outcome: 'success',
} as const;

const step = (id: string, x: number, y: number, data: Step) => ({
  id,
  type: 'step',
  bounds: { x, y, width: 220, height: 128 },
  data: { ...data },
  ports: [
    { id: `${id}-in`, position: { x: 0, y: 64 } },
    { id: `${id}-out`, position: { x: 220, y: 64 } },
  ],
});
const link = (source: string, target: string, label?: string) => ({
  id: `${source}-${target}`,
  type: 'bezier' as const,
  source: { kind: 'node' as const, nodeId: source, portId: `${source}-out` },
  target: { kind: 'node' as const, nodeId: target, portId: `${target}-in` },
  targetDecorator: { kind: 'arrow' as const, size: 8 },
  labels: label
    ? [
        {
          id: `${source}-${target}-label`,
          text: label,
          position: { x: 0, y: -12 },
          path: { fraction: 0.5 },
        },
      ]
    : [],
});

const FLOW: DiagramModelInput = {
  nodes: [
    step('signup', 0, 140, {
      category: 'Trigger',
      title: 'Account created',
      detail: 'Runs when someone signs up',
      setting: 'account.created',
    }),
    step('plan', 300, 140, {
      category: 'Condition',
      title: 'Which plan?',
      detail: 'Branches on the chosen plan',
      setting: 'account.plan',
    }),
    step('team', 600, 20, {
      category: 'Action',
      title: 'Invite the team',
      detail: 'Sends invites to teammates',
      setting: 'email.invite',
    }),
    step('tips', 600, 260, {
      category: 'Action',
      title: 'Send first tips',
      detail: 'A short getting-started mail',
      setting: 'email.tips',
    }),
    step('workspace', 900, 20, {
      category: 'Outcome',
      title: 'Workspace ready',
      detail: 'Shared space with seats',
      setting: 'workspace.ready',
    }),
    step('solo', 900, 260, {
      category: 'Outcome',
      title: 'Solo onboarding',
      detail: 'Personal checklist',
      setting: 'onboarding.solo',
    }),
  ],
  connectors: [
    link('signup', 'plan'),
    link('plan', 'team', 'Team plan'),
    link('plan', 'tips', 'Personal plan'),
    link('team', 'workspace'),
    link('tips', 'solo'),
  ],
};

const JOURNEYS: Record<string, readonly string[]> = {
  team: ['signup', 'signup-plan', 'plan', 'plan-team', 'team', 'team-workspace', 'workspace'],
  personal: ['signup', 'signup-plan', 'plan', 'plan-tips', 'tips', 'tips-solo', 'solo'],
};

@Component({
  selector: 'diagram-showcase-automation-studio-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramNodeTemplate, TxDiagramCommand, TxButton, TxTag],
  template: `
    <tx-diagram #diagram [value]="flow" (commit)="revision.set($event.revision)">
      <ng-template txDiagramNode="step" let-node>
        @let item = stepOf(node);
        <article class="card" [attr.data-tone]="item.category">
          <header class="head">
            <tx-tag size="small" [severity]="tone(item.category)" [value]="item.category" />
          </header>
          <strong class="title">{{ item.title }}</strong>
          <span class="detail">{{ item.detail }}</span>
          <code class="setting">{{ item.setting }}</code>
        </article>
      </ng-template>
      <div class="layout">
        <div class="toolbar">
          <span class="caption">Trace a journey</span>
          <button
            txButton
            size="small"
            variant="outlined"
            label="Team plan"
            (click)="trace('team')"
          ></button>
          <button
            txButton
            size="small"
            variant="outlined"
            label="Personal plan"
            (click)="trace('personal')"
          ></button>
          <button
            txButton
            size="small"
            icon="plus"
            label="Add step"
            [disabled]="!selectedStep()"
            (click)="addStep()"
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
            label="Fit"
            txDiagramCommand="fit"
          ></button>
        </div>
        <tx-diagram-viewport label="Onboarding workflow" autoFit class="canvas" />
        <p class="status" role="status">
          Sample workspace · changes stay in this demo · {{ counts() }}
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
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
    .canvas {
      height: 34rem;
    }
    .card {
      box-sizing: border-box;
      display: grid;
      gap: 4px;
      align-content: start;
      height: 100%;
      padding: 12px 14px;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: var(--tx-diagram-node-card-radius);
      background: var(--tx-surface-card);
    }
    .title {
      font-size: 15px;
    }
    .detail {
      color: var(--tx-text-muted);
      font-size: 12px;
    }
    .setting {
      color: var(--tx-text-muted);
      font-family: var(--tx-font-mono);
      font-size: 11px;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramShowcaseAutomationStudioExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  readonly flow = FLOW;
  readonly revision = signal(0);
  private added = 0;
  readonly selectedStep = computed(() => {
    const id = this.diagram().interaction()?.selectedIds[0];
    return id &&
      this.diagram()
        .model()
        ?.nodes.some((node) => node.id === id)
      ? id
      : null;
  });
  readonly counts = computed(() => {
    this.revision();
    const model = this.diagram().model();
    return `${model?.nodes.length ?? 0} steps · ${model?.connectors.length ?? 0} connections`;
  });

  stepOf(node: DiagramNode): Step {
    return node.data as unknown as Step;
  }

  tone(category: Step['category']): 'info' | 'warn' | 'secondary' | 'success' {
    return TONES[category];
  }

  trace(journey: string): void {
    const session = this.diagram().session();
    session?.select([...JOURNEYS[journey]]);
    session?.fit([...JOURNEYS[journey]]);
  }

  addStep(): void {
    const from = this.selectedStep();
    const store = this.diagram().activeStore();
    const source = from ? store?.getRecord('nodes', from) : undefined;
    if (!store || !source) {
      return;
    }
    this.added += 1;
    const id = `added-${this.added}`;
    const model = store.getSnapshot();
    const node = {
      ...step(id, source.bounds.x + 300, source.bounds.y + 160, {
        category: 'Action',
        title: 'New step',
        detail: 'Describe what happens',
        setting: 'custom.step',
      }),
      pageId: source.pageId,
      layerId: source.layerId,
      rotation: 0,
      labels: [],
    };
    const connector = {
      ...link(from as string, id),
      pageId: source.pageId,
      layerId: source.layerId,
      waypoints: [],
    };
    store.transact({
      id: `add-step-${this.added}-${model.nodes.length}`,
      origin: { kind: 'user' },
      commands: [
        { kind: 'add', collection: 'nodes', record: node },
        { kind: 'add', collection: 'connectors', record: connector },
      ],
    });
    this.diagram().session()?.select([id]);
  }
}
