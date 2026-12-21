import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TxLocaleService } from '@tectra-ng/core/i18n';
import {
  TxHeatmap,
  TxHeatmapCalendarValue,
  TxHeatmapLegendItem,
  heatmapCalendar,
} from '@tectra-ng/charts/heatmap';

const DAY = 86_400_000;
const START = Date.UTC(2026, 0, 1);

@Component({
  selector: 'charts-showcase-activity-example',
  imports: [TxHeatmap],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">Activity</h3>
          <p class="sub">{{ total() }} changes in 2026 · busiest day {{ busiest() }}</p>
        </div>
      </header>
      <tx-heatmap
        [groups]="calendar().groups"
        [rows]="calendar().rows"
        [legend]="legend"
        [scaleSteps]="4"
        [labels]="{ empty: 'No changes', region: 'Changes in 2026' }"
        [dt]="{
          heatmap: {
            leadWidth: '36px',
            leadFontSize: '10.5px',
            leadColor: 'var(--tx-text-muted)',
            rowPaddingY: '1.75px',
            rowBorderColor: 'transparent',
          },
        }"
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
export default class ChartsShowcaseActivityExample {
  private readonly locale = inject(TxLocaleService);
  readonly values: TxHeatmapCalendarValue[] = Array.from({ length: 365 }, (_, day) => {
    const date = new Date(START + day * DAY);
    const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6;
    const season = 1 + Math.sin((day / 365) * Math.PI * 2 - 1);
    const value = weekend ? (day % 6 === 0 ? 1 : 0) : Math.round(((day * 7) % 11) * season * 0.6);
    return { date: date.toISOString().slice(0, 10), value };
  });
  readonly calendar = computed(() =>
    heatmapCalendar(this.values, {
      from: '2026-01-01',
      to: '2026-12-31',
      intl: this.locale.locale().intl,
    }),
  );
  readonly total = computed(() => this.values.reduce((sum, entry) => sum + entry.value, 0));
  readonly busiest = computed(
    () => this.values.reduce((best, entry) => (entry.value > best.value ? entry : best)).date,
  );
  readonly legend: TxHeatmapLegendItem[] = [
    { value: 3, label: '1–3' },
    { value: 6, label: '4–6' },
    { value: 9, label: '7–9' },
    { value: 12, label: '10+' },
  ];
}
