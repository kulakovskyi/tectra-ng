import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxCodeHighlight } from '@tectra-ng/code-editor/highlight';
import { TxButton } from '@tectra-ng/ui/button';
import { TxListbox } from '@tectra-ng/ui/listbox';

interface Snippet {
  readonly id: string;
  readonly name: string;
  readonly language: 'typescript' | 'css' | 'html' | 'json';
  readonly code: string;
}

const SNIPPETS: Snippet[] = [
  {
    id: 'debounce',
    name: 'Debounce a function',
    language: 'typescript',
    code: `export function debounce<T extends unknown[]>(run: (...args: T) => void, wait = 200) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (...args: T) => {
    clearTimeout(timer);
    timer = setTimeout(() => run(...args), wait);
  };
}`,
  },
  {
    id: 'truncate',
    name: 'Truncate to two lines',
    language: 'css',
    code: `.clamp {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}`,
  },
  {
    id: 'meta',
    name: 'Social preview tags',
    language: 'html',
    code: `<meta property="og:title" content="Quarterly report" />
<meta property="og:description" content="Revenue grew 18%." />
<meta property="og:image" content="https://example.com/cover.png" />
<meta name="twitter:card" content="summary_large_image" />`,
  },
  {
    id: 'tsconfig',
    name: 'Strict compiler options',
    language: 'json',
    code: `{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "exactOptionalPropertyTypes": true
  }
}`,
  },
];

@Component({
  selector: 'code-editor-showcase-snippets-example',
  imports: [TxCodeHighlight, TxButton, TxListbox, FormsModule],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">Snippets</h3>
          <p class="sub">{{ snippets.length }} saved snippets</p>
        </div>
      </header>
      <div class="split">
        <tx-listbox
          ariaLabel="Snippets"
          [options]="snippets"
          optionLabel="name"
          optionValue="id"
          [(ngModel)]="selected"
        />
        <div class="view">
          <div class="bar">
            <strong>{{ current().name }}</strong>
            <button
              txButton
              size="small"
              severity="secondary"
              [label]="copied() ? 'Copied' : 'Copy'"
              [icon]="copied() ? 'check' : 'copy'"
              (click)="copy()"
            ></button>
          </div>
          <tx-code-highlight
            [language]="current().language"
            [code]="current().code"
            lineNumbers
            [ariaLabel]="current().name"
          />
        </div>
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
      grid-template-columns: 16rem minmax(0, 1fr);
      gap: var(--tx-space-4);
      align-items: start;
    }
    .view {
      display: grid;
      gap: var(--tx-space-2);
      min-width: 0;
    }
    .bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--tx-space-2);
    }
    @media (width < 48rem) {
      .split {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class CodeEditorShowcaseSnippetsExample {
  readonly snippets = SNIPPETS;
  readonly selected = signal('debounce');
  readonly copied = signal(false);
  readonly current = computed(
    () => SNIPPETS.find((snippet) => snippet.id === this.selected()) ?? SNIPPETS[0],
  );

  copy(): void {
    void navigator.clipboard?.writeText(this.current().code).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1500);
    });
  }
}
