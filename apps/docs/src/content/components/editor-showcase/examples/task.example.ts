import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TxEditor } from '@tectra-ng/editor';
import { TxEditorContent } from '@tectra-ng/editor/content';
import { TxButton } from '@tectra-ng/ui/button';
import { TxField } from '@tectra-ng/ui/field';
import { TxInput } from '@tectra-ng/ui/input';
import { TxTag } from '@tectra-ng/ui/tag';

@Component({
  selector: 'editor-showcase-task-example',
  imports: [TxEditor, TxEditorContent, TxButton, TxField, TxInput, TxTag, ReactiveFormsModule],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">New task</h3>
          <p class="sub">Both fields are required; the description stops at 500 characters</p>
        </div>
      </header>
      <form class="form" [formGroup]="form" (ngSubmit)="save()">
        <tx-field label="Title" [required]="true" [messages]="{ required: 'Name the task' }">
          <input txInput formControlName="title" placeholder="Export invoices as PDF" />
        </tx-field>
        <tx-field
          label="Description"
          [required]="true"
          [messages]="{ required: 'Describe the task' }"
        >
          <tx-editor
            formControlName="description"
            toolbar="compact"
            placeholder="What should happen, and how do we know it is done?"
            height="200px"
            [maxLength]="500"
          />
        </tx-field>
        <div class="actions">
          <button txButton type="submit" label="Create task"></button>
          <button
            txButton
            type="button"
            severity="secondary"
            variant="text"
            label="Reset"
            (click)="reset()"
          ></button>
        </div>
      </form>
      @if (saved(); as task) {
        <article class="saved" aria-label="Saved task">
          <div class="saved__head">
            <strong>{{ task.title }}</strong>
            <tx-tag size="small" severity="success" value="Created" />
          </div>
          <tx-editor-content [html]="task.description" />
        </article>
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
    .form {
      display: grid;
      gap: var(--tx-space-4);
    }
    .actions {
      display: flex;
      gap: var(--tx-space-2);
    }
    .saved {
      display: grid;
      gap: var(--tx-space-2);
      padding: var(--tx-space-4);
      border-radius: 12px;
      background: var(--tx-surface-ground, var(--tx-surface-50));
    }
    .saved__head {
      display: flex;
      align-items: center;
      gap: var(--tx-space-2);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class EditorShowcaseTaskExample {
  readonly form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: Validators.required }),
    description: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });
  readonly saved = signal<{ title: string; description: string } | null>(null);

  save(): void {
    this.form.markAllAsTouched();
    if (this.form.valid) {
      this.saved.set(this.form.getRawValue());
    }
  }

  reset(): void {
    this.form.reset();
    this.saved.set(null);
  }
}
