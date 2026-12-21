import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { uniqueId } from '@tectra-ng/core/a11y';

import { TxDiagram, injectDiagramTranslations } from '@tectra-ng/diagram';
import { TxButton } from '@tectra-ng/ui/button';
import { TxInput } from '@tectra-ng/ui/input';
import { TxSelect } from '@tectra-ng/ui/select';
import { TxTextarea } from '@tectra-ng/ui/textarea';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';
import type { DiagramNotationDefinition, DiagramNotationEditResult } from './notation.types';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { NOTATION_ICON_DEFAULTS } from './notation.icons';

/** Inspector of a notation: the form of the selected record (or `recordId`), each change one undo step, with its completeness warnings. */
@Component({
  selector: 'tx-diagram-notation-inspector',
  imports: [NgTemplateOutlet, FormsModule, TxButton, TxInput, TxSelect, TxTextarea, TxToggleSwitch],
  template: `
    @let t = texts();
    @if (form(); as form) {
      <div class="tx-diagram-notation-title">{{ form.title }}</div>
      <div class="tx-diagram-notation-fields">
        @for (field of form.fields; track field.key) {
          <ng-container
            [ngTemplateOutlet]="editor"
            [ngTemplateOutletContext]="{ $implicit: field, path: [field.key] }"
          />
        }
      </div>
      @if (form.warnings.length > 0) {
        <ul class="tx-diagram-notation-warnings" [attr.aria-label]="t.diagramNotationWarnings">
          @for (warning of form.warnings; track $index) {
            <li>{{ warning }}</li>
          }
        </ul>
      }
    } @else {
      <p class="tx-diagram-notation-empty">{{ t.diagramNotationNothing }}</p>
    }
    <p class="tx-diagram-notation-status" role="status" aria-live="polite">{{ message() }}</p>

    <ng-template #editor let-field let-path="path">
      @let fieldId = id + '-' + path.join('-');
      @switch (field.kind) {
        @case ('text') {
          <label class="tx-diagram-notation-label" [attr.for]="fieldId">{{ field.label }}</label>
          @if (field.multiline) {
            <textarea
              txTextarea
              rows="3"
              [id]="fieldId"
              [value]="field.value"
              [disabled]="readOnly()"
              (change)="change(path, $any($event.target).value)"
            ></textarea>
          } @else {
            <input
              txInput
              size="small"
              [id]="fieldId"
              [value]="field.value"
              [disabled]="readOnly()"
              (change)="change(path, $any($event.target).value)"
            />
          }
        }
        @case ('select') {
          <label class="tx-diagram-notation-label" [attr.for]="fieldId">{{ field.label }}</label>
          <tx-select
            size="small"
            [inputId]="fieldId"
            [options]="field.options"
            [disabled]="readOnly()"
            [ngModel]="field.value"
            (ngModelChange)="change(path, $event)"
          />
        }
        @case ('toggle') {
          <span></span>
          <tx-toggle-switch
            size="small"
            [label]="field.label"
            [disabled]="readOnly()"
            [ngModel]="field.value"
            (ngModelChange)="change(path, $event)"
          />
        }
        @case ('list') {
          <div class="tx-diagram-notation-list">
            <div class="tx-diagram-notation-list-head">
              <span class="tx-diagram-notation-label">{{ field.label }}</span>
              <button
                txButton
                size="small"
                severity="secondary"
                variant="text"
                icon="plus"
                [label]="field.addLabel"
                [disabled]="readOnly() || !notation().add"
                (click)="add(field.key)"
              ></button>
            </div>
            @for (item of field.items; track item.id; let first = $first; let last = $last) {
              <div class="tx-diagram-notation-item" role="group" [attr.aria-label]="item.label">
                <div class="tx-diagram-notation-item-head">
                  <span class="tx-diagram-notation-item-label">{{ item.label }}</span>
                  <div class="tx-diagram-notation-item-actions">
                    @if (notation().move) {
                      <button
                        txButton
                        size="small"
                        severity="secondary"
                        variant="text"
                        icon="arrow-up"
                        [attr.aria-label]="t.diagramNotationMoveUp.replace('{name}', item.label)"
                        [disabled]="readOnly() || first"
                        (click)="move(field.key, item.id, -1)"
                      ></button>
                      <button
                        txButton
                        size="small"
                        severity="secondary"
                        variant="text"
                        icon="arrow-down"
                        [attr.aria-label]="t.diagramNotationMoveDown.replace('{name}', item.label)"
                        [disabled]="readOnly() || last"
                        (click)="move(field.key, item.id, 1)"
                      ></button>
                    }
                    <button
                      txButton
                      size="small"
                      severity="danger"
                      variant="text"
                      icon="trash"
                      [attr.aria-label]="t.diagramNotationRemove.replace('{name}', item.label)"
                      [disabled]="readOnly() || !notation().remove"
                      (click)="remove(field.key, item.id)"
                    ></button>
                  </div>
                </div>
                <div class="tx-diagram-notation-item-fields">
                  @for (inner of item.fields; track inner.key) {
                    <ng-container
                      [ngTemplateOutlet]="compact"
                      [ngTemplateOutletContext]="{
                        $implicit: inner,
                        path: [field.key, item.id, inner.key],
                        owner: item.label,
                      }"
                    />
                  }
                </div>
              </div>
            }
          </div>
        }
      }
    </ng-template>

    <ng-template #compact let-field let-path="path" let-owner="owner">
      @let name = field.label + ' · ' + owner;
      @switch (field.kind) {
        @case ('text') {
          <input
            txInput
            size="small"
            [attr.aria-label]="name"
            [placeholder]="field.label"
            [value]="field.value"
            [disabled]="readOnly()"
            (change)="change(path, $any($event.target).value)"
          />
        }
        @case ('select') {
          <tx-select
            size="small"
            [ariaLabel]="name"
            [options]="field.options"
            [disabled]="readOnly()"
            [ngModel]="field.value"
            (ngModelChange)="change(path, $event)"
          />
        }
        @case ('toggle') {
          <tx-toggle-switch
            size="small"
            [label]="field.label"
            [disabled]="readOnly()"
            [ngModel]="field.value"
            (ngModelChange)="change(path, $event)"
          />
        }
      }
    </ng-template>
  `,
  styleUrl: './notation-inspector.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-notation-inspector' },
  viewProviders: [provideTxIconDefaults(NOTATION_ICON_DEFAULTS)],
})
export class TxDiagramNotationInspector {
  readonly for = input<TxDiagram | undefined>(undefined);
  readonly notation = input.required<DiagramNotationDefinition>();
  readonly recordId = input<string | undefined>(undefined);

