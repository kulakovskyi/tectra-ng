import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { formatMessage } from '@tectra-ng/core/i18n';
import { TxStyleLoader } from '@tectra-ng/core/styles';
import { TxDiagram, TxDiagramCommand, injectDiagramTranslations } from '@tectra-ng/diagram';
import type {
  DiagramAidOptions,
  DiagramConnectorType,
  DiagramDrawingSpec,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';
import { TxToggleButton } from '@tectra-ng/ui/toggle-button';
import { TX_DIAGRAM_COMMAND_ICONS, injectDiagramTarget } from './diagram-target';
import { TxDiagramEditorStyles } from './editor-styles';
import { injectTokens } from '@tectra-ng/core/config';
import { EDITOR_THEME } from './editor.theme';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { EDITOR_ICON_DEFAULTS } from './editor.icons';

/** A drawing choice of `tx-diagram-tools`. */
export interface TxDiagramDrawingChoice {
  /** Label of the choice. */
  readonly label: string;
  /** What dragging on the canvas creates. */
  readonly spec: DiagramDrawingSpec;
}

function loadStyles(): void {
  inject(TxStyleLoader).load(TxDiagramEditorStyles);
}

/** Pointer tools and drawing choices of a diagram: Select, Pan, Connect and the shapes to draw. */
@Component({
  selector: 'tx-diagram-tools',
  imports: [TxSelectButton, FormsModule],
  template: `
    <tx-select-button
      size="small"
      [ariaLabel]="texts().diagramTools"
      [options]="options()"
      [allowEmpty]="false"
      [ngModel]="current()"
      (ngModelChange)="choose($event)"
    />
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-tools' },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramTools {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  private readonly translations = injectDiagramTranslations();
  readonly for = input<TxDiagram | undefined>(undefined);
  readonly drawing = input<readonly TxDiagramDrawingChoice[]>([]);
  readonly connect = input(true);
  private readonly diagram = injectDiagramTarget(this.for);

  readonly texts = computed(() => this.translations());
  readonly options = computed(() => {
    const t = this.texts();
    return [
      { label: t.diagramToolSelect, value: 'select' },
      { label: t.diagramToolPan, value: 'pan' },
      ...(this.connect() ? [{ label: t.diagramToolConnect, value: 'connect' }] : []),
      ...this.drawing().map((choice, index) => ({ label: choice.label, value: `draw:${index}` })),
    ];
  });
  readonly current = computed(() => {
    const state = this.diagram()?.interaction();
    if (state?.drawing) {
      const index = this.drawing().findIndex((choice) => choice.spec.type === state.drawing?.type);
      return index >= 0 ? `draw:${index}` : 'select';
    }
    return state?.tool ?? 'select';
  });

  constructor() {
    loadStyles();
  }

  choose(value: string): void {
    const session = this.diagram()?.session();
    if (!session) {
      return;
    }
    if (value.startsWith('draw:')) {
      session.setDrawingTool(this.drawing()[Number(value.slice(5))].spec);
    } else {
      this.diagram()?.connections()?.cancel();
      session.setTool(value as 'select' | 'pan' | 'connect');
    }
  }
}

/** Zoom out, the zoom level, zoom in and fit. */
@Component({
  selector: 'tx-diagram-zoom-controls',
  imports: [TxButton, TxDiagramCommand],
  template: `
    <button
      txButton
      size="small"
      severity="secondary"
      variant="text"
      icon="search-minus"
      [attr.aria-label]="texts().diagramZoomOut"
      txDiagramCommand="zoom-out"
      [txDiagramCommandFor]="target()"
    ></button>
    <span class="tx-diagram-zoom-level" aria-live="polite">{{ level() }}</span>
    <button
      txButton
      size="small"
      severity="secondary"
      variant="text"
      icon="search-plus"
      [attr.aria-label]="texts().diagramZoomIn"
      txDiagramCommand="zoom-in"
      [txDiagramCommandFor]="target()"
    ></button>
    <button
      txButton
      size="small"
      severity="secondary"
      variant="text"
      icon="expand"
      [attr.aria-label]="texts().diagramZoomFit"
      txDiagramCommand="fit"
      [txDiagramCommandFor]="target()"
    ></button>
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'tx-diagram-zoom-controls',
    role: 'group',
    '[attr.aria-label]': 'texts().diagramZoom',
  },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramZoomControls {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  private readonly translations = injectDiagramTranslations();
  readonly for = input<TxDiagram | undefined>(undefined);
  private readonly diagram = injectDiagramTarget(this.for);

  readonly texts = computed(() => this.translations());
  readonly target = computed(() => this.diagram() ?? undefined);
  readonly level = computed(
    () => `${Math.round((this.diagram()?.interaction()?.viewport.zoom ?? 1) * 100)}%`,
  );

  constructor() {
    loadStyles();
  }
}

/** A row of command buttons with their icons, availability and reasons. */
@Component({
  selector: 'tx-diagram-command-group',
  imports: [TxButton, TxDiagramCommand],
  template: `
    @for (command of commands(); track command.id) {
      <button
        txButton
        size="small"
        severity="secondary"
        variant="text"
        [icon]="command.icon"
        [label]="command.icon ? '' : command.label"
        [attr.aria-label]="command.label"
        [txDiagramCommand]="command.id"
        [txDiagramCommandFor]="target()"
        #button="txDiagramCommand"
        [disabled]="!button.available()"
      ></button>
    }
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'tx-diagram-command-group',
    role: 'group',
    '[attr.aria-label]': 'label() || null',
  },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramCommandGroup {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  readonly for = input<TxDiagram | undefined>(undefined);
  readonly commandIds = input<readonly string[]>(['undo', 'redo']);
  readonly label = input<string | undefined>(undefined);
  private readonly diagram = injectDiagramTarget(this.for);

  readonly target = computed(() => this.diagram() ?? undefined);
  readonly commands = computed(() => {
    const diagram = this.diagram();
    diagram?.model();
    diagram?.interaction();
    const registry = diagram?.commandRegistry();
    return this.commandIds().map((id) => ({
      id,
      label: registry?.state(id).label ?? id,
      icon: TX_DIAGRAM_COMMAND_ICONS[id] ?? '',
    }));
  });

  constructor() {
    loadStyles();
  }
}

/** The path type of new connectors. */
@Component({
  selector: 'tx-diagram-connection-path',
  imports: [TxSelectButton, FormsModule],
  template: `
    <tx-select-button
      size="small"
      [ariaLabel]="texts().diagramPathType"
      [options]="options()"
      [allowEmpty]="false"
      [ngModel]="diagram()?.connectionType()"
      (ngModelChange)="diagram()?.connectionType?.set($event)"
    />
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-connection-path' },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramConnectionPath {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  private readonly translations = injectDiagramTranslations();
  readonly for = input<TxDiagram | undefined>(undefined);
  readonly diagram = injectDiagramTarget(this.for);

  readonly texts = computed(() => this.translations());
  readonly options = computed<{ label: string; value: DiagramConnectorType }[]>(() => {
    const t = this.texts();
    return [
      { label: t.diagramPathStraight, value: 'straight' },
      { label: t.diagramPathPolyline, value: 'polyline' },
      { label: t.diagramPathOrthogonal, value: 'orthogonal' },
      { label: t.diagramPathBezier, value: 'bezier' },
    ];
  });

  constructor() {
    loadStyles();
  }
}

/** Grid, snapping, rulers and shape snapping toggles; they edit `aidOptions` of the diagram. */
@Component({
  selector: 'tx-diagram-view-controls',
  imports: [TxToggleButton, FormsModule],
  template: `
    @for (toggle of toggles(); track toggle.key) {
      <tx-toggle-button
        size="small"
        [onLabel]="toggle.label"
        [offLabel]="toggle.label"
        [ariaLabel]="toggle.label"
        [ngModel]="toggle.on"
        (ngModelChange)="set(toggle.key, $event)"
      />
    }
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-view-controls', role: 'group' },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramViewControls {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  private readonly translations = injectDiagramTranslations();
  readonly for = input<TxDiagram | undefined>(undefined);
  private readonly diagram = injectDiagramTarget(this.for);

  readonly toggles = computed(() => {
    const t = this.translations();
    const aids = this.diagram()?.aidOptions() ?? {};
    return [
      { key: 'grid' as const, label: t.diagramViewGrid, on: aids.grid !== false },
      { key: 'snap' as const, label: t.diagramViewSnap, on: aids.snap !== false },
      { key: 'rulers' as const, label: t.diagramViewRulers, on: !!aids.rulers },
      { key: 'geometry' as const, label: t.diagramViewGeometry, on: aids.geometry !== false },
    ];
  });

  constructor() {
    loadStyles();
  }

  set(
    key: keyof Pick<DiagramAidOptions, 'grid' | 'snap' | 'rulers' | 'geometry'>,
    value: boolean,
  ): void {
    this.diagram()?.aidOptions.update((aids) => ({ ...aids, [key]: value }));
  }
}

/** Formats a count message of the editor texts. */
export function diagramEditorCount(template: string, count: number): string {
  return formatMessage(template, { count });
}
