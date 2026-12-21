import { DOC_COMPONENTS } from '../../generated/registry';
import { DocPageMeta } from '../types/seo.interface';

export const SITE_URL = 'https://tectra-ng.com';
export const SITE_NAME = 'tectra';
export const SITE_IMAGE = { path: '/images/social-preview.png', width: 1200, height: 630 };
export const REPOSITORY_URL = 'https://github.com/kulakovskyi/tectra-ng';
export const DESCRIPTION_LENGTH = 160;

export const PAGE_META: Record<string, DocPageMeta> = {
  '/': {
    name: 'tectra',
    title: 'tectra — Angular UI kit that feels finished',
    description: `Angular UI kit on signals: ${DOC_COMPONENTS.length} components and ready page blocks, design tokens, light and dark themes, icons, a rich text editor and QR codes — open source.`,
  },
  '/docs': {
    name: 'Introduction',
    title: 'tectra — Angular UI component library on signals',
    description: `Open-source Angular UI kit: ${DOC_COMPONENTS.length} standalone components on signals — table, datepicker, select, dialog, editor — with design tokens, dark mode and icons.`,
  },
  '/getting-started': {
    name: 'Installation',
    title: 'Installation — tectra Angular UI kit',
    description: 'Add tectra to an Angular app: install the npm package, call provideTectra, pick a theme and import standalone components one by one.',
  },
  '/theming': {
    name: 'Theming',
    title: 'Theming and design tokens — tectra Angular UI kit',
    description: 'Theme Angular components with design tokens as CSS variables: light and dark mode, primary and surface colours, theme styles, presets and per-component dt.',
  },
  '/icons': {
    name: 'Icons',
    title: 'Angular icon set — tectra',
    description: 'Search and copy SVG icons for Angular with the TxIcon component, plus brand logos and country flags loaded on demand.',
  },
  '/core/overlay': {
    name: 'Overlay',
    title: 'Angular overlay: popups, menus and panels — tectra',
    description: 'TxOverlay opens a template or component next to any element: 12 placements with flip, enter and leave motion, scroll strategies, focus return and sticky header insets.',
  },
  '/diagram': {
    name: 'Diagram',
    title: 'Angular diagram editor: BPMN, UML, flowcharts and org charts — tectra',
    description: 'Angular diagram library, no dependencies: node templates, ports, routed links, undo, swimlanes, 11 layouts, SVG and PNG export, BPMN XML, UML and ER.',
  },
  '/utilities': {
    name: 'Utilities',
    title: 'Angular utilities: pipes, directives, validators and helpers — tectra',
    description: 'Angular pipes, directives and helpers on signals: dates, money, plurals, validators, filter state in the URL, HTTP, polling, a shared clock and the clipboard.',
  },
  '/blocks': {
    name: 'Blocks',
    title: 'Angular page blocks: layouts, command palette, kanban — tectra',
    description: 'Ready Angular page blocks: app and console layouts, headers, a command palette, filters, a wizard, a kanban board, empty states and theme switchers.',
  },
  '/qr': {
    name: 'QR codes',
    title: 'Angular QR code generator with logos and styles — tectra',
    description: 'QR codes for Angular and plain TypeScript with no dependency: the full standard, shaped dots and eyes, colours, gradients, a logo, PNG and SVG.',
  },
  '/code-editor': {
    name: 'Code editor',
    title: 'Angular code editor, diff and syntax highlight — tectra',
    description: 'An Angular code editor for HTML, CSS, TypeScript, JSON and Markdown: token colours, search and replace, a diff view and server-rendered highlight.',
  },
  '/editor': {
    name: 'Text editor',
    title: 'Angular rich text editor: tables, mentions, AI actions — tectra',
    description: 'A rich text editor for Angular forms: toolbars, tables, callouts, images, mentions, a slash menu, drafts and AI actions; writes clean HTML or Quill markup.',
  },
  '/charts': {
    name: 'Charts',
    title: 'Angular charts without a chart library: 23 SVG charts — tectra',
    description: 'Angular charts on signals, no dependencies: line, column, pie, candlestick, heatmap, sankey, Gantt and more — server rendered, themed by tokens, accessible.',
  },
  '/components': {
    name: 'Components',
    title: `Angular components: ${DOC_COMPONENTS.length} UI components on signals — tectra`,
    description: `All ${DOC_COMPONENTS.length} Angular components of the tectra UI kit: forms, data table, charts, dialogs, menus, page blocks and utilities — standalone, on signals, themable and accessible.`,
  },
  '/core/locale': {
    name: 'Locale',
    title: 'Locale and i18n for Angular components — tectra',
    description: 'Translate tectra components and format numbers and dates with TxLocaleService: built-in locales, runtime switching and Intl formatting.',
  },
};

const continueSentence = (text: string): string => {
  const word = text.split(' ')[0];
  return /^[A-Z]/.test(word) && word.slice(1) === word.slice(1).toLowerCase() ? text[0].toLowerCase() + text.slice(1) : text;
};

export const componentMeta = (title: string, summary: string): DocPageMeta => ({
  name: title,
  title: `Angular ${title} component — tectra UI kit`,
  description: `Angular ${title} component: ${continueSentence(summary)}`,
});