  private readonly parent = inject(TxDiagram, { optional: true });
  private readonly translations = injectDiagramTranslations();
  readonly id = uniqueId('tx-diagram-notation');
  readonly texts = computed(() => this.translations());
  readonly message = signal('');
  readonly diagram = computed(() => this.for() ?? this.parent);
  readonly readOnly = computed(() => !!this.diagram()?.editingOptions().readOnly);
  readonly target = computed(
    () => this.recordId() ?? this.diagram()?.interaction()?.selectedIds[0] ?? null,
  );
  readonly form = computed(() => {
    const model = this.diagram()?.model();
    const target = this.target();
    return model && target ? this.notation().form(model, target) : null;
  });

  private run(
    edit: (
      store: NonNullable<ReturnType<TxDiagram['activeStore']>>,
      id: string,
    ) => DiagramNotationEditResult | undefined,
  ): void {
    const store = this.diagram()?.activeStore();
    const target = this.target();
    if (!store || !target) {
      return;
    }
    const result = edit(store, target);
    this.message.set(result?.status === 'rejected' ? (result.message ?? '') : '');
  }

  /** Changes one field of the record. */
  change(path: readonly string[], value: string | boolean): void {
    this.run((store, id) => this.notation().change(store, id, path, value));
  }

  /** Adds a row to a list field. */
  add(list: string): void {
    this.run((store, id) => this.notation().add?.(store, id, list));
  }

  /** Removes a row of a list field. */
  remove(list: string, item: string): void {
    this.run((store, id) => this.notation().remove?.(store, id, list, item));
  }

  /** Moves a row of a list field. */
  move(list: string, item: string, offset: number): void {
    this.run((store, id) => this.notation().move?.(store, id, list, item, offset));
  }
}
