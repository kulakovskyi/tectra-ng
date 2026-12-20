import { ChangeDetectionStrategy, Component, Directive, input } from '@angular/core';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { DIAGRAM_ICON_DEFAULTS } from './diagram.icons';
import { injectTokens } from '@tectra-ng/core/config';
import { DIAGRAM_THEME } from './diagram.theme';

/** Marks the header region of `tx-diagram-node-content`. */
@Directive({ selector: '[txDiagramNodeHeader]' })
export class TxDiagramNodeHeader {}

/** Marks the footer region of `tx-diagram-node-content`. */
@Directive({ selector: '[txDiagramNodeFooter]' })
export class TxDiagramNodeFooter {}

/**
 * Card layout for node content: `[txDiagramNodeHeader]`, the body and `[txDiagramNodeFooter]`, centred or aligned to
 * the start. It only arranges what you put in it and writes nothing.
 */
@Component({
  selector: 'tx-diagram-node-content',
  template: `
    <div class="tx-diagram-node-content-header"><ng-content select="[txDiagramNodeHeader]" /></div>
    <div class="tx-diagram-node-content-body"><ng-content /></div>
    <div class="tx-diagram-node-content-footer"><ng-content select="[txDiagramNodeFooter]" /></div>
  `,
  styles: `
    :host {
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: var(--tx-diagram-node-content-gap, 6px);
      height: 100%;
      padding: var(--tx-diagram-node-content-padding, 12px);
      border: var(--tx-diagram-node-stroke-width) solid var(--tx-diagram-node-stroke);
      border-radius: var(--tx-diagram-node-card-radius);
      background: var(--tx-diagram-node-fill);
      color: var(--tx-diagram-node-color);
      overflow: hidden;
    }
    :host([data-align='start']) {
      justify-content: flex-start;
    }
    .tx-diagram-node-content-header:empty,
    .tx-diagram-node-content-footer:empty {
      display: none;
    }
    .tx-diagram-node-content-body {
      display: grid;
      gap: 2px;
      min-width: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-node-card', '[attr.data-align]': 'align()' },
  viewProviders: [provideTxIconDefaults(DIAGRAM_ICON_DEFAULTS)],
})
export class TxDiagramNodeContent {
  private readonly diagramTheme = injectTokens(DIAGRAM_THEME);

  readonly align = input<'center' | 'start'>('center');
}
