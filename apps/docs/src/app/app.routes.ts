import { isDevMode } from '@angular/core';
import { Routes } from '@angular/router';
import { DOC_MODULES } from './data/modules.data';
import { docResolver } from './doc-ui/doc.resolver';

export const routes: Routes = [
  { path: '', pathMatch: 'full', loadComponent: () => import('./landing/landing.page') },
  {
    path: '',
    loadComponent: () => import('./layout/docs-layout').then((m) => m.DocsLayout),
    children: [
      { path: 'docs', loadComponent: () => import('./pages/home/home.page') },
      { path: 'getting-started', loadComponent: () => import('./pages/getting-started/getting-started.page') },
      { path: 'theming', loadComponent: () => import('./pages/theming/theming.page') },
      { path: 'icons', loadComponent: () => import('./pages/icons/icons.page') },
      { path: 'core/overlay', loadComponent: () => import('./pages/core-overlay/core-overlay.page') },
      { path: 'core/locale', loadComponent: () => import('./pages/core-locale/core-locale.page') },
      { path: 'components', loadComponent: () => import('./pages/category/category.page') },
      { path: 'categories/:category', loadComponent: () => import('./pages/category/category.page') },
      ...DOC_MODULES.map((module) => ({ path: module.path.slice(1), loadComponent: () => import('./pages/module/module.page'), data: { module: module.id } })),
      {
        path: 'components/:name',
        loadComponent: () => import('./pages/component-doc/component-doc.page'),
        resolve: { doc: docResolver },
      },
    ],
  },
  ...(isDevMode() ? [{ path: 'studio/:scene', loadComponent: () => import('./studio/studio.page') }] : []),
  { path: '**', redirectTo: '' },
];
