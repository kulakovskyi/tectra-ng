import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { TxStyleLoader } from '@tectra-ng/core/styles';
import { TxDiagram, TxDiagramViewport, injectDiagramTranslations } from '@tectra-ng/diagram';
import {
  type DiagramBounds,
  type DiagramPoint,
  diagramRecordName,
  unionDiagramBounds,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxContextMenu, type TxMenuItem } from '@tectra-ng/ui/menu';
import { TX_DIAGRAM_COMMAND_ICONS, injectDiagramTarget } from './diagram-target';
import { TxDiagramEditorStyles } from './editor-styles';
import { TxDiagramCommandGroup } from './toolbar-parts';
import { injectTokens } from '@tectra-ng/core/config';
import { EDITOR_THEME } from './editor.theme';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { EDITOR_ICON_DEFAULTS } from './editor.icons';

function loadStyles(): void {
  inject(TxStyleLoader).load(TxDiagramEditorStyles);
}

function screenBox(diagram: TxDiagram | null, ids: readonly string[]): DiagramBounds | null {
  const scene = diagram?.scene();
  const state = diagram?.interaction();
  if (!scene || !state) {
    return null;
  }
  const boxes = ids
    .map((id) =>
      scene.nodes.get(id)?.hidden === null
        ? scene.nodes.get(id)?.worldBounds
        : scene.connectors.get(id)?.hidden === null
          ? scene.connectors.get(id)?.worldBounds
          : undefined,
    )
    .filter((box): box is DiagramBounds => !!box);
  const union = unionDiagramBounds(boxes);
  if (!union) {
    return null;
  }
  const { x, y, zoom } = state.viewport;
  return {
    x: union.x * zoom + x,
    y: union.y * zoom + y,
    width: union.width * zoom,
    height: union.height * zoom,
  };
}

