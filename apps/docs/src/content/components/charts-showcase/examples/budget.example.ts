import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { TxComboChart, TxComboChartSeries } from '@tectra-ng/charts/combo';

const BUDGET = [120, 120, 130, 130, 140, 150, 150, 150, 160, 160, 170, 180].map(
  (value) => value * 1000,
);
const ACTUAL = [112, 125, 128, 141, 137, 162, 148, 155, 171, 158, 176, 194].map(
  (value) => value * 1000,
);

@Component({
  selector: 'charts-showcase-budget-example',
  imports: [TxComboChart],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">Budget against actual</h3>
          <p class="sub">Operating spend, {{ over() }} months over budget</p>
        </div>
      </header>
      <tx-combo-chart
        [series]="series"
        [categories]="months"
        [valueFormat]="{ currency: 'USD' }"
        y2ValueFormat="percent"
        yAxisTitle="Spend"
        y2AxisTitle="Variance"
        [height]="400"
        ariaLabel="Monthly budget, actual spend and variance"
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
export default class ChartsShowcaseBudgetExample {
  readonly months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  readonly series: TxComboChartSeries[] = [
    { name: 'Budget', data: BUDGET },
    { name: 'Actual', data: ACTUAL },
    {
      name: 'Variance',
      data: ACTUAL.map(
        (value, index) => Math.round(((value - BUDGET[index]) / BUDGET[index]) * 1000) / 10,
      ),
      type: 'line',
      axis: 'secondary',
    },
  ];
  readonly over = computed(() => ACTUAL.filter((value, index) => value > BUDGET[index]).length);
}
