import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramNodeTemplate, TxDiagramViewport } from '@tectra-ng/diagram';
import type {
  DiagramModelInput,
  DiagramNode,
  DiagramSceneSettings,
} from '@tectra-ng/diagram/model';
import { TxAvatar } from '@tectra-ng/ui/avatar';
import { TxSelect } from '@tectra-ng/ui/select';
import { TxSelectButton } from '@tectra-ng/ui/select-button';
import { TxTag } from '@tectra-ng/ui/tag';

interface Person {
  readonly name: string;
  readonly role: string;
  readonly team: 'Leadership' | 'Design' | 'Engineering';
}

const people: [string, string | null, number, number, Person][] = [
  ['maya', null, 360, 0, { name: 'Maya Ortiz', role: 'Head of product', team: 'Leadership' }],
  ['ivo', 'maya', 120, 150, { name: 'Ivo Brandt', role: 'Design lead', team: 'Design' }],
  [
    'sena',
    'maya',
    600,
    150,
    { name: 'Sena Okafor', role: 'Engineering lead', team: 'Engineering' },
  ],
  ['lu', 'ivo', 0, 300, { name: 'Lu Chen', role: 'Product designer', team: 'Design' }],
  ['tom', 'ivo', 240, 300, { name: 'Tom Ricci', role: 'UX researcher', team: 'Design' }],
  ['ana', 'sena', 480, 300, { name: 'Ana Silva', role: 'Web engineer', team: 'Engineering' }],
  ['kai', 'sena', 720, 300, { name: 'Kai Werner', role: 'Platform engineer', team: 'Engineering' }],
];

const TEAM: DiagramModelInput = {
  nodes: people.map(([id, , x, y, person]) => ({
    id,
    type: 'person',
    bounds: { x, y, width: 200, height: 84 },
    data: { ...person },
  })),
  connectors: people
    .filter(([, lead]) => lead)
    .map(([id, lead]) => ({
      id: `${lead}-${id}`,
      type: 'orthogonal' as const,
      cornerRadius: 12,
      source: { kind: 'node' as const, nodeId: lead as string },
      target: { kind: 'node' as const, nodeId: id },
    })),
};

const LEADS = new Map(people.map(([id, lead]) => [id, lead]));

@Component({
  selector: 'diagram-showcase-team-map-example',
  imports: [
    TxDiagram,
    TxDiagramViewport,
    TxDiagramNodeTemplate,
    TxAvatar,
    TxSelect,
    TxSelectButton,
    TxTag,
    FormsModule,
  ],
  template: `
    <tx-diagram #diagram [value]="team" [sceneOptions]="settings">
      <ng-template txDiagramNode="person" let-node>
        @let person = personOf(node);
        <div class="card" [class.dim]="dimmed(person)" [class.line]="line().has(node.id)">
          <tx-avatar shape="circle" [label]="initials(person.name)" />
          <div class="who">
            <strong>{{ person.name }}</strong>
            <span>{{ person.role }}</span>
          </div>
          <tx-tag size="small" severity="secondary" [value]="person.team" />
        </div>
      </ng-template>
      <div class="layout">
        <div class="toolbar">
          <tx-select-button
            ariaLabel="Discipline"
            size="small"
            [options]="filters"
            [allowEmpty]="false"
            [(ngModel)]="filter"
          />
          <tx-select
            size="small"
            ariaLabel="Find a person"
            placeholder="Find a person"
            [options]="directory"
            [filter]="true"
            [ngModel]="null"
            (ngModelChange)="find($event)"
          />
        </div>
        <tx-diagram-viewport label="Team map" autoFit class="canvas" />
        <p class="status" role="status">{{ status() }}</p>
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
    .canvas {
      height: 32rem;
    }
    .card {
      box-sizing: border-box;
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 4px 10px;
      align-items: center;
      height: 100%;
      padding: 10px 12px;
      border: 1px solid var(--tx-diagram-node-stroke);
      border-radius: var(--tx-diagram-node-card-radius);
      background: var(--tx-surface-card);
      transition: opacity var(--tx-motion-duration-fast, 120ms);
    }
    .card tx-tag {
      grid-column: 2;
      justify-self: start;
    }
    .who {
      display: grid;
      min-width: 0;
    }
    .who span {
      color: var(--tx-text-muted);
      font-size: 12px;
    }
    .dim {
      opacity: 0.35;
    }
    .line {
      border-color: var(--tx-primary-base);
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramShowcaseTeamMapExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  readonly team = TEAM;
  readonly settings: DiagramSceneSettings = {
    routing: { bus: { direction: 'down', alignment: 0.5 } },
  };
  readonly filters = [
    { label: 'Everyone', value: 'all' },
    { label: 'Design', value: 'Design' },
    { label: 'Engineering', value: 'Engineering' },
  ];
  readonly filter = signal('all');
  readonly directory = people.map(([id, , , , person]) => ({ label: person.name, value: id }));
  readonly selected = computed(() => this.diagram().interaction()?.selectedIds[0] ?? null);
  readonly line = computed(() => {
    const ids = new Set<string>();
    let current = this.selected();
    while (current) {
      ids.add(current);
      current = LEADS.get(current) ?? null;
    }
    return ids;
  });
  readonly status = computed(() => {
    const id = this.selected();
    const chain = [...this.line()].map((entry) => people.find(([key]) => key === entry)?.[4].name);
    return id
      ? `Reporting line: ${chain.join(' → ')}`
      : 'Select a card to follow its reporting line.';
  });

  personOf(node: DiagramNode): Person {
    return node.data as unknown as Person;
  }

  initials(name: string): string {
    return name
      .split(' ')
      .map((part) => part[0])
      .join('');
  }

  dimmed(person: Person): boolean {
    return this.filter() !== 'all' && person.team !== this.filter() && person.team !== 'Leadership';
  }

  find(id: string | null): void {
    const session = this.diagram().session();
    if (id && session) {
      session.select([id]);
      session.focus(id);
      session.reveal(id);
    }
  }
}
