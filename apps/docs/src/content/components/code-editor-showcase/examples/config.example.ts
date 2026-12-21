import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { TxCodeEditor } from '@tectra-ng/code-editor';
import { TxButton } from '@tectra-ng/ui/button';
import { TxMessage } from '@tectra-ng/ui/message';
import { TxTag } from '@tectra-ng/ui/tag';

const CONFIG = `{
  "name": "storefront",
  "region": "eu-west",
  "replicas": 3,
  "features": {
    "newCheckout": true,
    "giftCards": false,
    "darkMode": true,
    "betaSearch": false
  }
}`;

type Parsed =
  | { ok: true; value: { name?: string; replicas?: number; features?: Record<string, boolean> } }
  | { ok: false; message: string };

@Component({
  selector: 'code-editor-showcase-config-example',
  imports: [TxCodeEditor, TxButton, TxMessage, TxTag],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">storefront.json</h3>
          <p class="sub">Deployment settings</p>
        </div>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Format"
          [disabled]="!parsed().ok"
          (click)="format()"
        ></button>
      </header>
      <tx-code-editor
        language="json"
        [(value)]="text"
        height="300px"
        lineNumbers
        [invalid]="!parsed().ok"
        ariaLabel="storefront.json"
      />
      @if (parsed(); as result) {
        @if (result.ok) {
          <div class="flags" aria-label="Feature flags">
            <span class="sub">{{ result.value.replicas ?? 0 }} replicas · flags</span>
            @for (flag of flags(); track flag.name) {
              <tx-tag
                size="small"
                [severity]="flag.on ? 'success' : 'secondary'"
                [value]="flag.name + (flag.on ? ' on' : ' off')"
              />
            }
          </div>
        } @else {
          <tx-message severity="danger" size="small">{{ result.message }}</tx-message>
        }
      }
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
    .flags {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--tx-space-2);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class CodeEditorShowcaseConfigExample {
  readonly text = signal(CONFIG);
  readonly parsed = computed<Parsed>(() => {
    try {
      return { ok: true, value: JSON.parse(this.text()) };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'The JSON is not valid.',
      };
    }
  });
  readonly flags = computed(() => {
    const result = this.parsed();
    return result.ok
      ? Object.entries(result.value.features ?? {}).map(([name, on]) => ({ name, on: on === true }))
      : [];
  });

  format(): void {
    const result = this.parsed();
    if (result.ok) {
      this.text.set(JSON.stringify(result.value, null, 2));
    }
  }
}
