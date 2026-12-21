import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { formatMessage } from '@tectra-ng/core/i18n';
import { TxStyleLoader } from '@tectra-ng/core/styles';
import { TxDiagram, injectDiagramTranslations } from '@tectra-ng/diagram';
import {
  type DiagramLane,
  deserializeDiagramModel,
  serializeDiagramModel,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxInput } from '@tectra-ng/ui/input';
import { TxInputNumber } from '@tectra-ng/ui/input-number';
import { TxTextarea } from '@tectra-ng/ui/textarea';
import { injectDiagramTarget } from './diagram-target';
import { TxDiagramEditorStyles } from './editor-styles';
import { injectTokens } from '@tectra-ng/core/config';
import { EDITOR_THEME } from './editor.theme';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { EDITOR_ICON_DEFAULTS } from './editor.icons';

let panelCount = 0;

/** Name and size of the selected lane, applied as one edit. */
@Component({
  selector: 'tx-diagram-swimlane-properties',
  imports: [FormsModule, TxInput, TxInputNumber, TxButton],
  template: `
    @let t = texts();
    @if (lane(); as lane) {
      <h4 class="tx-diagram-inspector-title">{{ t.diagramSwimlane }}</h4>
      <label class="tx-diagram-inspector-field" [attr.for]="id + '-name'">{{
        t.diagramLaneName
      }}</label>
      <input
        txInput
        size="small"
        [id]="id + '-name'"
        [ngModel]="name()"
        (ngModelChange)="name.set($event)"
      />
      <label class="tx-diagram-inspector-field" [attr.for]="id + '-size'">{{
        t.diagramLaneSize
      }}</label>
      <tx-input-number
        size="small"
        [inputId]="id + '-size'"
        [useGrouping]="false"
        [min]="lane.minSize ?? 32"
        [max]="maxSize()"
        [ngModel]="size()"
        (ngModelChange)="size.set($event)"
      />
      <button
        txButton
        size="small"
        [label]="t.diagramApply"
        [disabled]="!!reason()"
        [attr.title]="reason()"
        (click)="apply(lane)"
      ></button>
    }
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-swimlane-properties' },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramSwimlaneProperties {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  private readonly translations = injectDiagramTranslations();
  readonly for = input<TxDiagram | undefined>(undefined);
  readonly maxSize = input(2000);
  private readonly diagram = injectDiagramTarget(this.for);
  readonly id = `tx-diagram-lane-${(panelCount += 1)}`;
  readonly name = signal('');
  readonly size = signal<number | null>(null);

  readonly texts = computed(() => this.translations());
  readonly lane = computed<(DiagramLane & { readonly poolId: string }) | null>(() => {
    const id = this.diagram()?.interaction()?.selectedIds[0];
    const node = id ? this.diagram()?.activeStore()?.getRecord('nodes', id) : undefined;
    this.diagram()?.model();
    const pool = node?.laneOf
      ? this.diagram()?.activeStore()?.getRecord('nodes', node.laneOf)
      : undefined;
    const lane = pool?.pool?.lanes.find((item) => item.id === id);
    return lane && pool ? { ...lane, poolId: pool.id } : null;
  });
  readonly reason = computed(() => {
    const lane = this.lane();
    const size = this.size();
    if (!lane || size === null) {
      return null;
    }
    const availability = this.diagram()
      ?.swimlanes()
      ?.availability({
        kind: 'lane-update',
        poolId: lane.poolId,
        laneId: lane.id,
        changes: { name: this.name(), size },
      });
    return availability?.available === false
      ? (availability.diagnostics[0]?.message ?? null)
      : null;
  });

  constructor() {
    inject(TxStyleLoader).load(TxDiagramEditorStyles);
    effect(() => {
      const lane = this.lane();
      this.name.set(lane?.name ?? '');
      this.size.set(lane?.size ?? null);
    });
  }

  apply(lane: DiagramLane & { readonly poolId: string }): void {
    const size = this.size();
    this.diagram()
      ?.swimlanes()
      ?.execute({
        kind: 'lane-update',
        poolId: lane.poolId,
        laneId: lane.id,
        changes: { name: this.name(), ...(size === null ? {} : { size }) },
      });
  }
}

/** Save, open and import of a diagram as JSON, with the saved state of the store. */
@Component({
  selector: 'tx-diagram-persistence',
  imports: [FormsModule, TxButton, TxTextarea],
  template: `
    @let t = texts();
    <div class="tx-diagram-persistence-actions">
      <button txButton size="small" icon="save" [label]="t.diagramSave" (click)="save()"></button>
      <button
        txButton
        size="small"
        severity="secondary"
        icon="folder-open"
        [label]="t.diagramLoad"
        (click)="file.click()"
      ></button>
      <input
        #file
        type="file"
        accept=".json,application/json"
        hidden
        [attr.aria-label]="t.diagramLoad"
        (change)="open($any($event.target).files?.[0]); file.value = ''"
      />
      <button
        txButton
        size="small"
        severity="secondary"
        variant="text"
        [label]="t.diagramImport"
        [attr.aria-expanded]="importing()"
        (click)="importing.set(!importing())"
      ></button>
    </div>
    @if (importing()) {
      <textarea
        txTextarea
        rows="4"
        [attr.aria-label]="t.diagramImport"
        [(ngModel)]="draft"
      ></textarea>
      <button
        txButton
        size="small"
        [label]="t.diagramApply"
        [disabled]="!draft().trim()"
        (click)="load(draft())"
      ></button>
    }
    <p class="tx-diagram-inspector-status" role="status">{{ status() }}</p>
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-persistence' },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramPersistence {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  private readonly translations = injectDiagramTranslations();
  readonly for = input<TxDiagram | undefined>(undefined);
  readonly fileName = input('diagram.json');
  readonly download = input(true);
  readonly saved = output<string>();
  private readonly diagram = injectDiagramTarget(this.for);
  private readonly document = inject(DOCUMENT);
  private readonly message = signal('');
  private readonly savedVersion = signal(0);
  readonly importing = signal(false);
  readonly draft = signal('');

  readonly texts = computed(() => this.translations());
  readonly status = computed(() => {
    const store = this.diagram()?.activeStore();
    this.diagram()?.model();
    this.savedVersion();
    return (
      this.message() || (store?.isDirty ? this.texts().diagramUnsaved : this.texts().diagramSaved)
    );
  });

  constructor() {
    inject(TxStyleLoader).load(TxDiagramEditorStyles);
  }

  /** Serializes the model, emits `saved`, downloads it when `download` is on and marks the store saved. */
  save(): string | null {
    const store = this.diagram()?.activeStore();
    if (!store) {
      return null;
    }
    const checkpoint = store.createSaveCheckpoint();
    const text = serializeDiagramModel(checkpoint.model);
    if (!text.ok) {
      this.message.set(
        formatMessage(this.texts().diagramLoadFailed, {
          reason: text.diagnostics[0]?.message ?? '',
        }),
      );
      return null;
    }
    this.saved.emit(text.value);
    if (
      this.download() &&
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function'
    ) {
      const url = URL.createObjectURL(new Blob([text.value], { type: 'application/json' }));
      const link = this.document.createElement('a');
      link.href = url;
      link.download = this.fileName();
      link.click();
      URL.revokeObjectURL(url);
    }
    store.acknowledgeSave(checkpoint);
    this.savedVersion.update((value) => value + 1);
    this.message.set('');
    return text.value;
  }

  /** Reads a JSON file into the diagram. */
  open(file: Blob | undefined): Promise<boolean> {
    return file ? file.text().then((text) => this.load(text)) : Promise.resolve(false);
  }

  /** Replaces the model with diagram JSON as one undoable change. */
  load(text: string): boolean {
    const store = this.diagram()?.activeStore();
    const model = deserializeDiagramModel(text);
    if (!store || !model.ok) {
      this.message.set(
        formatMessage(this.texts().diagramLoadFailed, {
          reason: model.ok ? '' : (model.diagnostics[0]?.message ?? ''),
        }),
      );
      return false;
    }
    panelCount += 1;
    const result = store.transact({
      id: `tx-diagram-load-${panelCount}`,
      origin: { kind: 'import' },
      commands: [{ kind: 'replace-model', model: model.value }],
    });
    this.message.set('');
    this.importing.set(false);
    this.draft.set('');
    return result.status === 'committed';
  }
}
