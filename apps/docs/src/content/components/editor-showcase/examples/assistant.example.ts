import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TxEditor, TxEditorAiAction, TxEditorAiRequest } from '@tectra-ng/editor';

const TEXT =
  '<p>Our new reporting page is something that we built so that the people who use the product can maybe see their numbers in one place without having to go to many different screens.</p><p>select the sentence above and ask the assistant to make it shorter, friendlier or more formal.</p>';

@Component({
  selector: 'editor-showcase-assistant-example',
  imports: [TxEditor],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">Writing assistant</h3>
          <p class="sub">{{ status() }}</p>
        </div>
      </header>
      <tx-editor
        toolbar="minimal"
        selectionMenu
        [aiActions]="actions"
        (aiAction)="run($event)"
        [html]="text"
        minHeight="220px"
        ariaLabel="Announcement text"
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
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class EditorShowcaseAssistantExample {
  readonly text = TEXT;
  readonly status = signal('Select text to see the actions');
  readonly actions: TxEditorAiAction[] = [
    { id: 'shorter', label: 'Make it shorter', icon: 'minus' },
    { id: 'friendly', label: 'Make it friendlier', icon: 'face-smile' },
    { id: 'formal', label: 'Make it formal', icon: 'briefcase' },
    { id: 'fix', label: 'Fix grammar', icon: 'check' },
  ];

  run(request: TxEditorAiRequest): void {
    const answers: Record<string, string> = {
      shorter: 'The new reporting page shows all your numbers in one place.',
      friendly:
        'Good news — all your numbers now live together on the new reporting page, no more hopping between screens!',
      formal: 'The new reporting page consolidates all key figures into a single view.',
      fix:
        request.text.charAt(0).toUpperCase() +
        request.text
          .slice(1)
          .replace(/\s+/g, ' ')
          .replace(/([^.])$/, '$1.'),
    };
    this.status.set(`${request.action.label}…`);
    void Promise.resolve(
      request.replace(this.stream(answers[request.action.id] ?? request.text)),
    ).then(() => this.status.set('Keep the change or undo it'));
  }

  private async *stream(text: string): AsyncIterable<string> {
    for (const word of text.split(/(?<= )/)) {
      await new Promise((resolve) => setTimeout(resolve, 45));
      yield word;
    }
  }
}
