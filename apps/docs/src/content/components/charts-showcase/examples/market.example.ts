import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxCandle, TxCandlestickChart } from '@tectra-ng/charts/candlestick';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

function candles(count: number): TxCandle[] {
  const result: TxCandle[] = [];
  let close = 142;
  for (let index = 0; result.length < count; index += 1) {
    const date = new Date(2026, 5, 1 + index);
    if (date.getDay() === 0 || date.getDay() === 6) {
      continue;
    }
    const wave = Math.sin(index * 0.31) * 2.2 + Math.cos(index * 0.13) * 1.7 + 0.12;
    const open = close;
    close = Math.round((open + wave) * 100) / 100;
    const spread = 0.7 + Math.abs(Math.sin(index * 1.7)) * 1.5;
    result.push({
      x: date,
      open,
      close,
      high: Math.round((Math.max(open, close) + spread) * 100) / 100,
      low: Math.round((Math.min(open, close) - spread * 0.8) * 100) / 100,
      volume: Math.round(1400 + Math.abs(wave) * 950 + ((index * 37) % 600)),
    });
  }
  return result;
}

const ALL = candles(126);

@Component({
  selector: 'charts-showcase-market-example',
  imports: [TxCandlestickChart, TxSelectButton, FormsModule],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">TXN · share price</h3>
          <p class="sub">
            {{ last().close.toFixed(2) }} USD
            <span [class.up]="change() >= 0" [class.down]="change() < 0"
              >{{ change() >= 0 ? '+' : '' }}{{ change() }}%</span
            >
            over the range
          </p>
        </div>
        <div class="controls">
          <tx-select-button
            ariaLabel="Range"
            size="small"
            [options]="ranges"
            [allowEmpty]="false"
            [(ngModel)]="range"
          />
          <tx-select-button
            ariaLabel="Bars"
            size="small"
            [options]="variants"
            [allowEmpty]="false"
            [(ngModel)]="variant"
          />
        </div>
      </header>
      <tx-candlestick-chart
        [data]="data()"
        [variant]="variant()"
        [valueFormat]="price"
        [height]="420"
        ariaLabel="Share price and volume"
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
    .up {
      color: var(--tx-success-text, var(--tx-text-primary));
    }
    .down {
      color: var(--tx-danger-text, var(--tx-text-primary));
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ChartsShowcaseMarketExample {
  readonly ranges = [
    { label: '1M', value: 21 },
    { label: '3M', value: 63 },
    { label: '6M', value: 126 },
  ];
  readonly variants = [
    { label: 'Candles', value: 'candle' },
    { label: 'OHLC', value: 'ohlc' },
  ];
  readonly range = signal(63);
  readonly variant = signal<'candle' | 'ohlc'>('candle');
  readonly data = computed(() => ALL.slice(-this.range()));
  readonly last = computed(() => this.data()[this.data().length - 1]);
  readonly change = computed(() => {
    const first = this.data()[0].open;
    return Math.round(((this.last().close - first) / first) * 1000) / 10;
  });
  readonly price = (value: number) => value.toFixed(2);
}
