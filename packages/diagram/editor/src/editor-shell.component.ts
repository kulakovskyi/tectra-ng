import { injectDiagramTranslations } from '@tectra-ng/diagram';
import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  booleanAttribute,
  computed,
  inject,
  input,
  model,
} from '@angular/core';
import { TxFocusTrap } from '@tectra-ng/core/a11y';
import { TxStyleLoader } from '@tectra-ng/core/styles';
import { TxButton } from '@tectra-ng/ui/button';
import { TxDiagramEditorStyles } from './editor-styles';
import { injectTokens } from '@tectra-ng/core/config';
import { EDITOR_THEME } from './editor.theme';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { EDITOR_ICON_DEFAULTS } from './editor.icons';

/**
 * Layout of a diagram editor: toolbar, utilities and status rows around the canvas, and start / end sidebars that
 * overlay the canvas at every width and stay mounted while hidden. Regions follow `dir`; the canvas world is never
 * mirrored. It can fill the screen, keeping the focus inside until Escape.
 */
@Component({
  selector: 'tx-diagram-editor',
  imports: [TxButton, TxFocusTrap],
  template: `
    <div
      class="tx-diagram-editor-frame"
      [txFocusTrap]="fullScreen()"
      [autoFocus]="false"
      [restoreFocus]="false"
    >
      <div class="tx-diagram-editor-toolbar">
        @if (startToggle()) {
          <button
            txButton
            size="small"
            severity="secondary"
            variant="text"
            icon="bars"
            [attr.aria-label]="texts().diagramEditorToggleStart"
            [attr.aria-pressed]="startOpen()"
            (click)="startOpen.set(!startOpen())"
          ></button>
        }
        <div class="tx-diagram-editor-toolbar-content">
          <ng-content select="[txDiagramEditorToolbar]" />
        </div>
        @if (fullScreenToggle()) {
          <button
            txButton
            size="small"
            severity="secondary"
            variant="text"
            [icon]="fullScreen() ? 'window-minimize' : 'window-maximize'"
            [attr.aria-label]="texts().diagramEditorFullScreen"
            [attr.aria-pressed]="fullScreen()"
            (click)="fullScreen.set(!fullScreen())"
          ></button>
        }
        @if (endToggle()) {
          <button
            txButton
            size="small"
            severity="secondary"
            variant="text"
            icon="sliders-h"
            [attr.aria-label]="texts().diagramEditorToggleEnd"
            [attr.aria-pressed]="endOpen()"
            (click)="endOpen.set(!endOpen())"
          ></button>
        }
      </div>
      <div class="tx-diagram-editor-utilities">
        <ng-content select="[txDiagramEditorUtilities]" />
      </div>
      <div class="tx-diagram-editor-body">
        <div class="tx-diagram-editor-canvas" dir="ltr"><ng-content /></div>
        <aside
          class="tx-diagram-editor-sidebar"
          data-side="start"
          [attr.aria-label]="texts().diagramEditorStart"
          [hidden]="!startOpen()"
        >
          <ng-content select="[txDiagramEditorStart]" />
        </aside>
        <aside
          class="tx-diagram-editor-sidebar"
          data-side="end"
          [attr.aria-label]="texts().diagramEditorEnd"
          [hidden]="!endOpen()"
        >
          <ng-content select="[txDiagramEditorEnd]" />
        </aside>
      </div>
      <div class="tx-diagram-editor-status" role="status">
        <ng-content select="[txDiagramEditorStatus]" />
      </div>
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'tx-diagram-editor',
    '[attr.dir]': 'dir()',
    '[attr.data-density]': 'density()',
    '[attr.data-full-screen]': 'fullScreen() || null',
    '(keydown.escape)': 'escape()',
  },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramEditor {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  private readonly translations = injectDiagramTranslations();
  private readonly document = inject(DOCUMENT);

  readonly dir = input<'ltr' | 'rtl' | 'auto'>('ltr');
  readonly density = input<'comfortable' | 'compact'>('comfortable');
  readonly startOpen = model(true);
  readonly endOpen = model(true);
  readonly fullScreen = model(false);
  readonly startToggle = input<boolean, unknown>(true, { transform: booleanAttribute });
  readonly endToggle = input<boolean, unknown>(true, { transform: booleanAttribute });
  readonly fullScreenToggle = input<boolean, unknown>(true, { transform: booleanAttribute });

  readonly texts = computed(() => this.translations());

  constructor() {
    inject(TxStyleLoader).load(TxDiagramEditorStyles);
  }

  escape(): void {
    if (this.fullScreen()) {
      this.fullScreen.set(false);
      (this.document.activeElement as HTMLElement | null)?.blur?.();
    }
  }
}
