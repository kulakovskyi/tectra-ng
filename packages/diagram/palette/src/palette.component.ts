import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { formatMessage } from '@tectra-ng/core/i18n';
import { TxDiagram, TxDiagramSymbolView, injectDiagramTranslations } from '@tectra-ng/diagram';
import type { DiagramPoint, DiagramSymbolDefinition } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxInput } from '@tectra-ng/ui/input';
import { TxSelect } from '@tectra-ng/ui/select';
import {
  type DiagramPalette,
  type DiagramPaletteItem,
  diagramPaletteSymbol,
  planDiagramPaletteInsert,
  queryDiagramPalette,
} from './palette';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { PALETTE_ICON_DEFAULTS } from './palette.icons';
import { injectTokens } from '@tectra-ng/core/config';
import { PALETTE_THEME } from './palette.theme';

interface Drag {
  readonly item: DiagramPaletteItem;
  readonly pointerId: number;
  readonly start: DiagramPoint;
  moved: boolean;
}

/**
 * A searchable palette of symbols and saved fragments for a diagram: click or Enter places an item in the middle of
 * the visible area, dragging drops it where the pointer is released. Items that cannot be placed now are disabled and
 * say why.
 */
@Component({
  selector: 'tx-diagram-palette',
  imports: [FormsModule, TxInput, TxSelect, TxButton, TxDiagramSymbolView],
  template: `
    <div class="tx-diagram-palette-filters">
      <input
        txInput
        type="search"
        size="small"
        [attr.aria-label]="texts().diagramPaletteSearch"
        [placeholder]="texts().diagramPaletteSearch"
        [ngModel]="query()"
        (ngModelChange)="search($event)"
      />
      <tx-select
        size="small"
        [ariaLabel]="texts().diagramPaletteCategory"
        [options]="categories()"
        optionLabel="label"
        optionValue="value"
        [ngModel]="category()"
        (ngModelChange)="filter($event)"
      />
    </div>
    <p class="tx-diagram-palette-count" aria-live="polite">{{ count() }}</p>
    @for (group of groups(); track group.category) {
      <section class="tx-diagram-palette-group" [attr.aria-label]="group.category">
        <h3 class="tx-diagram-palette-heading">{{ group.category }}</h3>
        <div class="tx-diagram-palette-grid">
          @for (entry of group.entries; track entry.item.id) {
            <button
              type="button"
              class="tx-diagram-palette-item"
              [attr.data-item-id]="entry.item.id"
              [attr.aria-label]="entry.label"
              [attr.title]="entry.reason ?? entry.item.description ?? entry.item.name"
              [attr.aria-disabled]="entry.reason ? true : null"
              (click)="insert(entry.item)"
              (pointerdown)="dragStart($event, entry.item)"
              (pointermove)="dragMove($event)"
              (pointerup)="dragEnd($event)"
              (pointercancel)="dragCancel()"
            >
              <span class="tx-diagram-palette-thumbnail" aria-hidden="true">
                @if (entry.symbol; as symbol) {
                  <tx-diagram-symbol
                    [symbol]="symbol"
                    [style.aspect-ratio]="symbol.width + ' / ' + symbol.height"
                  />
                } @else {
                  <svg viewBox="0 0 40 28" class="tx-diagram-palette-fragment">
                    <rect x="1" y="1" width="16" height="11" rx="2" />
                    <rect x="23" y="16" width="16" height="11" rx="2" />
                    <path d="M17 6 L30 6 L30 16" />
                  </svg>
                }
              </span>
              <span class="tx-diagram-palette-name">{{ entry.item.name }}</span>
            </button>
          }
        </div>
      </section>
    } @empty {
      <p class="tx-diagram-palette-empty">{{ texts().diagramPaletteEmpty }}</p>
    }
    @if (paged()) {
      <div class="tx-diagram-palette-pager">
        <button
          txButton
          size="small"
          severity="secondary"
          variant="text"
          icon="chevron-left"
          [attr.aria-label]="texts().diagramPalettePrevious"
          [disabled]="offset() === 0"
          (click)="page(-1)"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          variant="text"
          icon="chevron-right"
          [attr.aria-label]="texts().diagramPaletteNext"
          [disabled]="!hasNext()"
          (click)="page(1)"
        ></button>
      </div>
    }
    @if (ghost(); as ghost) {
      <div
        class="tx-diagram-palette-ghost"
        aria-hidden="true"
        [style.left.px]="ghost.x"
        [style.top.px]="ghost.y"
      >
        {{ ghost.name }}
      </div>
    }
  `,
  styleUrl: './palette.component.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'tx-diagram-palette',
    role: 'region',
    '[attr.aria-label]': 'label() || texts().diagramPaletteLabel',
  },
  viewProviders: [provideTxIconDefaults(PALETTE_ICON_DEFAULTS)],
})
export class TxDiagramPalette {
  private readonly paletteTheme = injectTokens(PALETTE_THEME);

  private readonly document = inject(DOCUMENT);
  private readonly translations = injectDiagramTranslations();
  private drag: Drag | null = null;

  readonly for = input.required<TxDiagram>();
  readonly palette = input.required<DiagramPalette>();
  readonly label = input<string | undefined>(undefined);

