import { TxIconName } from '@tectra-ng/icons';
import { DOC_COMPONENTS } from '../../generated/registry';
import { DocNavSection } from '../types/navigation.interface';
import { DOC_MODULES, MODULE_PAGES } from './modules.data';

export const CATEGORY_ICONS: Record<string, TxIconName> = {
  Actions: 'bolt',
  Blocks: 'objects-column',
  Charts: 'chart-line',
  Code: 'code',
  Data: 'table',
  Diagram: 'sitemap',
  Display: 'eye',
  Feedback: 'comment',
  Form: 'pencil',
  Layout: 'th-large',
  Media: 'image',
  Navigation: 'bars',
  Overlay: 'window-maximize',
  Utilities: 'wrench',
};

const components = DOC_COMPONENTS.filter((component) => !MODULE_PAGES.has(component.name));
const categories = [...new Set(components.map((component) => component.category))].sort();

export const DOC_NAVIGATION: DocNavSection[] = [
  {
    groups: [
      {
        title: 'Get started',
        icon: 'compass',
        links: [
          { label: 'Introduction', path: '/docs' },
          { label: 'Installation', path: '/getting-started' },
          { label: 'All components', path: '/components' },
          { label: 'Theming', path: '/theming' },
          { label: 'Icons', path: '/icons' },
        ],
      },
      {
        title: 'Core',
        icon: 'cog',
        links: [
          { label: 'Overlay', path: '/core/overlay' },
          { label: 'Locale', path: '/core/locale' },
        ],
      },
      {
        title: 'Modules',
        icon: 'th-large',
        links: DOC_MODULES.map((module) => ({ label: module.title, path: module.path })),
      },
    ],
  },
  {
    title: 'Components',
    groups: categories.map((category) => ({
      title: category,
      icon: CATEGORY_ICONS[category] ?? 'box',
      links: components.filter((component) => component.category === category).map((component) => ({
        label: component.title,
        path: `/components/${component.name}`,
      })),
    })),
  },
];
