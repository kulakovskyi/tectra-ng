import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { KEYBOARD_COLUMNS } from '../../../../data/doc-columns.data';
import { DocTable } from '../../../../doc-ui/doc-table/doc-table';
import { DocComponent } from '../../../../types/doc-component.interface';

@Component({
  selector: 'docs-a11y-tab',
  imports: [DocTable],
  template: `
    @if (doc().accessibilityHtml) {
      <div class="notes" [innerHTML]="doc().accessibilityHtml"></div>
    }
    @if (doc().keyboard.length) {
      <docs-table [title]="'Keyboard'" [columns]="keyboardColumns" [rows]="doc().keyboard" />
    }
  `,
  styles: `
    .notes {
      max-width: 72ch;
      margin-bottom: var(--tx-space-6);
      color: var(--tx-text-muted);
      font-size: 15px;
      line-height: 1.65;
    }
    .notes :is(p, ul) {
      margin: 0 0 var(--tx-space-3);
    }
    .notes code {
      padding: 1px 5px;
      border-radius: 5px;
      background: var(--docs-fill-strong);
      color: var(--tx-text-primary);
      font-family: var(--tx-font-mono);
      font-size: 0.9em;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class A11yTab {
  doc = input.required<DocComponent>();

  readonly keyboardColumns = KEYBOARD_COLUMNS;
}
