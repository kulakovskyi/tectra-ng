import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxCodeEditor } from '@tectra-ng/code-editor';
import { TxButton } from '@tectra-ng/ui/button';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

const SOURCE = `import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

export interface customer {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class CustomerService {
  private readonly http = inject(HttpClient);

  list() {
    return this.http.get<customer[]>('/api/customers');
  }

  find(id: string) {
    return this.http.get<customer>(\`/api/customers/\${id}\`);
  }

  create(customer: Omit<customer, 'id' | 'createdAt'>) {
    return this.http.post<customer>('/api/customers', customer);
  }

  remove(id: string) {
    return this.http.delete<void>(\`/api/customers/\${id}\`);
  }
}`;

@Component({
  selector: 'code-editor-showcase-refactor-example',
  imports: [TxCodeEditor, TxButton, TxToggleSwitch, FormsModule],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">customer.service.ts</h3>
          <p class="sub">
            Rename the type <code>customer</code> to <code>Customer</code> with search and replace
          </p>
        </div>
        <div class="controls">
          <button
            txButton
            size="small"
            severity="secondary"
            icon="search"
            label="Find"
            (click)="editor.openSearch()"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            label="Replace"
            (click)="editor.openSearch(true)"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            icon="undo"
            aria-label="Undo"
            (click)="editor.undo()"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            icon="redo"
            aria-label="Redo"
            (click)="editor.redo()"
          ></button>
        </div>
      </header>
      <div class="controls">
        <tx-toggle-switch label="Line numbers" [(ngModel)]="numbers" />
        <tx-toggle-switch label="Wrap" [(ngModel)]="wrap" />
        <tx-toggle-switch label="Indent guides" [(ngModel)]="guides" />
      </div>
      <tx-code-editor
        #editor
        language="typescript"
        [value]="source"
        search
        [lineNumbers]="numbers()"
        [wordWrap]="wrap()"
        [indentGuides]="guides()"
        height="460px"
        ariaLabel="customer.service.ts"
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
      gap: var(--tx-space-2) var(--tx-space-3);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class CodeEditorShowcaseRefactorExample {
  readonly source = SOURCE;
  readonly numbers = signal(true);
  readonly wrap = signal(false);
  readonly guides = signal(true);
}
