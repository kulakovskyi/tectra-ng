import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxPieChart, TxPieData } from '@tectra-ng/charts/pie';
import { TxSegmentedBar, TxSegmentedBarItem } from '@tectra-ng/charts/segmented-bar';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

@Component({
  selector: 'charts-showcase-traffic-example',
  imports: [TxPieChart, TxSegmentedBar, TxSelectButton, FormsModule],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">Traffic sources</h3>
          <p class="sub">Visits in November</p>
        </div>
        <tx-select-button
          ariaLabel="Shape"
          size="small"
          [options]="shapes"
          [allowEmpty]="false"
          [(ngModel)]="shape"
        />
      </header>
      <tx-pie-chart
        [pieData]="sources"
        legendValues
        legendPosition="right"
        [donutSize]="shape() === 'pie' ? '0%' : '64%'"
        [startAngle]="shape() === 'half' ? -90 : 0"
        [endAngle]="shape() === 'half' ? 90 : 360"
        [totalLabel]="shape() === 'pie' ? '' : 'Visits'"
        valueFormat="compact"
        [height]="320"
        ariaLabel="Visits by traffic source"
      />
      <div class="split">
        <span class="sub">Search, by engine</span>
        <tx-segmented-bar [items]="search" ariaLabel="Search visits by engine" />
      </div>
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
    .split {
      display: grid;
      gap: var(--tx-space-2);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ChartsShowcaseTrafficExample {
  readonly sources: TxPieData = {
    series: [48200, 21900, 15400, 9800, 4700],
    labels: ['Search', 'Direct', 'Social', 'Referral', 'Email'],
  };
  readonly shapes = [
    { label: 'Donut', value: 'donut' },
    { label: 'Pie', value: 'pie' },
    { label: 'Half', value: 'half' },
  ];
  readonly shape = signal('donut');
  readonly search: TxSegmentedBarItem[] = [
    { key: 'main', label: 'Main engine', value: 31200, tone: 'primary' },
    { key: 'second', label: 'Second engine', value: 11400, tone: 'info' },
    { key: 'others', label: 'Others', value: 5600, tone: 'neutral' },
  ];
}
