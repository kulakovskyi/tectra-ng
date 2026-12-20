import { Directive, ElementRef, inject, input, signal } from '@angular/core';
import { TX_DIAGRAM_NODE } from './diagram-node-context';
import { TxDiagram } from './diagram.component';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { DIAGRAM_ICON_DEFAULTS } from './diagram.icons';
import { injectTokens } from '@tectra-ng/core/config';
import { DIAGRAM_THEME } from './diagram.theme';

let edits = 0;

/**
 * Binds a native `input` or `textarea` inside a node to a saved field of the node's `data`: typing keeps a draft,
 * blur or Enter (in an input) saves it as one undo step, Escape brings the saved value back. IME composition is left
 * alone and canvas shortcuts do not fire while typing.
 */
@Directive({
  selector: 'input[txDiagramField], textarea[txDiagramField]',
  host: {
    '[value]': 'shown()',
    '[readOnly]': 'readonly()',
    '(focus)': 'begin()',
    '(input)': 'draft.set($any($event.target).value)',
    '(blur)': 'commit()',
    '(keydown)': 'onKeydown($any($event))',
    '(pointerdown)': '$event.stopPropagation()',
  },
  providers: [provideTxIconDefaults(DIAGRAM_ICON_DEFAULTS)],
})
export class TxDiagramField {
  private readonly diagramTheme = injectTokens(DIAGRAM_THEME);

  private readonly node = inject(TX_DIAGRAM_NODE);
  private readonly diagram = inject(TxDiagram);
  private readonly element = inject<ElementRef<HTMLInputElement | HTMLTextAreaElement>>(ElementRef);

  readonly field = input.required<string>({ alias: 'txDiagramField' });
  readonly readonly = input(false);

  readonly draft = signal<string | null>(null);

  shown(): string {
    const draft = this.draft();
    if (draft !== null) {
      return draft;
    }
    const value = this.node.node().data?.[this.field()];
    return value === undefined || value === null ? '' : String(value);
  }

  begin(): void {
    this.draft.set(this.shown());
  }

  commit(): void {
    const draft = this.draft();
    this.draft.set(null);
    if (draft === null || this.readonly()) {
      return;
    }
    const node = this.node.node();
    if ((node.data?.[this.field()] ?? '') === draft) {
      return;
    }
    edits += 1;
    this.diagram.activeStore()?.transact({
      id: `tx-diagram-field-${edits}`,
      origin: { kind: 'user' },
      commands: [{ kind: 'update', collection: 'nodes', id: node.id, changes: { data: { ...node.data, [this.field()]: draft } } }],
    });
  }

  onKeydown(event: KeyboardEvent): void {
    event.stopPropagation();
    if (event.isComposing) {
      return;
    }
    if (event.key === 'Escape') {
      this.draft.set(null);
      this.element.nativeElement.value = this.shown();
      this.element.nativeElement.blur();
    } else if (event.key === 'Enter' && this.element.nativeElement.tagName === 'INPUT') {
      this.element.nativeElement.blur();
    }
  }
}
