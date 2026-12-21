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
import { FormsModule } from '@angular/forms';
import { formatMessage } from '@tectra-ng/core/i18n';
import { TxStyleLoader } from '@tectra-ng/core/styles';
import { TxDiagram, injectDiagramTranslations } from '@tectra-ng/diagram';
import type {
  DiagramConnector,
  DiagramConnectorType,
  DiagramDecoratorKind,
  DiagramEditCommand,
  DiagramNode,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxInput } from '@tectra-ng/ui/input';
import { TxInputNumber } from '@tectra-ng/ui/input-number';
import { TxSelect } from '@tectra-ng/ui/select';
import { TxSelectButton } from '@tectra-ng/ui/select-button';
import { injectDiagramTarget } from './diagram-target';
import { TxDiagramEditorStyles } from './editor-styles';
import { TxDiagramCommandGroup } from './toolbar-parts';
import { injectTokens } from '@tectra-ng/core/config';
import { EDITOR_THEME } from './editor.theme';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { EDITOR_ICON_DEFAULTS } from './editor.icons';

let inspectorCount = 0;

/**
 * Edits the selection of a diagram: text, position, size and rotation of a node, path, markers and dash of a
 * connector, and arrangement of one or more items. Locked items stay selectable with their fields disabled.
 */
@Component({
  selector: 'tx-diagram-inspector',
  imports: [
    FormsModule,
    TxInput,
    TxInputNumber,
    TxSelect,
    TxSelectButton,
    TxButton,
    TxDiagramCommandGroup,
  ],
  template: `
    @let t = texts();
    @switch (view().kind) {
      @case ('empty') {
        <p class="tx-diagram-inspector-hint">{{ t.diagramInspectorEmpty }}</p>
      }
      @case ('many') {
        <h3 class="tx-diagram-inspector-heading">{{ count() }}</h3>
        <section class="tx-diagram-inspector-section">
          <h4 class="tx-diagram-inspector-title">{{ t.diagramSectionArrange }}</h4>
          <tx-diagram-command-group [for]="target()" [commandIds]="manyCommands" />
        </section>
      }
      @case ('node') {
        @if (node(); as node) {
          @if (locked()) {
            <p class="tx-diagram-inspector-hint">{{ t.diagramInspectorLocked }}</p>
          }
          <section class="tx-diagram-inspector-section">
            <h4 class="tx-diagram-inspector-title">{{ t.diagramSectionLabel }}</h4>
            <label class="tx-diagram-inspector-field" [attr.for]="id + '-text'">{{
              t.diagramFieldText
            }}</label>
            <input
              txInput
              size="small"
              [id]="id + '-text'"
              [disabled]="labelsLocked()"
              [ngModel]="node.labels[0]?.text ?? ''"
              (change)="setText(node.id, node.labels[0]?.id ?? null, $any($event.target).value)"
            />
          </section>
          <section class="tx-diagram-inspector-section">
            <h4 class="tx-diagram-inspector-title">{{ t.diagramSectionTransform }}</h4>
            <div class="tx-diagram-inspector-grid">
              @for (field of transform(); track field.key) {
                <span class="tx-diagram-inspector-cell">
                  <label class="tx-diagram-inspector-field" [attr.for]="id + '-' + field.key">{{
                    field.label
                  }}</label>
                  <tx-input-number
                    size="small"
                    [inputId]="id + '-' + field.key"
                    [useGrouping]="false"
                    [maxFractionDigits]="1"
                    [disabled]="field.disabled"
                    [ngModel]="field.value"
                    (changed)="setTransform(node, field.key, $event.value)"
                  />
                </span>
              }
            </div>
          </section>
          <section class="tx-diagram-inspector-section">
            <h4 class="tx-diagram-inspector-title">{{ t.diagramSectionArrange }}</h4>
            <tx-diagram-command-group [for]="target()" [commandIds]="nodeCommands" />
          </section>
        }
      }
      @case ('connector') {
        @if (connector(); as connector) {
          @if (locked()) {
            <p class="tx-diagram-inspector-hint">{{ t.diagramInspectorLocked }}</p>
          }
          <section class="tx-diagram-inspector-section">
            <h4 class="tx-diagram-inspector-title">{{ t.diagramSectionConnector }}</h4>
            <tx-select-button
              size="small"
              [ariaLabel]="t.diagramPathType"
              [options]="paths()"
              [allowEmpty]="false"
              [disabled]="locked()"
              [ngModel]="connector.type"
              (ngModelChange)="convert(connector.id, $event)"
            />
            <label class="tx-diagram-inspector-field" [attr.for]="id + '-start'">{{
              t.diagramFieldStartMarker
            }}</label>
            <tx-select
              size="small"
              [inputId]="id + '-start'"
              [options]="markers()"
              [disabled]="locked()"
              [ngModel]="connector.sourceDecorator?.kind ?? 'none'"
              (ngModelChange)="mark(connector.id, 'source', $event)"
            />
            <label class="tx-diagram-inspector-field" [attr.for]="id + '-end'">{{
              t.diagramFieldEndMarker
            }}</label>
            <tx-select
              size="small"
              [inputId]="id + '-end'"
              [options]="markers()"
              [disabled]="locked()"
              [ngModel]="connector.targetDecorator?.kind ?? 'none'"
              (ngModelChange)="mark(connector.id, 'target', $event)"
            />
            <label class="tx-diagram-inspector-field" [attr.for]="id + '-dash'">{{
              t.diagramFieldDash
            }}</label>
            <tx-select
              size="small"
              [inputId]="id + '-dash'"
              [options]="dashes()"
              [disabled]="locked()"
              [ngModel]="dashOf(connector)"
              (ngModelChange)="dash(connector, $event)"
            />
            <button
              txButton
              size="small"
              severity="secondary"
              [label]="t.diagramResetPath"
              [disabled]="locked() || (connector.waypoints.length === 0 && !connector.controls)"
              (click)="reset(connector.id)"
            ></button>
          </section>
          <section class="tx-diagram-inspector-section">
            <h4 class="tx-diagram-inspector-title">{{ t.diagramSectionLabel }}</h4>
            <label class="tx-diagram-inspector-field" [attr.for]="id + '-connector-text'">{{
              t.diagramFieldText
            }}</label>
            <input
              txInput
              size="small"
              [id]="id + '-connector-text'"
              [disabled]="labelsLocked()"
              [ngModel]="connector.labels[0]?.text ?? ''"
              (change)="
                setText(connector.id, connector.labels[0]?.id ?? null, $any($event.target).value)
              "
            />
          </section>
          <section class="tx-diagram-inspector-section">
            <h4 class="tx-diagram-inspector-title">{{ t.diagramSectionArrange }}</h4>
            <tx-diagram-command-group [for]="target()" [commandIds]="connectorCommands" />
          </section>
        }
      }
    }
    <p class="tx-diagram-inspector-status" role="status">{{ status() }}</p>
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'tx-diagram-inspector',
    role: 'region',
    '[attr.aria-label]': 'texts().diagramInspector',
  },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramInspector {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  private readonly translations = injectDiagramTranslations();
  readonly for = input<TxDiagram | undefined>(undefined);
  readonly diagram = injectDiagramTarget(this.for);
  readonly id = `tx-diagram-inspector-${(inspectorCount += 1)}`;
  readonly nodeCommands = ['front', 'back', 'rotate', 'duplicate', 'delete'];
  readonly connectorCommands = ['front', 'back', 'duplicate', 'delete'];
  readonly manyCommands = [
    'align-left',
    'align-x',
    'align-top',
    'align-y',
    'distribute-x',
    'distribute-y',
    'duplicate',
    'delete',
  ];

  private readonly lastStatus = signal('');

  readonly texts = computed(() => this.translations());
  readonly target = computed(() => this.diagram() ?? undefined);
  readonly selection = computed(() => this.diagram()?.interaction()?.selectedIds ?? []);
  readonly node = computed<DiagramNode | null>(() => {
    const ids = this.selection();
    this.diagram()?.model();
    return ids.length === 1
      ? (this.diagram()?.activeStore()?.getRecord('nodes', ids[0]) ?? null)
      : null;
  });
  readonly connector = computed<DiagramConnector | null>(() => {
    const ids = this.selection();
    this.diagram()?.model();
    return ids.length === 1
      ? (this.diagram()?.activeStore()?.getRecord('connectors', ids[0]) ?? null)
      : null;
  });
  readonly view = computed(() => ({
    kind:
      this.selection().length === 0
        ? 'empty'
        : this.selection().length > 1
          ? 'many'
          : this.node()
            ? 'node'
            : this.connector()
              ? 'connector'
              : 'empty',
  }));
  readonly count = computed(() =>
    formatMessage(this.texts().diagramInspectorMany, { count: this.selection().length }),
  );
  readonly locked = computed(() => {
    const id = this.selection()[0];
    this.diagram()?.editingOptions();
    return !!id && !!this.diagram()?.editor()?.blocked(id, 'move');
  });
  readonly labelsLocked = computed(() => {
    const id = this.selection()[0];
    this.diagram()?.editingOptions();
    return !!id && !!this.diagram()?.editor()?.blocked(id, 'labels');
  });
  readonly transform = computed(() => {
    const node = this.node();
    const t = this.texts();
    const editor = this.diagram()?.editor();
    this.diagram()?.editingOptions();
    if (!node) {
      return [];
    }
    const moveLocked = !!editor?.blocked(node.id, 'move');
    const sizeLocked = !!editor?.blocked(node.id, 'resize');
    const rotateLocked = !!editor?.blocked(node.id, 'rotate');
    return [
      {
        key: 'x' as const,
        label: t.diagramFieldX,
        value: round(node.bounds.x),
        disabled: moveLocked,
      },
      {
        key: 'y' as const,
        label: t.diagramFieldY,
        value: round(node.bounds.y),
        disabled: moveLocked,
      },
      {
        key: 'width' as const,
        label: t.diagramFieldWidth,
        value: round(node.bounds.width),
        disabled: sizeLocked,
      },
      {
        key: 'height' as const,
        label: t.diagramFieldHeight,
        value: round(node.bounds.height),
        disabled: sizeLocked,
      },
      {
        key: 'rotation' as const,
        label: t.diagramFieldRotation,
        value: round(node.rotation),
        disabled: rotateLocked,
      },
    ];
  });
  readonly paths = computed<{ label: string; value: DiagramConnectorType }[]>(() => {
    const t = this.texts();
    return [
      { label: t.diagramPathStraight, value: 'straight' },
      { label: t.diagramPathPolyline, value: 'polyline' },
      { label: t.diagramPathOrthogonal, value: 'orthogonal' },
      { label: t.diagramPathBezier, value: 'bezier' },
    ];
  });
  readonly markers = computed(() => {
    const t = this.texts();
    return [
      { label: t.diagramMarkerNone, value: 'none' },
      { label: t.diagramMarkerArrow, value: 'arrow' },
      { label: t.diagramMarkerOpenArrow, value: 'open-arrow' },
      { label: t.diagramMarkerDiamond, value: 'diamond' },
      { label: t.diagramMarkerCircle, value: 'circle' },
    ];
  });
  readonly dashes = computed(() => {
    const t = this.texts();
    return [
      { label: t.diagramDashSolid, value: 'solid' },
      { label: t.diagramDashDashed, value: 'dashed' },
      { label: t.diagramDashDotted, value: 'dotted' },
    ];
  });
  readonly status = this.lastStatus.asReadonly();

  constructor() {
    inject(TxStyleLoader).load(TxDiagramEditorStyles);
    effect(() => {
      this.selection();
      this.lastStatus.set('');
    });
  }

  setText(ownerId: string, labelId: string | null, text: string): void {
    this.report(this.diagram()?.editor()?.editLabel(ownerId, labelId, text));
  }

  setTransform(
    node: DiagramNode,
    key: 'x' | 'y' | 'width' | 'height' | 'rotation',
    value: number | null,
  ): void {
    if (value === null || !Number.isFinite(value)) {
      return;
    }
    let command: DiagramEditCommand;
    if (key === 'x' || key === 'y') {
      command = {
        kind: 'move',
        delta: {
          x: key === 'x' ? value - node.bounds.x : 0,
          y: key === 'y' ? value - node.bounds.y : 0,
        },
      };
    } else if (key === 'rotation') {
      command = { kind: 'rotate', degrees: value - node.rotation };
    } else {
      command = {
        kind: 'size',
        width: key === 'width' ? value : node.bounds.width,
        height: key === 'height' ? value : node.bounds.height,
        anchor: 'nw',
      };
    }
    this.report(this.diagram()?.editor()?.edit(command, [node.id]));
  }

  convert(id: string, type: DiagramConnectorType): void {
    const connections = this.diagram()?.connections();
    const command = connections?.convertCommand(id, type);
    if (command) {
      this.report(connections?.execute(command));
    }
  }

  mark(id: string, end: 'source' | 'target', kind: DiagramDecoratorKind | 'none'): void {
    this.report(
      this.diagram()
        ?.connections()
        ?.execute({
          kind: 'decorate',
          id,
          end,
          decorator: kind === 'none' ? null : { kind, size: 8 },
        }),
    );
  }

  dashOf(connector: DiagramConnector): string {
    if (!connector.strokeDash) {
      return 'solid';
    }
    return connector.lineCap === 'round' ? 'dotted' : 'dashed';
  }

  dash(connector: DiagramConnector, value: string): void {
    const store = this.diagram()?.activeStore();
    const changes =
      value === 'solid'
        ? { strokeDash: undefined, lineCap: undefined }
        : value === 'dotted'
          ? { strokeDash: [0, 6], lineCap: 'round' as const }
          : { strokeDash: [8, 4], lineCap: undefined };
    inspectorCount += 1;
    store?.transact({
      id: `tx-diagram-inspector-dash-${inspectorCount}`,
      origin: { kind: 'user' },
      commands: [{ kind: 'update', collection: 'connectors', id: connector.id, changes }],
    });
  }

  reset(id: string): void {
    const connections = this.diagram()?.connections();
    const command = connections?.resetCommand(id);
    if (command) {
      this.report(connections?.execute(command));
    }
  }

  private report(
    result: { status: string; diagnostics: readonly { message: string }[] } | undefined,
  ): void {
    this.lastStatus.set(
      result && result.status !== 'committed' && result.status !== 'noop'
        ? (result.diagnostics[0]?.message ?? result.status)
        : '',
    );
  }
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}
