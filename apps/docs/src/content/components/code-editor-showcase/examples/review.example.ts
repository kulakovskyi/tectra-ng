import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxCodeDiff, TxCodeDiffSummary, TxCodeDiffView } from '@tectra-ng/code-editor';
import { TxSelectButton } from '@tectra-ng/ui/select-button';
import { TxTag } from '@tectra-ng/ui/tag';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

const BEFORE = `export async function fetchOrders(userId: string) {
  const response = await fetch('/api/orders?user=' + userId);
  const data = await response.json();
  return data.orders;
}

export function total(orders: Order[]) {
  let sum = 0;
  for (const order of orders) {
    sum += order.price;
  }
  return sum;
}`;

const AFTER = `export async function fetchOrders(userId: string, signal?: AbortSignal): Promise<Order[]> {
  const response = await fetch(\`/api/orders?user=\${encodeURIComponent(userId)}\`, { signal });
  if (!response.ok) {
    throw new Error(\`Orders failed: \${response.status}\`);
  }
  const data: { orders: Order[] } = await response.json();
  return data.orders;
}

export function total(orders: readonly Order[]): number {
  return orders.reduce((sum, order) => sum + order.price * order.quantity, 0);
}`;

@Component({
  selector: 'code-editor-showcase-review-example',
  imports: [TxCodeDiff, TxSelectButton, TxTag, TxToggleSwitch, FormsModule],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">orders.ts</h3>
          <p class="sub stats">
            <tx-tag size="small" severity="success" [value]="'+' + (summary()?.added ?? 0)" />
            <tx-tag size="small" severity="danger" [value]="'−' + (summary()?.removed ?? 0)" />
            {{ summary()?.changes ?? 0 }} changes
          </p>
        </div>
        <div class="controls">
          <tx-select-button
            ariaLabel="View"
            size="small"
            [options]="views"
            [allowEmpty]="false"
            [(ngModel)]="view"
          />
          <tx-toggle-switch label="Edit" [(ngModel)]="editable" />
        </div>
      </header>
      <tx-code-diff
        language="typescript"
        [original]="before"
        [(value)]="after"
        [view]="view()"
        [readOnly]="!editable()"
        lineNumbers
        height="420px"
        ariaLabel="Changes to orders.ts"
        (changed)="summary.set($event)"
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
    .stats {
      display: flex;
      align-items: center;
      gap: var(--tx-space-2);
    }
    .controls {
      display: flex;
      align-items: center;
      gap: var(--tx-space-3);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class CodeEditorShowcaseReviewExample {
  readonly before = BEFORE;
  readonly after = signal(AFTER);
  readonly views = [
    { label: 'Split', value: 'split' },
    { label: 'Inline', value: 'inline' },
  ];
  readonly view = signal<TxCodeDiffView>('split');
  readonly editable = signal(false);
  readonly summary = signal<TxCodeDiffSummary | null>(null);
}
