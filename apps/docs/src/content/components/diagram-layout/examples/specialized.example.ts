import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramNodeTemplate, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  TxDiagramLayout,
  type DiagramFunnelStage,
  type DiagramLayoutOptions,
  createDiagramFunnelGeometry,
  specializedDiagramLayout,
} from '@tectra-ng/diagram/layout';
import type {
  DiagramConnectorInput,
  DiagramModelInput,
  DiagramNode,
  DiagramNodeInput,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

type Kind = 'spiral' | 'funnel' | 'fishbone';

const box = (id: string, text: string, width = 96, height = 36): DiagramNodeInput => ({
  id,
  type: 'rectangle',
  bounds: { x: 0, y: 0, width, height },
  labels: [{ id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' }],
});
const dot = (id: string): DiagramNodeInput => ({
  id,
  type: 'ellipse',
  bounds: { x: 0, y: 0, width: 10, height: 10 },
});
const line = (source: string, target: string): DiagramConnectorInput => ({
  id: `${source}-${target}`,
  type: 'straight',
  source: { kind: 'node', nodeId: source },
  target: { kind: 'node', nodeId: target },
});

const STAGES = [
  'Idea',
  'Sketch',
  'Brief',
  'Plan',
  'Design',
  'Build',
  'Test',
  'Pilot',
  'Launch',
  'Learn',
  'Grow',
  'Repeat',
];
const FUNNEL = createDiagramFunnelGeometry({
  stages: [
    { id: 'visits', value: 12000 },
    { id: 'leads', value: 4200 },
    { id: 'sales', value: 900 },
    { id: 'retained', value: 640 },
  ],
  maxWidth: 360,
  minWidth: 120,
  stageHeight: 56,
});
const FUNNEL_STAGES = FUNNEL.ok ? FUNNEL.stages : [];
const FUNNEL_NAMES: Record<string, string> = {
  visits: 'Visits',
  leads: 'Leads',
  sales: 'Sales',
  retained: 'Retained',
};

const MODELS: Record<Kind, DiagramModelInput> = {
  spiral: {
    nodes: STAGES.map((text) => box(text.toLowerCase(), text, 84, 32)),
    connectors: STAGES.slice(1).map((text, index) => ({
      ...line(STAGES[index].toLowerCase(), text.toLowerCase()),
      type: 'bezier' as const,
    })),
  },
  funnel: {
    nodes: FUNNEL_STAGES.map((stage) => ({
      id: stage.id,
      type: 'funnel-stage',
      bounds: { x: 0, y: 0, width: stage.bounds.width, height: stage.bounds.height },
      data: {
        name: FUNNEL_NAMES[stage.id],
        value: stage.value,
        points: stage.polygon.map((point) => `${point.x},${point.y}`).join(' '),
      },
    })),
  },
  fishbone: {
    nodes: [
      box('start', 'Start', 64),
      box('effect', 'Late releases', 120, 48),
      dot('s1'),
      dot('s2'),
      dot('s3'),
      box('people', 'People'),
      box('process', 'Process'),
      box('tools', 'Tools'),
      box('training', 'Training', 88, 28),
      dot('j-training'),
      box('handoffs', 'Handoffs', 88, 28),
      dot('j-handoffs'),
      box('ci', 'Slow CI', 88, 28),
      dot('j-ci'),
    ],
    connectors: [
      line('start', 's1'),
      line('s1', 's2'),
      line('s2', 's3'),
      line('s3', 'effect'),
      line('people', 'j-training'),
      line('j-training', 's1'),
      line('training', 'j-training'),
      line('process', 'j-handoffs'),
      line('j-handoffs', 's2'),
      line('handoffs', 'j-handoffs'),
      line('tools', 'j-ci'),
      line('j-ci', 's3'),
      line('ci', 'j-ci'),
    ],
  },
};

@Component({
  selector: 'diagram-layout-specialized-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramNodeTemplate,
    TxDiagramLayout,
    TxButton,
    TxSelectButton,
    FormsModule,
  ],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-select-button
          ariaLabel="Shape"
          size="small"
          [options]="kinds"
          [allowEmpty]="false"
          [(ngModel)]="kind"
        />
        @if (kind() === 'spiral') {
          <button
            txButton
            size="small"
            severity="secondary"
            label="Reverse turn"
            (click)="clockwise.set(!clockwise())"
          ></button>
        }
        <button
          txButton
          size="small"
          icon="sitemap"
          label="Run layout"
          (click)="arrange()"
        ></button>
      </div>
      @for (current of [kind()]; track current) {
        <tx-diagram
          #diagram
          [value]="models[current]"
          [txDiagramLayout]="options()"
          [provider]="specialized"
          #layout="txDiagramLayout"
        >
          <ng-template txDiagramNode="funnel-stage" let-node>
            @let stage = stageOf(node);
            <svg
              class="stage"
              [attr.viewBox]="'0 0 ' + node.bounds.width + ' ' + node.bounds.height"
              aria-hidden="true"
            >
              <polygon [attr.points]="stage.points" />
            </svg>
            <span class="stage-label"
              >{{ stage.name }} · {{ stage.value.toLocaleString('en-US') }}</span
            >
          </ng-template>
          <tx-diagram-viewport [label]="current + ' layout'" autoFit class="canvas" />
        </tx-diagram>
      }
    </div>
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
    .canvas {
      height: 24rem;
    }
    .stage {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    .stage polygon {
      fill: var(--tx-primary-soft);
      stroke: var(--tx-primary-base);
      stroke-width: 1.5;
    }
    .stage-label {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      font-size: var(--tx-font-size-sm);
      font-weight: 600;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramLayoutSpecializedExample {
  private readonly diagram = viewChild<TxDiagram>('diagram');
  private readonly layout = viewChild<TxDiagramLayout>('layout');
  readonly specialized = specializedDiagramLayout;
  readonly models = MODELS;
  readonly kinds = [
    { label: 'Spiral', value: 'spiral' },
    { label: 'Funnel', value: 'funnel' },
    { label: 'Fishbone', value: 'fishbone' },
  ];
  readonly kind = signal<Kind>('spiral');
  readonly clockwise = signal(true);
  readonly options = computed<DiagramLayoutOptions>(() => {
    switch (this.kind()) {
      case 'spiral':
        return {
          direction: 'right',
          specialized: {
            kind: 'spiral',
            order: STAGES.map((text) => text.toLowerCase()),
            clockwise: this.clockwise(),
          },
        };
      case 'funnel':
        return {
          rankGap: 24,
          specialized: {
            kind: 'funnel',
            order: FUNNEL_STAGES.map((stage: DiagramFunnelStage) => stage.id),
          },
        };
      default:
        return {
          direction: 'right',
          nodeGap: 16,
          specialized: {
            kind: 'fishbone',
            tailId: 'start',
            effectId: 'effect',
            branches: [
              {
                junctionId: 's1',
                categoryId: 'people',
                causes: [{ id: 'training', junctionId: 'j-training' }],
              },
              {
                junctionId: 's2',
                categoryId: 'process',
                causes: [{ id: 'handoffs', junctionId: 'j-handoffs' }],
              },
              { junctionId: 's3', categoryId: 'tools', causes: [{ id: 'ci', junctionId: 'j-ci' }] },
            ],
          },
        };
    }
  });

  stageOf(node: DiagramNode): { name: string; value: number; points: string } {
    return node.data as unknown as { name: string; value: number; points: string };
  }

  async arrange(): Promise<void> {
    const state = await this.layout()?.run();
    if (state?.status === 'committed') {
      this.diagram()?.session()?.fit();
    }
  }
}
