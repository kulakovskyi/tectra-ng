import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TxDiagram, TxDiagramNodeTemplate, TxDiagramViewport } from '@tectra-ng/diagram';
import type { DiagramModelInput, DiagramNode } from '@tectra-ng/diagram/model';
import { TxAvatar } from '@tectra-ng/ui/avatar';
import { TxTag } from '@tectra-ng/ui/tag';

interface Step {
  readonly kind: string;
  readonly title: string;
  readonly detail: string;
  readonly tone: 'info' | 'warn' | 'success';
}

const step = (id: string, x: number, y: number, data: Step) => ({
  id,
  type: 'step',
  bounds: { x, y, width: 220, height: 112 },
  data: { ...data },
  ports: [
    {
      id: `${id}-in`,
      position: { x: 0, y: 0.5 },
      mode: 'dynamic' as const,
      direction: 'input' as const,
    },
    {
      id: `${id}-out`,
      position: { x: 1, y: 0.5 },
      mode: 'dynamic' as const,
      direction: 'output' as const,
    },
  ],
});

@Component({
  selector: 'diagram-node-templates-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramNodeTemplate, TxTag, TxAvatar],
  template: `
    <tx-diagram [value]="flow">
      <ng-template txDiagramNode="step" let-node>
        @let step = stepOf(node);
        <article class="card">
          <header class="head">
            <tx-tag size="small" [severity]="step.tone" [value]="step.kind" />
          </header>
          <strong class="title">{{ step.title }}</strong>
          <span class="detail">{{ step.detail }}</span>
        </article>
      </ng-template>
      <ng-template txDiagramNode="person" let-node>
        @let person = personOf(node);
        <div class="person">
          <tx-avatar size="small" shape="circle" [label]="person.initials" />
          <span>{{ person.name }}</span>
        </div>
      </ng-template>
      <tx-diagram-viewport label="Onboarding automation" autoFit class="canvas" />
    </tx-diagram>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .canvas {
      height: 24rem;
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
    .head {
      display: flex;
    }
    .title {
      font-size: 15px;
    }
    .detail {
      color: var(--tx-text-muted);
      font-size: 12px;
    }
    .person {
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 8px;
      height: 100%;
      padding: 0 12px;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: var(--tx-radius-full);
      background: var(--tx-surface-card);
      white-space: nowrap;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramNodeTemplatesExample {
  stepOf(node: DiagramNode): Step {
    return node.data as unknown as Step;
  }

  personOf(node: DiagramNode): { name: string; initials: string } {
    return node.data as unknown as { name: string; initials: string };
  }

  readonly flow: DiagramModelInput = {
    nodes: [
      step('signup', 0, 0, {
        kind: 'Trigger',
        title: 'Account created',
        detail: 'A new customer arrives',
        tone: 'info',
      }),
      step('plan', 300, 0, {
        kind: 'Condition',
        title: 'Choose a plan',
        detail: 'Team or personal',
        tone: 'warn',
      }),
      step('invite', 600, 0, {
        kind: 'Action',
        title: 'Invite teammates',
        detail: 'Bring the team together',
        tone: 'success',
      }),
      {
        id: 'owner',
        type: 'person',
        bounds: { x: 300, y: 170, width: 160, height: 44 },
        data: { name: 'Mira Patel', initials: 'MP' },
      },
    ],
    connectors: [
      {
        id: 'c1',
        type: 'bezier',
        source: { kind: 'node', nodeId: 'signup', portId: 'signup-out' },
        target: { kind: 'node', nodeId: 'plan', portId: 'plan-in' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'c2',
        type: 'bezier',
        source: { kind: 'node', nodeId: 'plan', portId: 'plan-out' },
        target: { kind: 'node', nodeId: 'invite', portId: 'invite-in' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'c3',
        type: 'straight',
        source: { kind: 'node', nodeId: 'owner' },
        target: { kind: 'node', nodeId: 'plan' },
        strokeDash: [4, 4],
      },
    ],
  };
}
