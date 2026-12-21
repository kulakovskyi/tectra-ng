import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxSankeyAlign, TxSankeyChart, TxSankeyLink } from '@tectra-ng/charts/sankey';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

@Component({
  selector: 'charts-showcase-cash-flow-example',
  imports: [TxSankeyChart, TxSelectButton, FormsModule],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">Cash flow</h3>
          <p class="sub">From income to costs, 2026</p>
        </div>
        <tx-select-button
          ariaLabel="Node alignment"
          size="small"
          [options]="alignments"
          [allowEmpty]="false"
          [(ngModel)]="align"
        />
      </header>
      <tx-sankey-chart
        [links]="links"
        [align]="align()"
        [valueFormat]="{ currency: 'USD' }"
        [height]="420"
        ariaLabel="Cash flow from income to costs"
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
export default class ChartsShowcaseCashFlowExample {
  readonly alignments = [
    { label: 'Justify', value: 'justify' },
    { label: 'Left', value: 'left' },
  ];
  readonly align = signal<TxSankeyAlign>('justify');
  readonly links: TxSankeyLink[] = [
    { source: 'Subscriptions', target: 'Income', value: 6_400_000 },
    { source: 'Services', target: 'Income', value: 2_100_000 },
    { source: 'Licences', target: 'Income', value: 900_000 },
    { source: 'Income', target: 'Engineering', value: 4_200_000 },
    { source: 'Income', target: 'Sales', value: 1_900_000 },
    { source: 'Income', target: 'Operations', value: 1_300_000 },
    { source: 'Income', target: 'Profit', value: 2_000_000 },
    { source: 'Engineering', target: 'Salaries', value: 3_200_000 },
    { source: 'Engineering', target: 'Cloud', value: 1_000_000 },
    { source: 'Sales', target: 'Salaries', value: 1_100_000 },
    { source: 'Sales', target: 'Events', value: 800_000 },
    { source: 'Operations', target: 'Office', value: 700_000 },
    { source: 'Operations', target: 'Salaries', value: 600_000 },
  ];
}
