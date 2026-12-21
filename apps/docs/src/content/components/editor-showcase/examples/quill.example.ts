import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TxEditor } from '@tectra-ng/editor';

const SAVED =
  '<h2>Return policy</h2><p>You can return any item within <strong>30 days</strong>. <span class="ql-size-large">No questions asked.</span></p><ol><li data-list="bullet"><span class="ql-ui" contenteditable="false"></span>Keep the receipt</li><li data-list="bullet"><span class="ql-ui" contenteditable="false"></span>Use the original box</li></ol>';

@Component({
  selector: 'editor-showcase-quill-example',
  imports: [TxEditor],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">Quill markup</h3>
          <p class="sub">Read from an older editor, written back in the same format</p>
        </div>
      </header>
      <div class="split">
        <tx-editor
          format="quill"
          toolbar="compact"
          [(html)]="html"
          minHeight="240px"
          ariaLabel="Return policy"
        />
        <pre class="markup" aria-label="Saved markup"><code>{{ html() }}</code></pre>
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
    .split {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: var(--tx-space-4);
      align-items: start;
    }
    .markup {
      max-height: 320px;
      margin: 0;
      padding: var(--tx-space-3) var(--tx-space-4);
      overflow: auto;
      border-radius: 12px;
      background: var(--tx-surface-ground, var(--tx-surface-50));
      font-family: var(--tx-font-mono);
      font-size: 12px;
      line-height: 1.6;
      white-space: pre-wrap;
      word-break: break-all;
    }
    @media (width < 64rem) {
      .split {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class EditorShowcaseQuillExample {
  readonly html = signal(SAVED);
}
