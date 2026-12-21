import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  SecurityContext,
  afterRenderEffect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';
import { TxCodeEditor } from '@tectra-ng/code-editor';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const HTML = `<main class="card">
  <span class="badge">New</span>
  <h1>Quarterly report</h1>
  <p>Revenue grew <strong>18%</strong> while costs stayed flat.</p>
  <button>Read the report</button>
</main>`;

const CSS = `:host {
  display: grid;
  place-items: center;
  font-family: system-ui, sans-serif;
  color: #0f172a;
  background: #f1f5f9;
  color-scheme: light;
}

.card {
  max-width: 320px;
  padding: 24px;
  border-radius: 16px;
  background: white;
  box-shadow: 0 12px 32px rgb(15 23 42 / 0.12);
}

.badge {
  padding: 2px 10px;
  border-radius: 999px;
  background: #dbeafe;
  color: #1d4ed8;
  font-size: 12px;
}

button {
  padding: 10px 16px;
  border: 0;
  border-radius: 10px;
  background: #2563eb;
  color: white;
}`;

@Component({
  selector: 'code-editor-showcase-playground-example',
  imports: [TxCodeEditor, TxSelectButton, FormsModule],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">Playground</h3>
          <p class="sub">index.html and styles.css</p>
        </div>
        <tx-select-button
          ariaLabel="File"
          size="small"
          [options]="files"
          [allowEmpty]="false"
          [(ngModel)]="file"
        />
      </header>
      <div class="split">
        @if (file() === 'html') {
          <tx-code-editor
            language="html"
            [(value)]="html"
            height="420px"
            lineNumbers
            indentGuides
            ariaLabel="index.html"
          />
        } @else {
          <tx-code-editor
            language="css"
            [(value)]="css"
            height="420px"
            lineNumbers
            indentGuides
            ariaLabel="styles.css"
          />
        }
        <div #preview class="preview" role="region" aria-label="Preview"></div>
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
    }
    .preview {
      box-sizing: border-box;
      height: 420px;
      overflow: auto;
      border: 1px solid var(--tx-surface-border, var(--tx-surface-200));
      border-radius: 12px;
    }
    @media (width < 64rem) {
      .split {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class CodeEditorShowcasePlaygroundExample {
  private readonly sanitizer = inject(DomSanitizer);
  readonly files = [
    { label: 'index.html', value: 'html' },
    { label: 'styles.css', value: 'css' },
  ];
  readonly file = signal('html');
  readonly html = signal(HTML);
  readonly css = signal(CSS);
  private readonly preview = viewChild.required<ElementRef<HTMLElement>>('preview');

  constructor() {
    afterRenderEffect(() => {
      const host = this.preview().nativeElement;
      const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
      const html = this.sanitizer.sanitize(SecurityContext.HTML, this.html()) ?? '';
      root.innerHTML = `<style>${this.css().replace(/<\/style/gi, '')}</style>${html}`;
    });
  }
}
