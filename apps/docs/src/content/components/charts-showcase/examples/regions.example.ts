import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxColumnChart } from '@tectra-ng/charts/column';
import { TxChartSeries } from '@tectra-ng/charts/core';
import { TxSelectButton } from '@tectra-ng/ui/select-button';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

@Component({
  selector: 'charts-showcase-regions-example',
  imports: [TxColumnChart, TxSelectButton, TxToggleSwitch, FormsModule],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">Sales by region</h3>
          <p class="sub">Units sold this quarter</p>
        </div>
        <div class="controls">
          <tx-select-button
            ariaLabel="Layout"
            size="small"
            [options]="layouts"
            [allowEmpty]="false"
            [(ngModel)]="layout"
          />
          <tx-toggle-switch label="Bars" [(ngModel)]="horizontal" />
        </div>
      </header>
      <tx-column-chart
        [series]="series"
        [categories]="regions"
        [stacked]="layout() !== 'grouped'"
        [stackType]="layout() === 'percent' ? '100%' : 'normal'"
        [horizontal]="horizontal()"
        [dataLabels]="layout() === 'stacked'"
        [valueFormat]="layout() === 'percent' ? 'percent' : 'compact'"
        [height]="400"
        ariaLabel="Units sold by region and product line"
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
export default class ChartsShowcaseRegionsExample {
  readonly regions = ['North', 'South', 'East', 'West', 'Central', 'Islands'];
  readonly series: TxChartSeries[] = [
    { name: 'Laptops', data: [4200, 3100, 3800, 4600, 2900, 1200] },
    { name: 'Phones', data: [6100, 5400, 5900, 6800, 4300, 2100] },
    { name: 'Tablets', data: [1900, 1500, 2100, 2400, 1300, 600] },
    { name: 'Accessories', data: [3300, 2800, 3000, 3900, 2500, 1400] },
  ];
  readonly layouts = [
    { label: 'Grouped', value: 'grouped' },
    { label: 'Stacked', value: 'stacked' },
    { label: '100%', value: 'percent' },
  ];
  readonly layout = signal('stacked');
  readonly horizontal = signal(false);
}
