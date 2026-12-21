import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';
import { injectTokens } from '@tectra-ng/core/config';
import { EDITOR_THEME } from './editor.theme';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { EDITOR_ICON_DEFAULTS } from './editor.icons';

@Component({
  selector: 'tx-diagram-editor-styles',
  template: '',
  styleUrl: './editor.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramEditorStyles {
  private readonly editorTheme = injectTokens(EDITOR_THEME);
}
