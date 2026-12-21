import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxAmount } from '@tectra-ng/ui/amount';
import { TxChartAnnotation, TxChartSeries } from '@tectra-ng/charts/core';
import { TxLineChart } from '@tectra-ng/charts/line';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const DAY = 86_400_000;
const START = new Date(2026, 0, 1).getTime();
const days = Array.from({ length: 365 }, (_, index) => new Date(START + index * DAY));
const revenue = days.map((_, index) =>
  Math.round(
    4200 +
      index * 9 +
      Math.sin(index / 9) * 620 +
      Math.cos(index / 3.1) * 240 +
      (index > 130 && index < 160 ? 900 : 0),
  ),
);
const refunds = revenue.map((value, index) =>
  Math.round(value * (0.06 + Math.sin(index / 21) * 0.015)),
);

@Component({
  selector: 'charts-showcase-revenue-example',
  imports: [TxLineChart, TxSelectButton, TxAmount, FormsModule],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">Revenue</h3>
          <p class="sub">Daily, after taxes</p>
        </div>
        <tx-select-button
          ariaLabel="Period"
          size="small"
          [options]="periods"
          [allowEmpty]="false"
          [ngModel]="period()"
          (ngModelChange)="choose($event)"
        />
      </header>
      <div class="kpis">
        <div class="kpi">
          <span class="kpi__label">Total</span>
          <tx-amount class="kpi__value" [amount]="total()" currency="USD" format="1.0-0" />
        </div>
        <div class="kpi">
          <span class="kpi__label">Daily average</span>
          <tx-amount class="kpi__value" [amount]="average()" currency="USD" format="1.0-0" />
        </div>
        <div class="kpi">
          <span class="kpi__label">Change</span>
          <span class="kpi__value" [class.up]="growth() >= 0"
            >{{ growth() >= 0 ? '+' : '' }}{{ growth() }}%</span
          >
        </div>
      </div>
      <tx-line-chart
        [series]="series"
        [categories]="days"
        xType="time"
        curve="smooth"
        area
        brush
        zoom
        [(xRange)]="range"
        [annotations]="annotations"
        [valueFormat]="{ currency: 'USD' }"
        [height]="420"
        ariaLabel="Daily revenue and refunds in 2026"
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
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      gap: var(--tx-space-3);
    }
    .kpi {
      display: grid;
      gap: 2px;
      padding: var(--tx-space-3);
      border-radius: 12px;
      background: var(--tx-surface-ground, var(--tx-surface-50));
    }
    .kpi__label {
      color: var(--tx-text-muted);
      font-size: 12px;
    }
    .kpi__value {
      font-size: 20px;
      font-weight: 650;
      font-variant-numeric: tabular-nums;
    }
    .up {
      color: var(--tx-success-text, var(--tx-text-primary));
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ChartsShowcaseRevenueExample {
  readonly days = days;
  readonly series: TxChartSeries[] = [
    { name: 'Revenue', data: revenue },
    { name: 'Refunds', data: refunds },
  ];
  readonly annotations: TxChartAnnotation[] = [
    {
      type: 'x-band',
      from: days[130].getTime(),
      to: days[160].getTime(),
      label: 'Summer campaign',
      tone: 'primary',
    },
    { type: 'x-line', x: days[245].getTime(), label: 'New pricing', tone: 'warn' },
  ];
  readonly periods = [
    { label: '90 days', value: 90 },
    { label: '180 days', value: 180 },
    { label: 'Year', value: 365 },
  ];
  readonly period = signal(180);
  readonly range = signal<readonly [number, number] | null>([
    days[365 - 180].getTime(),
    days[364].getTime(),
  ]);
  private readonly window = computed(() => {
    const range = this.range();
    const from = range ? days.findIndex((day) => day.getTime() >= range[0]) : 0;
    const to = range ? days.filter((day) => day.getTime() <= range[1]).length - 1 : days.length - 1;
    return revenue.slice(Math.max(0, from), Math.max(from, to) + 1);
  });
  readonly total = computed(() => this.window().reduce((sum, value) => sum + value, 0));
  readonly average = computed(() => Math.round(this.total() / Math.max(1, this.window().length)));
  readonly growth = computed(() => {
    const values = this.window();
    const first = values.slice(0, 7).reduce((sum, value) => sum + value, 0);
    const last = values.slice(-7).reduce((sum, value) => sum + value, 0);
    return first ? Math.round(((last - first) / first) * 1000) / 10 : 0;
  });

  choose(period: number): void {
    this.period.set(period);
    this.range.set(period === 365 ? null : [days[365 - period].getTime(), days[364].getTime()]);
  }
}
