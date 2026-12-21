import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { DiagramSymbolDefinition, DiagramSymbolGraphic } from '@tectra-ng/diagram/model';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { DIAGRAM_ICON_DEFAULTS } from './diagram.icons';
import { injectTokens } from '@tectra-ng/core/config';
import { DIAGRAM_THEME } from './diagram.theme';

interface GraphicBox {
  readonly x?: number;
  readonly y?: number;
  readonly width?: number;
  readonly height?: number;
  readonly radius?: number;
  readonly cx?: number;
  readonly cy?: number;
  readonly rx?: number;
  readonly ry?: number;
  readonly size?: number;
  readonly weight?: number;
  readonly anchor?: string;
  readonly text?: string;
  readonly href?: string;
}

function paint(value: string | undefined, fallback: string): string {
  if (value === undefined) {
    return fallback;
  }
  return value === 'nodeFill' ? 'var(--tx-diagram-node-fill)' : value;
}

/** Draws a symbol definition scaled to its box; `nodeFill` takes the node fill of the theme and `currentColor` the text colour. */
@Component({
  selector: 'tx-diagram-symbol',
  template: `
    @let definition = symbol();
    <svg class="tx-diagram-symbol-svg" aria-hidden="true" preserveAspectRatio="none" [attr.viewBox]="'0 0 ' + definition.width + ' ' + definition.height">
      @for (item of graphics(); track $index) {
        @switch (item.graphic.kind) {
          @case ('path') {
            <path [attr.d]="item.d" [attr.fill]="item.fill" [attr.stroke]="item.stroke" [attr.stroke-width]="item.width" [attr.stroke-dasharray]="item.dash" [attr.opacity]="item.opacity" [attr.transform]="item.transform" />
          }
          @case ('rect') {
            <rect
              [attr.x]="item.box.x"
              [attr.y]="item.box.y"
              [attr.width]="item.box.width"
              [attr.height]="item.box.height"
              [attr.rx]="item.box.radius"
              [attr.fill]="item.fill"
              [attr.stroke]="item.stroke"
              [attr.stroke-width]="item.width"
              [attr.stroke-dasharray]="item.dash"
              [attr.opacity]="item.opacity"
              [attr.transform]="item.transform"
            />
          }
          @case ('ellipse') {
            <ellipse [attr.cx]="item.box.cx" [attr.cy]="item.box.cy" [attr.rx]="item.box.rx" [attr.ry]="item.box.ry" [attr.fill]="item.fill" [attr.stroke]="item.stroke" [attr.stroke-width]="item.width" [attr.stroke-dasharray]="item.dash" [attr.opacity]="item.opacity" [attr.transform]="item.transform" />
          }
          @case ('text') {
            <text [attr.x]="item.box.x" [attr.y]="item.box.y" [attr.font-size]="item.box.size" [attr.font-weight]="item.box.weight" [attr.text-anchor]="item.box.anchor" [attr.fill]="item.fill" [attr.opacity]="item.opacity" [attr.transform]="item.transform">{{ item.box.text }}</text>
          }
          @default {
            <image [attr.x]="item.box.x" [attr.y]="item.box.y" [attr.width]="item.box.width" [attr.height]="item.box.height" [attr.href]="item.box.href" [attr.opacity]="item.opacity" [attr.transform]="item.transform" preserveAspectRatio="none" />
          }
        }
      }
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-symbol', '[attr.data-symbol]': 'symbol().id' },
  viewProviders: [provideTxIconDefaults(DIAGRAM_ICON_DEFAULTS)],
})
export class TxDiagramSymbolView {
  private readonly diagramTheme = injectTokens(DIAGRAM_THEME);

  readonly symbol = input.required<DiagramSymbolDefinition>();

  readonly graphics = computed(() =>
    this.symbol().graphics.map((graphic: DiagramSymbolGraphic) => {
      const box = graphic as GraphicBox;
      return {
        graphic,
        box,
        d: graphic.kind === 'path' ? graphic.d : null,
        fill: paint(graphic.fill, graphic.kind === 'text' ? 'currentColor' : 'none'),
        stroke: paint(graphic.stroke, 'none'),
        width: graphic.strokeWidth ?? null,
        dash: graphic.strokeDash?.join(' ') ?? null,
        opacity: graphic.opacity ?? null,
        transform: graphic.transform ? `matrix(${graphic.transform.join(' ')})` : null,
      };
    }),
  );
}
