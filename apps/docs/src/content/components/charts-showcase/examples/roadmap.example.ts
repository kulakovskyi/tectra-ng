import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxGanttChart, TxGanttTask } from '@tectra-ng/charts/gantt';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

@Component({
  selector: 'charts-showcase-roadmap-example',
  imports: [TxGanttChart, TxToggleSwitch, FormsModule],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">Release 4.0</h3>
          <p class="sub">Plan, build, test and ship — November to January</p>
        </div>
        <div class="controls">
          <tx-toggle-switch label="Dependencies" [(ngModel)]="links" />
        </div>
      </header>
      <tx-gantt-chart
        [tasks]="tasks"
        today="2026-11-24"
        maxHeight="640px"
        [showDependencies]="links()"
        dependencyHighlight
        ariaLabel="Release 4.0 roadmap"
      />
    </section>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .panel {
      display: grid;
      gap: var(--tx-space-4);
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--tx-space-3);
    }
    .title {
      margin: 0;
      font-size: 18px;
    }
    .sub {
      margin: 2px 0 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
    .controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--tx-space-3);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ChartsShowcaseRoadmapExample {
  readonly links = signal(true);
  readonly tasks: TxGanttTask[] = [
    {
      id: 'scope',
      label: 'Scope',
      group: 'Plan',
      start: '2026-11-02',
      end: '2026-11-06',
      progress: 100,
    },
    {
      id: 'design',
      label: 'Design',
      group: 'Plan',
      start: '2026-11-09',
      end: '2026-11-20',
      progress: 100,
      dependsOn: ['scope'],
    },
    {
      id: 'api',
      label: 'API',
      group: 'Build',
      start: '2026-11-16',
      end: '2026-12-04',
      progress: 70,
      dependsOn: ['scope'],
    },
    {
      id: 'web',
      label: 'Web app',
      group: 'Build',
      start: '2026-11-23',
      end: '2026-12-11',
      progress: 45,
      dependsOn: ['design'],
    },
    {
      id: 'mobile',
      label: 'Mobile apps',
      group: 'Build',
      start: '2026-11-30',
      end: '2026-12-18',
      progress: 20,
      dependsOn: ['design', 'api'],
    },
    {
      id: 'beta',
      label: 'Beta',
      group: 'Test',
      start: '2026-12-14',
      end: '2026-12-28',
      progress: 0,
      dependsOn: ['web'],
    },
    {
      id: 'fixes',
      label: 'Fixes',
      group: 'Test',
      start: '2026-12-21',
      end: '2027-01-08',
      progress: 0,
      dependsOn: ['beta', 'mobile'],
    },
    {
      id: 'launch',
      label: 'Launch',
      group: 'Ship',
      start: '2027-01-12',
      end: '2027-01-12',
      milestone: true,
      dependsOn: ['fixes'],
    },
  ];
}
