import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TxEditor, TxEditorMentionItem } from '@tectra-ng/editor';
import { TxEditorContent } from '@tectra-ng/editor/content';
import { TxAvatar } from '@tectra-ng/ui/avatar';
import { TxButton } from '@tectra-ng/ui/button';

interface Comment {
  readonly id: number;
  readonly author: string;
  readonly time: string;
  readonly html: string;
}

const PEOPLE: TxEditorMentionItem[] = [
  { id: 'lina', label: 'Lina Park', description: 'Design' },
  { id: 'omar', label: 'Omar Haddad', description: 'Engineering' },
  { id: 'sofia', label: 'Sofia Brandt', description: 'Product' },
  { id: 'teo', label: 'Teo Marsh', description: 'Support' },
];

@Component({
  selector: 'editor-showcase-comments-example',
  imports: [TxEditor, TxEditorContent, TxAvatar, TxButton],
  template: `
    <section class="panel">
      <header class="head">
        <div>
          <h3 class="title">Checkout redesign</h3>
          <p class="sub">{{ comments().length }} comments</p>
        </div>
      </header>
      <ol class="thread" aria-label="Comments">
        @for (comment of comments(); track comment.id) {
          <li class="comment">
            <tx-avatar shape="circle" [label]="initials(comment.author)" />
            <div class="bubble">
              <div class="meta">
                <strong>{{ comment.author }}</strong>
                <span>{{ comment.time }}</span>
              </div>
              <tx-editor-content [html]="comment.html" />
            </div>
          </li>
        }
      </ol>
      <div class="composer">
        <tx-editor
          #composer
          toolbar="compact"
          placeholder="Reply — type @ to mention, : for emoji"
          minHeight="96px"
          [mentions]="find"
          emoji
          [(html)]="draft"
          ariaLabel="Reply"
        />
        <div class="actions">
          <button
            txButton
            size="small"
            label="Post"
            icon="send"
            [disabled]="!hasText()"
            (click)="post()"
          ></button>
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
    .thread {
      display: grid;
      gap: var(--tx-space-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .comment {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: var(--tx-space-3);
      align-items: start;
    }
    .bubble {
      padding: var(--tx-space-3) var(--tx-space-4);
      border-radius: 12px;
      background: var(--tx-surface-ground, var(--tx-surface-50));
    }
    .meta {
      display: flex;
      gap: var(--tx-space-2);
      margin-bottom: 4px;
      font-size: var(--tx-font-size-sm);
    }
    .meta span {
      color: var(--tx-text-muted);
    }
    .composer {
      display: grid;
      gap: var(--tx-space-2);
    }
    .actions {
      display: flex;
      justify-content: flex-end;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class EditorShowcaseCommentsExample {
  private readonly composer = viewChild.required<TxEditor>('composer');
  private posted = 0;
  readonly draft = signal('');
  readonly comments = signal<Comment[]>([
    {
      id: 1,
      author: 'Sofia Brandt',
      time: '10:12',
      html: '<p>The new summary step cut drop-offs by <strong>18%</strong> in the test group. Shall we roll it out to everyone?</p>',
    },
    {
      id: 2,
      author: 'Omar Haddad',
      time: '10:30',
      html: '<p>Yes — the payment form still needs the address autofill. I can have it ready by Thursday 🚀</p>',
    },
  ]);
  readonly find = (query: string) =>
    PEOPLE.filter((person) => person.label.toLowerCase().includes(query.toLowerCase()));

  hasText(): boolean {
    return (
      this.draft()
        .replace(/<[^>]+>/g, '')
        .trim().length > 0
    );
  }

  initials(name: string): string {
    return name
      .split(' ')
      .map((part) => part[0])
      .join('');
  }

  post(): void {
    this.posted += 1;
    this.comments.update((list) => [
      ...list,
      { id: 100 + this.posted, author: 'You', time: 'now', html: this.draft() },
    ]);
    this.composer().clear();
  }
}