  readonly query = signal('');
  readonly category = signal('');
  readonly offset = signal(0);
  readonly ghost = signal<{ x: number; y: number; name: string } | null>(null);

  readonly texts = computed(() => this.translations());
  readonly result = computed(() =>
    queryDiagramPalette(this.palette(), this.query(), this.category() || undefined, this.offset()),
  );
  readonly categories = computed(() => [
    { label: this.texts().diagramPaletteAll, value: '' },
    ...this.result().categories.map((category) => ({ label: category, value: category })),
  ]);
  readonly count = computed(() =>
    formatMessage(this.texts().diagramPaletteCount, {
      matching: this.result().matching,
      total: this.result().total,
    }),
  );
  readonly paged = computed(() => this.result().matching > this.result().items.length);
  readonly hasNext = computed(
    () => this.result().offset + this.result().items.length < this.result().matching,
  );

  readonly groups = computed(() => {
    const diagram = this.for();
    diagram.model();
    diagram.editingOptions();
    const registry = diagram.symbols();
    const groups: {
      category: string;
      entries: {
        item: DiagramPaletteItem;
        symbol: DiagramSymbolDefinition | null;
        reason: string | null;
        label: string;
      }[];
    }[] = [];
    for (const item of this.result().items) {
      const symbol = diagramPaletteSymbol(this.palette(), item, registry);
      const entry = {
        item,
        symbol,
        reason: this.reason(item, symbol),
        label: formatMessage(this.texts().diagramPaletteInsert, { name: item.name }),
      };
      const group = groups.find((candidate) => candidate.category === item.category);
      if (group) {
        group.entries.push(entry);
      } else {
        groups.push({ category: item.category, entries: [entry] });
      }
    }
    return groups;
  });

  search(value: string): void {
    this.query.set(value);
    this.offset.set(0);
  }

  filter(value: string): void {
    this.category.set(value ?? '');
    this.offset.set(0);
  }

  page(direction: 1 | -1): void {
    this.offset.set(Math.max(0, this.result().offset + direction * 64));
  }

  /** Places an item in the middle of the visible area, or at a world point; returns whether it was placed. */
  insert(item: DiagramPaletteItem, at?: DiagramPoint): boolean {
    const diagram = this.for();
    const session = diagram.session();
    const editor = diagram.editor();
    const model = diagram.model();
    const scene = diagram.scene();
    if (
      !session ||
      !editor ||
      !model ||
      !scene ||
      this.reason(item, diagramPaletteSymbol(this.palette(), item, diagram.symbols()))
    ) {
      return false;
    }
    const size = session.state.size;
    const point = at ?? session.screenToWorld({ x: size.width / 2, y: size.height / 2 });
    const plan = planDiagramPaletteInsert(model, scene, this.palette(), item, diagram.symbols(), {
      pageId: scene.pageId,
      at: point,
    });
    if (!plan.ok) {
      return false;
    }
    const result = editor.commit(plan.value);
    if (result.createdIds.length > 0) {
      session.select(result.createdIds);
      session.focus(result.createdIds[0]);
    }
    return result.status === 'committed' || result.status === 'pending';
  }

  dragStart(event: PointerEvent, item: DiagramPaletteItem): void {
    if (event.button !== 0) {
      return;
    }
    (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId);
    this.drag = {
      item,
      pointerId: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      moved: false,
    };
  }

  dragMove(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    if (!drag.moved && Math.hypot(event.clientX - drag.start.x, event.clientY - drag.start.y) < 4) {
      return;
    }
    drag.moved = true;
    this.ghost.set({ x: event.clientX, y: event.clientY, name: drag.item.name });
  }

  dragEnd(event: PointerEvent): void {
    const drag = this.drag;
    this.drag = null;
    this.ghost.set(null);
    if (!drag || drag.pointerId !== event.pointerId || !drag.moved) {
      return;
    }
    event.preventDefault();
    const target = this.document.elementFromPoint?.(event.clientX, event.clientY);
    const viewport = target?.closest('tx-diagram-viewport') as HTMLElement | null;
    const session = this.for().session();
    if (!viewport || !session || !this.for().owns(viewport)) {
      return;
    }
    const rect = viewport.getBoundingClientRect();
    this.insert(
      drag.item,
      session.screenToWorld({ x: event.clientX - rect.left, y: event.clientY - rect.top }),
    );
    this.suppressClick();
  }

  dragCancel(): void {
    this.drag = null;
    this.ghost.set(null);
  }

  private suppressClick(): void {
    const stop = (event: Event) => {
      event.stopPropagation();
      event.preventDefault();
    };
    this.document.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => this.document.removeEventListener('click', stop, { capture: true }), 0);
  }

  private reason(item: DiagramPaletteItem, symbol: DiagramSymbolDefinition | null): string | null {
    const diagram = this.for();
    if (diagram.editingOptions().readOnly) {
      return 'The diagram is read-only.';
    }
    if (item.kind === 'symbol' && !symbol) {
      return 'The symbol is not available.';
    }
    const model = diagram.model();
    const pageId = diagram.activePageId();
    if (
      model &&
      !model.layers.some(
        (layer) => layer.pageId === pageId && layer.visible !== false && !layer.locked,
      )
    ) {
      return 'There is no unlocked layer to place it on.';
    }
    return null;
  }
}