/** Command buttons that follow the selection on the canvas; place it inside `tx-diagram-viewport`. */
@Component({
  selector: 'tx-diagram-selection-actions',
  imports: [TxDiagramCommandGroup],
  template: `
    @if (position(); as point) {
      <div
        class="tx-diagram-floating"
        [style.left.px]="point.x"
        [style.top.px]="point.y"
        (pointerdown)="$event.stopPropagation()"
      >
        <tx-diagram-command-group
          [for]="target()"
          [commandIds]="commandIds()"
          [label]="texts().diagramSelectionActions"
        />
      </div>
    }
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-selection-actions' },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramSelectionActions {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  private readonly translations = injectDiagramTranslations();
  readonly for = input<TxDiagram | undefined>(undefined);
  readonly commandIds = input<readonly string[]>(['duplicate', 'delete']);
  private readonly diagram = injectDiagramTarget(this.for);

  readonly texts = computed(() => this.translations());
  readonly target = computed(() => this.diagram() ?? undefined);
  readonly position = computed<DiagramPoint | null>(() => {
    const ids = this.diagram()?.interaction()?.selectedIds ?? [];
    const box =
      ids.length > 0 && !this.diagram()?.connection()?.preview
        ? screenBox(this.diagram(), ids)
        : null;
    return box ? { x: box.x + box.width / 2, y: box.y - 12 } : null;
  });

  constructor() {
    loadStyles();
  }
}

/** Right-click menu of a canvas with the given commands; place it inside `tx-diagram-viewport`. */
@Component({
  selector: 'tx-diagram-context-menu',
  imports: [TxContextMenu],
  template: `<tx-context-menu
    [model]="items()"
    [target]="element()"
    [ariaLabel]="label() || texts().diagramContextMenu"
  />`,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-context-menu' },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramContextMenu {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  private readonly translations = injectDiagramTranslations();
  readonly for = input<TxDiagram | undefined>(undefined);
  readonly commandIds = input<readonly string[]>([
    'undo',
    'redo',
    'copy',
    'cut',
    'paste',
    'duplicate',
    'delete',
    'front',
    'back',
    'fit',
  ]);
  readonly label = input<string | undefined>(undefined);
  private readonly diagram = injectDiagramTarget(this.for);
  readonly element = signal<Element | null>(
    inject(TxDiagramViewport, { optional: true })?.element ?? null,
  );

  readonly texts = computed(() => this.translations());
  readonly items = computed<TxMenuItem[]>(
    () => {
      const diagram = this.diagram();
      diagram?.interaction();
      diagram?.model();
      const registry = diagram?.commandRegistry();
      if (!registry) {
        return [];
      }
      return this.commandIds().map((id) => {
        const state = registry.state(id);
        return {
          id,
          label: state.label,
          icon: TX_DIAGRAM_COMMAND_ICONS[id],
          disabled: !state.available,
          title: state.reason ?? undefined,
          command: () => registry.execute(id),
        };
      });
    },
    {
      equal: (left, right) =>
        left.length === right.length &&
        left.every(
          (item, index) =>
            item.id === right[index].id &&
            item.disabled === right[index].disabled &&
            item.title === right[index].title,
        ),
    },
  );

  constructor() {
    loadStyles();
  }
}

/** A short text next to the node under the pointer after a moment; place it inside `tx-diagram-viewport`. */
@Component({
  selector: 'tx-diagram-tooltip',
  template: `
    @if (shown(); as tip) {
      <div
        class="tx-diagram-tooltip-text"
        role="tooltip"
        [style.left.px]="tip.x"
        [style.top.px]="tip.y"
      >
        {{ tip.text }}
      </div>
    }
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-tooltip' },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramTooltip {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  readonly for = input<TxDiagram | undefined>(undefined);
  readonly delay = input(500);
  readonly text = input<(id: string) => string | null>(() => null);
  private readonly diagram = injectDiagramTarget(this.for);
  private readonly ready = signal<string | null>(null);

  readonly shown = computed(() => {
    const id = this.ready();
    const hovered = this.diagram()?.interaction()?.hoveredId;
    if (!id || id !== hovered) {
      return null;
    }
    const box = screenBox(this.diagram(), [id]);
    const node =
      this.diagram()?.activeStore()?.getRecord('nodes', id) ??
      this.diagram()?.activeStore()?.getRecord('connectors', id);
    const description = node?.data?.['description'];
    const text =
      this.text()(id) ??
      (typeof description === 'string' ? description : node ? diagramRecordName(node) : null);
    return box && text ? { x: box.x + box.width / 2, y: box.y + box.height + 8, text } : null;
  });

  constructor() {
    loadStyles();
    effect((onCleanup) => {
      const hovered = this.diagram()?.interaction()?.hoveredId ?? null;
      this.ready.set(null);
      if (!hovered) {
        return;
      }
      const timer = setTimeout(() => this.ready.set(hovered), this.delay());
      onCleanup(() => clearTimeout(timer));
    });
  }
}

/** A button next to a node that runs a command; the first selected node by default; place it inside `tx-diagram-viewport`. */
@Component({
  selector: 'tx-diagram-user-handle',
  imports: [TxButton],
  template: `
    @if (position(); as point) {
      <button
        txButton
        size="small"
        rounded
        [icon]="icon() ?? icons[commandId()] ?? 'ellipsis-h'"
        [attr.aria-label]="label() || state()?.label"
        [disabled]="!state()?.available"
        class="tx-diagram-user-handle-button"
        [style.left.px]="point.x"
        [style.top.px]="point.y"
        (pointerdown)="$event.stopPropagation()"
        (click)="run()"
      ></button>
    }
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-user-handle' },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramUserHandle {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  readonly for = input<TxDiagram | undefined>(undefined);
  readonly commandId = input.required<string>();
  readonly nodeId = input<string | undefined>(undefined);
  readonly offset = input<DiagramPoint>({ x: 0, y: -12 });
  readonly icon = input<string | undefined>(undefined);
  readonly label = input<string | undefined>(undefined);
  private readonly diagram = injectDiagramTarget(this.for);
  readonly icons = TX_DIAGRAM_COMMAND_ICONS;

  readonly target = computed(() => {
    const explicit = this.nodeId();
    const selected = this.diagram()?.interaction()?.selectedIds ?? [];
    return explicit ?? selected.find((id) => this.diagram()?.scene()?.nodes.has(id)) ?? null;
  });
  readonly state = computed(() => {
    this.diagram()?.interaction();
    this.diagram()?.model();
    return this.diagram()?.commandRegistry()?.state(this.commandId()) ?? null;
  });
  readonly position = computed<DiagramPoint | null>(() => {
    const id = this.target();
    const box = id ? screenBox(this.diagram(), [id]) : null;
    return box ? { x: box.x + box.width + this.offset().x, y: box.y + this.offset().y } : null;
  });

  constructor() {
    loadStyles();
  }

  run(): void {
    const id = this.target();
    const session = this.diagram()?.session();
    if (id && session && !session.state.selectedIds.includes(id)) {
      session.select([id]);
    }
    this.diagram()?.commandRegistry()?.execute(this.commandId());
  }
}
