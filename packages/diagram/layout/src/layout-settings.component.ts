import { injectDiagramTranslations } from '@tectra-ng/diagram';
import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
  model,
  output,
} from '@angular/core';
import {
  forceDiagramLayout,
  layeredDiagramLayout,
  mindMapDiagramLayout,
  radialDiagramLayout,
  treeDiagramLayout,
  type DiagramLayoutDirection,
  type DiagramLayoutOptions,
  type DiagramLayoutProvider,
} from '@tectra-ng/diagram/layout-engine';
import { FormsModule } from '@angular/forms';
import { uniqueId } from '@tectra-ng/core/a11y';
import { TxButton } from '@tectra-ng/ui/button';
import { TxInputNumber } from '@tectra-ng/ui/input-number';
import { TxSelect } from '@tectra-ng/ui/select';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';
import type { TxDiagramLayout } from './layout.directive';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { LAYOUT_ICON_DEFAULTS } from './layout.icons';

/** Default choices of `tx-diagram-layout-settings`. */
export const TX_DIAGRAM_LAYOUT_CHOICES: readonly DiagramLayoutProvider[] = [
  layeredDiagramLayout,
  treeDiagramLayout,
  mindMapDiagramLayout,
  radialDiagramLayout,
  forceDiagramLayout,
];

/** Layout settings: provider, direction, gaps, incremental order, run and cancel, with the status of the run. */
@Component({
  selector: 'tx-diagram-layout-settings',
  imports: [FormsModule, TxButton, TxInputNumber, TxSelect, TxToggleSwitch],
  template: `
    @let t = texts();
    <div class="tx-diagram-layout-settings-grid">
      @if (providers().length > 1) {
        <label class="tx-diagram-layout-settings-label" [attr.for]="id + '-provider'">{{
          t.diagramLayout
        }}</label>
        <tx-select
          size="small"
          [inputId]="id + '-provider'"
          [options]="providerOptions()"
          [ngModel]="provider().id"
          (ngModelChange)="pick($event)"
        />
      }
      @if (directions().length > 0) {
        <label class="tx-diagram-layout-settings-label" [attr.for]="id + '-direction'">{{
          t.diagramLayoutDirection
        }}</label>
        <tx-select
          size="small"
          [inputId]="id + '-direction'"
          [options]="directionOptions()"
          [ngModel]="options().direction ?? directions()[0]"
          (ngModelChange)="patch({ direction: $event })"
        />
      }
      @if (ranked()) {
        <label class="tx-diagram-layout-settings-label" [attr.for]="id + '-rank'">{{
          t.diagramLayoutRankGap
        }}</label>
        <tx-input-number
          size="small"
          [inputId]="id + '-rank'"
          [min]="0"
          [max]="1000"
          [useGrouping]="false"
          [ngModel]="options().rankGap ?? 64"
          (ngModelChange)="patch({ rankGap: $event ?? undefined })"
        />
      }
      <label class="tx-diagram-layout-settings-label" [attr.for]="id + '-node'">{{
        t.diagramLayoutNodeGap
      }}</label>
      <tx-input-number
        size="small"
        [inputId]="id + '-node'"
        [min]="0"
        [max]="1000"
        [useGrouping]="false"
        [ngModel]="options().nodeGap ?? 32"
        (ngModelChange)="patch({ nodeGap: $event ?? undefined })"
      />
    </div>
    @if (provider().capabilities.incremental) {
      <tx-toggle-switch
        size="small"
        [label]="t.diagramLayoutKeepOrder"
        [ngModel]="options().incremental === true"
        (ngModelChange)="patch({ incremental: $event || undefined })"
      />
    }
    <div class="tx-diagram-layout-settings-actions">
      <button
        txButton
        size="small"
        icon="sitemap"
        [label]="t.diagramLayoutRun"
        [disabled]="!for() || running()"
        (click)="run()"
      ></button>
      <button
        txButton
        size="small"
        severity="secondary"
        [label]="t.diagramLayoutCancel"
        [disabled]="!running()"
        (click)="for()?.cancel()"
      ></button>
    </div>
    <p class="tx-diagram-layout-settings-status" role="status" aria-live="polite">{{ status() }}</p>
  `,
  styleUrl: './layout-settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-layout-settings' },
  viewProviders: [provideTxIconDefaults(LAYOUT_ICON_DEFAULTS)],
})
export class TxDiagramLayoutSettings {
  readonly for = input<TxDiagramLayout | undefined>(undefined);
  readonly providers = input<readonly DiagramLayoutProvider[]>(TX_DIAGRAM_LAYOUT_CHOICES);
  readonly provider = model<DiagramLayoutProvider>(layeredDiagramLayout);
  readonly options = model<DiagramLayoutOptions>({});
  readonly delegateRun = input<boolean, unknown>(false, { transform: booleanAttribute });
  readonly runRequested = output<void>();

