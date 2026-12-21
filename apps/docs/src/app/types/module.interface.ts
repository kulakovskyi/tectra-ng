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
  | 'a11y';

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
  category: string;
  tagline: string;
  lead: string;
  showcase: { page: string; text: string };
  groups: DocModuleGroup[];
  sections: DocModuleSection[];
  quickStart: { install: string; code: string; next: { label: string; page: string }[] };
}
