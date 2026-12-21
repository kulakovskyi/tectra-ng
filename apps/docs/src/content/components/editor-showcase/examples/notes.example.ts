import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxEditor, TxEditorToolbar } from '@tectra-ng/editor';
import { TxButton } from '@tectra-ng/ui/button';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

const NOTES = [
  '<h3>Weekly sync · 21 December</h3>',
  '<p><strong>Present:</strong> design, engineering, support</p>',
  '<ul data-type="taskList">',
  '<li data-type="taskItem" data-checked="true"><div><p>Ship the export fix</p></div></li>',
  '<li data-type="taskItem" data-checked="false"><div><p>Draft the January roadmap</p></div></li>',
  '<li data-type="taskItem" data-checked="false"><div><p>Book the team offsite</p></div></li>',
  '</ul>',
  '<p>Next sync after the holidays.</p>',
].join('');

@Component({
  selector: 'editor-showcase-notes-example',
  imports: [TxEditor, TxButton, TxToggleSwitch, FormsModule],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">Meeting notes</h3>
          <p class="sub" aria-live="polite">
            {{ restored() ? 'Draft restored from this browser' : 'Drafts are kept while you type' }}
          </p>
        </div>
        <div class="controls">
          <tx-toggle-switch label="Locked" [(ngModel)]="locked" />
          <button
            txButton
            size="small"
            severity="secondary"
            label="Discard draft"
            (click)="discard()"
          ></button>
        </div>
      </header>
      <tx-editor
        #notes
        [toolbar]="tools"
        [html]="text"
        [readonly]="locked()"
        draftKey="tectra-showcase-notes"
        (draftRestored)="restored.set(true)"
        minHeight="260px"
        ariaLabel="Meeting notes"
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
      align-items: center;
      gap: var(--tx-space-3);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class EditorShowcaseNotesExample {
  private readonly notes = viewChild.required<TxEditor>('notes');
  readonly text = NOTES;
  readonly tools: TxEditorToolbar = [
    ['blockStyle'],
    ['bold', 'italic', 'highlight'],
    ['bulletList', 'taskList'],
    ['link'],
  ];
  readonly locked = signal(false);
  readonly restored = signal(false);

  discard(): void {
    this.notes().clearDraft();
    this.notes().clear();
    this.notes().insertHtml(NOTES);
    this.restored.set(false);
  }
}