  private readonly translations = injectDiagramTranslations();
  readonly id = uniqueId('tx-diagram-layout-settings');
  readonly texts = computed(() => this.translations());
  readonly running = computed(() => this.for()?.running() ?? false);
  readonly directions = computed(() =>
    this.provider().optionKeys.includes('force') ? [] : this.provider().capabilities.directions,
  );
  readonly ranked = computed(
    () => !this.provider().optionKeys.includes('force') && this.provider().id !== 'radial',
  );

  readonly providerOptions = computed(() => {
    const t = this.texts();
    const names: Record<string, string> = {
      layered: t.diagramLayoutLayered,
      tree: t.diagramLayoutTree,
      'mind-map': t.diagramLayoutMindMap,
      radial: t.diagramLayoutRadial,
      force: t.diagramLayoutForce,
    };
    return this.providers().map((provider) => ({
      label: names[provider.id] ?? provider.id,
      value: provider.id,
    }));
  });

  readonly directionOptions = computed(() => {
    const t = this.texts();
    const names: Record<DiagramLayoutDirection, string> = {
      down: t.diagramLayoutDown,
      up: t.diagramLayoutUp,
      right: t.diagramLayoutRight,
      left: t.diagramLayoutLeft,
    };
    return this.directions().map((direction) => ({ label: names[direction], value: direction }));
  });

  readonly status = computed(() => {
    const t = this.texts();
    const state = this.for()?.state();
    if (!state || state.status === 'idle') {
      return '';
    }
    if (state.status === 'running') {
      const progress = state.progress;
      return progress && progress.total > 0
        ? `${t.diagramLayoutRunning} ${Math.round((progress.completed / progress.total) * 100)}%`
        : t.diagramLayoutRunning;
    }
    if (state.status === 'committed' || state.status === 'pending') {
      return t.diagramLayoutDone;
    }
    if (state.status === 'noop') {
      return t.diagramLayoutUnchanged;
    }
    return state.diagnostics[0]?.message ?? t.diagramLayoutCancelled;
  });

  pick(id: string): void {
    const next = this.providers().find((provider) => provider.id === id);
    if (!next) {
      return;
    }
    this.provider.set(next);
    const { direction, rankGap, incremental, ...rest } = this.options();
    this.options.set({
      ...rest,
      ...(direction !== undefined &&
      next.capabilities.directions.includes(direction) &&
      !next.optionKeys.includes('force')
        ? { direction }
        : {}),
      ...(rankGap !== undefined && !next.optionKeys.includes('force') ? { rankGap } : {}),
      ...(incremental !== undefined && next.capabilities.incremental ? { incremental } : {}),
    });
  }

  patch(changes: Partial<DiagramLayoutOptions>): void {
    const next: Record<string, unknown> = { ...this.options(), ...changes };
    for (const key of Object.keys(next)) {
      if (next[key] === undefined) {
        delete next[key];
      }
    }
    this.options.set(next as DiagramLayoutOptions);
  }

  run(): void {
    if (this.delegateRun()) {
      this.runRequested.emit();
      return;
    }
    void this.for()?.run();
  }
}
