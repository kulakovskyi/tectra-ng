import { TxIconName } from '@tectra-ng/icons';

export type DocModuleArt =
  | 'canvas'
  | 'ports'
  | 'routing'
  | 'swimlanes'
  | 'palette'
  | 'editor'
  | 'data'
  | 'virtual'
  | 'layouts'
  | 'export'
  | 'bpmn'
  | 'uml'
  | 'er'
  | 'sequence'
  | 'activity'
  | 'a11y'
  | 'chart-line'
  | 'chart-pie'
  | 'chart-candles'
  | 'chart-heatmap'
  | 'chart-sankey'
  | 'chart-axes'
  | 'chart-legend'
  | 'chart-annotations'
  | 'chart-zoom'
  | 'chart-tokens'
  | 'chart-live'
  | 'editor-toolbar'
  | 'editor-slash'
  | 'editor-blocks'
  | 'editor-mentions'
  | 'editor-forms'
  | 'editor-formats'
  | 'editor-content'
  | 'editor-ai'
  | 'code-editing'
  | 'code-languages'
  | 'code-search'
  | 'code-diff'
  | 'code-highlight'
  | 'code-theme'
  | 'util-format'
  | 'util-forms'
  | 'util-state'
  | 'util-browser'
  | 'util-time'
  | 'block-layout'
  | 'block-actions'
  | 'block-content'
  | 'block-prefs'
  | 'block-effects'
  | 'qr-code'
  | 'qr-styles'
  | 'qr-logo'
  | 'qr-engine';

export interface DocModuleGroup {
  title: string;
  icon: TxIconName;
  pages: string[];
}

export interface DocModuleCard {
  tag: string;
  title: string;
  text: string;
  art: DocModuleArt;
  page: string;
}

export interface DocModuleSection {
  id: string;
  eyebrow: string;
  title: string;
  text: string;
  cards: DocModuleCard[];
}

export interface DocModule {
  id: string;
  title: string;
  path: string;
  icon: TxIconName;
  packageName: string;
  tagline: string;
  lead: string;
  showcase: { page: string; text: string; demos?: { page: string; example: string }[] };
  groups: DocModuleGroup[];
  sections: DocModuleSection[];
  quickStart: {
    title: string;
    install: string;
    installText: string;
    codeTitle: string;
    codeText: string;
    codeLabel: string;
    code: string;
    next: { label: string; page: string }[];
  };
}
