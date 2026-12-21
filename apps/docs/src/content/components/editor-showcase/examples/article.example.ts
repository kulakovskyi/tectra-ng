import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxEditor } from '@tectra-ng/editor';
import { TxEditorContent } from '@tectra-ng/editor/content';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const DRAFT = [
  '<h2>Shipping on Fridays</h2>',
  '<p>We used to freeze releases at the end of the week. Since the new pipeline, a release takes <strong>eleven minutes</strong> and rolls back in two — so we ship whenever a change is ready.</p>',
  '<div data-type="callout" data-tone="info"><p>Type <code>/</code> on an empty line for blocks, select text for the format menu.</p></div>',
  '<h3>What changed</h3>',
  '<ul><li><p>Every change runs the full test suite in parallel.</p></li><li><p>Feature flags keep unfinished work hidden.</p></li><li><p>Dashboards show errors within a minute.</p></li></ul>',
  '<table><tbody><tr><th><p>Step</p></th><th><p>Before</p></th><th><p>Now</p></th></tr><tr><td><p>Build</p></td><td><p>24 min</p></td><td><p>6 min</p></td></tr><tr><td><p>Rollback</p></td><td><p>40 min</p></td><td><p>2 min</p></td></tr></tbody></table>',
  '<blockquote><p>Small changes, often, with a way back.</p></blockquote>',
].join('');

@Component({
  selector: 'editor-showcase-article-example',
  imports: [TxEditor, TxEditorContent, TxSelectButton, FormsModule],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">Article</h3>
          <p class="sub">Engineering blog · draft</p>
        </div>
        <tx-select-button
          ariaLabel="View"
          size="small"
          [options]="views"
          [allowEmpty]="false"
          [(ngModel)]="view"
        />
      </header>
      <div class="split" [attr.data-view]="view()">
        @if (view() !== 'preview') {
          <tx-editor
            toolbar="full"
            [(html)]="html"
            slashMenu
            selectionMenu
            emoji
            typography
            showCount
            minHeight="420px"
            maxHeight="560px"
            ariaLabel="Article text"
          />
        }
        @if (view() !== 'write') {
          <article class="preview" aria-label="Published article">
            <tx-editor-content [html]="html()" />
          </article>
        }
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
    .split[data-view='write'],
    .split[data-view='preview'] {
      grid-template-columns: minmax(0, 1fr);
    }
    .preview {
      max-height: 620px;
      overflow: auto;
      padding: var(--tx-space-4) var(--tx-space-5);
      border-radius: 12px;
      background: var(--tx-surface-ground, var(--tx-surface-50));
    }
    @media (width < 64rem) {
      .split {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class EditorShowcaseArticleExample {
  readonly html = signal(DRAFT);
  readonly views = [
    { label: 'Split', value: 'split' },
    { label: 'Write', value: 'write' },
    { label: 'Preview', value: 'preview' },
  ];
  readonly view = signal('split');
}
