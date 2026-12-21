import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxCodeEditor, TxCodeEditorTokens } from '@tectra-ng/code-editor';
import { TectraDeepPartial } from '@tectra-ng/themes';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const CODE = `type Theme = 'light' | 'dark';

/** Picks the theme from the system setting unless the user chose one. */
export function resolveTheme(saved: Theme | null, prefersDark: boolean): Theme {
  if (saved) {
    return saved;
  }
  const hour = new Date().getHours();
  return prefersDark || hour >= 20 || hour < 7 ? 'dark' : 'light';
}`;

const PALETTES: Record<string, TectraDeepPartial<TxCodeEditorTokens>['syntax']> = {
  default: {},
  ocean: {
    keyword: 'light-dark(var(--tx-blue-700), var(--tx-blue-300))',
    string: 'light-dark(var(--tx-sky-700), var(--tx-sky-300))',
    type: 'light-dark(var(--tx-purple-700), var(--tx-purple-300))',
    comment: 'light-dark(var(--tx-surface-500), var(--tx-surface-400))',
  },
  forest: {
    keyword: 'light-dark(var(--tx-green-700), var(--tx-green-300))',
    string: 'light-dark(var(--tx-amber-700), var(--tx-amber-300))',
    type: 'light-dark(var(--tx-yellow-700), var(--tx-yellow-300))',
    comment: 'light-dark(var(--tx-surface-500), var(--tx-surface-400))',
  },
  sunset: {
    keyword: 'light-dark(var(--tx-red-700), var(--tx-red-300))',
    string: 'light-dark(var(--tx-orange-700), var(--tx-orange-300))',
    type: 'light-dark(var(--tx-purple-700), var(--tx-purple-300))',
    comment: 'light-dark(var(--tx-surface-500), var(--tx-surface-400))',
  },
};

@Component({
  selector: 'code-editor-showcase-themes-example',
  imports: [TxCodeEditor, TxSelectButton, FormsModule],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">Syntax themes</h3>
          <p class="sub">Colours and sizes from design tokens</p>
        </div>
        <div class="controls">
          <tx-select-button
            ariaLabel="Palette"
            size="small"
            [options]="palettes"
            [allowEmpty]="false"
            [(ngModel)]="palette"
          />
          <tx-select-button
            ariaLabel="Size"
            size="small"
            [options]="sizes"
            [allowEmpty]="false"
            [(ngModel)]="size"
          />
        </div>
      </header>
      <tx-code-editor
        language="typescript"
        [value]="code"
        [dt]="tokens()"
        lineNumbers
        height="300px"
        ariaLabel="Theme resolver"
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
      gap: var(--tx-space-3);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class CodeEditorShowcaseThemesExample {
  readonly code = CODE;
  readonly palettes = [
    { label: 'Default', value: 'default' },
    { label: 'Ocean', value: 'ocean' },
    { label: 'Forest', value: 'forest' },
    { label: 'Sunset', value: 'sunset' },
  ];
  readonly sizes = [
    { label: '12', value: 12 },
    { label: '13', value: 13 },
    { label: '15', value: 15 },
  ];
  readonly palette = signal('ocean');
  readonly size = signal(13);
  readonly tokens = computed<TectraDeepPartial<TxCodeEditorTokens>>(() => ({
    root: { fontSize: `${this.size()}px`, lineHeight: `${Math.round(this.size() * 1.6)}px` },
    syntax: PALETTES[this.palette()],
  }));
}
