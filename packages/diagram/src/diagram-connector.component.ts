import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  type DiagramMarkerPart,
  type DiagramSceneConnector,
  diagramAdornmentPaths,
  diagramLabelPlacement,
  diagramMarkerParts,
  diagramPathData,
  diagramPathEndTangent,
} from '@tectra-ng/diagram/model';
import { injectTokens } from '@tectra-ng/core/config';
import { DIAGRAM_THEME } from './diagram.theme';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { DIAGRAM_ICON_DEFAULTS } from './diagram.icons';

/** One connector on the canvas; rendered by `tx-diagram-viewport`. */
@Component({
  selector: 'tx-diagram-connector',
  template: `
    <svg class="tx-diagram-connector-svg" aria-hidden="true">
      <path class="tx-diagram-connector-hit" [attr.d]="d()" />
      <path
        class="tx-diagram-connector-path"
        [attr.d]="d()"
        [attr.stroke-dasharray]="dash()"
        [attr.stroke-linecap]="entry().connector.lineCap ?? 'butt'"
      />
      @for (part of markers(); track $index) {
        <path class="tx-diagram-connector-marker" [attr.data-paint]="part.paint" [attr.d]="part.d" />
      }
      @if (adornment(); as adornment) {
        <path class="tx-diagram-connector-adornment" [attr.data-fill]="entry().connector.midpointAdornment?.fill" [attr.d]="adornment.outline" />
        @for (stroke of adornment.strokes; track $index) {
          <path class="tx-diagram-connector-marker" data-paint="stroke" [attr.d]="stroke" />
        }
      }
    </svg>
    @for (label of labels(); track label.id) {
      <span
        class="tx-diagram-connector-label"
        [attr.data-label-id]="label.id"
        [style.left.px]="label.point.x"
        [style.top.px]="label.point.y"
        [style.transform]="'translate(-50%, -50%) rotate(' + label.angle + 'deg)'"
        [style.font-family]="label.font?.family"
        [style.font-size.px]="label.font?.size"
        [style.font-weight]="label.font?.weight"
        [style.color]="label.font?.color"
        >{{ label.text }}</span
      >
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'tx-diagram-connector',
    '[attr.role]': 'preview() ? null : "group"',
    '[attr.aria-hidden]': 'preview() || null',
    '[attr.aria-label]': 'preview() ? null : ariaLabel()',
    '[attr.data-connector-id]': 'preview() ? null : entry().id',
    '[attr.data-replaced]': 'replaced() || null',
    '[attr.data-connector-type]': 'entry().connector.type',
    '[attr.data-selected]': 'selected()',
    '[attr.data-hovered]': 'hovered() || null',
    '[attr.data-focused]': 'focused() || null',
    '[style.z-index]': 'zIndex()',
  },
  viewProviders: [provideTxIconDefaults(DIAGRAM_ICON_DEFAULTS)],
})
export class TxDiagramConnectorView {
  private readonly diagramTheme = injectTokens(DIAGRAM_THEME);

  readonly entry = input.required<DiagramSceneConnector>();
  readonly selected = input(false);
  readonly hovered = input(false);
  readonly focused = input(false);
  readonly zIndex = input(0);
  readonly ariaLabel = input('');
  readonly preview = input(false);
  readonly replaced = input(false);

  readonly d = computed(() => diagramPathData(this.entry().path));
  readonly dash = computed(() => this.entry().connector.strokeDash?.join(' ') ?? null);

  readonly markers = computed<DiagramMarkerPart[]>(() => {
    const { connector, path, source, target } = this.entry();
    const parts: DiagramMarkerPart[] = [];
    if (connector.sourceDecorator) {
      parts.push(...diagramMarkerParts(connector.sourceDecorator, source.point, diagramPathEndTangent(path, 'source')));
    }
    if (connector.targetDecorator) {
      parts.push(...diagramMarkerParts(connector.targetDecorator, target.point, diagramPathEndTangent(path, 'target')));
    }
    return parts;
  });

  readonly adornment = computed(() => {
    const { connector, path } = this.entry();
    return connector.midpointAdornment ? diagramAdornmentPaths(path, connector.midpointAdornment) : null;
  });

  readonly labels = computed(() => {
    const { connector, path } = this.entry();
    return connector.labels.map((label) => ({ ...label, ...diagramLabelPlacement(path, label) }));
  });
}
