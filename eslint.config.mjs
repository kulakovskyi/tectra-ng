import nx from '@nx/eslint-plugin';

const DEPENDENCY_RULES = [
  { sourceTag: 'pkg:tokens', onlyDependOnLibsWithTags: [] },
  { sourceTag: 'pkg:themes', onlyDependOnLibsWithTags: ['pkg:tokens'] },
  { sourceTag: 'pkg:icons', onlyDependOnLibsWithTags: [] },
  { sourceTag: 'pkg:brand-icons', onlyDependOnLibsWithTags: ['pkg:icons'] },
  { sourceTag: 'pkg:flags', onlyDependOnLibsWithTags: [] },
  { sourceTag: 'pkg:qr', onlyDependOnLibsWithTags: [] },
  { sourceTag: 'pkg:core', onlyDependOnLibsWithTags: ['pkg:themes', 'pkg:tokens'] },
  { sourceTag: 'pkg:ui', onlyDependOnLibsWithTags: ['pkg:core', 'pkg:icons', 'pkg:themes', 'pkg:tokens'] },
  { sourceTag: 'pkg:editor', onlyDependOnLibsWithTags: ['pkg:ui', 'pkg:core', 'pkg:icons', 'pkg:themes', 'pkg:tokens'] },
  { sourceTag: 'pkg:code-editor', onlyDependOnLibsWithTags: ['pkg:ui', 'pkg:core', 'pkg:icons', 'pkg:themes', 'pkg:tokens'] },
  { sourceTag: 'pkg:diagram', onlyDependOnLibsWithTags: ['pkg:ui', 'pkg:core', 'pkg:icons', 'pkg:themes', 'pkg:tokens'] },
  { sourceTag: 'pkg:charts', onlyDependOnLibsWithTags: ['pkg:ui', 'pkg:core', 'pkg:icons', 'pkg:themes', 'pkg:tokens'] },
  { sourceTag: 'pkg:utils', onlyDependOnLibsWithTags: ['pkg:ui', 'pkg:core', 'pkg:icons', 'pkg:themes', 'pkg:tokens'] },
  { sourceTag: 'pkg:blocks', onlyDependOnLibsWithTags: ['pkg:utils', 'pkg:code-editor', 'pkg:ui', 'pkg:core', 'pkg:icons', 'pkg:themes', 'pkg:tokens', 'pkg:qr'] },
  { sourceTag: 'pkg:umbrella', onlyDependOnLibsWithTags: ['pkg:themes', 'pkg:tokens'] },
  { sourceTag: 'type:app', onlyDependOnLibsWithTags: ['*'] },
  { sourceTag: 'type:e2e', onlyDependOnLibsWithTags: ['*'] },
];

export default [
  {
    ignores: ['**/dist', '**/coverage', '**/node_modules', '**/.nx', '**/.angular', 'apps/docs/src/generated', 'test-results', 'playwright-report', '.wrangler'],
  },
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  {
    files: ['**/*.ts', '**/*.mjs'],
    rules: {
      '@nx/enforce-module-boundaries': ['error', { enforceBuildableLibDependency: true, allow: [], depConstraints: DEPENDENCY_RULES }],
    },
  },
  ...nx.configs['flat/angular'],
  ...nx.configs['flat/angular-template'],
  {
    files: ['packages/**/*.ts'],
    rules: {
      '@angular-eslint/component-selector': ['error', { type: ['element', 'attribute'], prefix: 'tx', style: 'kebab-case' }],
      '@angular-eslint/directive-selector': ['error', { type: 'attribute', prefix: 'tx', style: 'camelCase' }],
      '@angular-eslint/prefer-on-push-component-change-detection': 'error',
      '@angular-eslint/prefer-signals': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['packages/diagram/model/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: ['@angular/*', '@tectra-ng/*', 'rxjs', 'rxjs/*'], message: 'diagram/model runs without Angular: on the server, in workers and in export.' }] }],
      'no-restricted-globals': ['error', 'window', 'document', 'navigator', 'requestAnimationFrame', 'ResizeObserver'],
    },
  },
  {
    files: ['packages/diagram/layout-engine/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: '^(@angular/|rxjs|@tectra-ng/(?!diagram/model$))', message: 'The layout engine runs without Angular: on the server and in workers.' }] }],
      'no-restricted-globals': ['error', 'window', 'document', 'navigator', 'requestAnimationFrame', 'ResizeObserver'],
    },
  },
  {
    files: ['packages/themes/src/components/*.ts'],
    rules: {
      '@typescript-eslint/no-empty-object-type': ['error', { allowInterfaces: 'with-single-extends' }],
      '@typescript-eslint/no-empty-interface': ['error', { allowSingleExtends: true }],
    },
  },
  {
    files: ['apps/**/*.ts'],
    rules: {
      '@angular-eslint/component-selector': 'off',
      '@angular-eslint/prefer-on-push-component-change-detection': 'error',
    },
  },
  {
    files: ['**/*.spec.ts', 'e2e/**/*.ts'],
    rules: {
      '@angular-eslint/component-selector': 'off',
      '@angular-eslint/directive-selector': 'off',
    },
  },
  {
    files: ['e2e/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.property.name='viewportSize']",
          message: 'The scrollbar can take part of the window (0px on macOS, ~10px on Linux / Windows). Measure against layoutViewport(page) from ./helpers.',
        },
        {
          selector: "MemberExpression[property.name=/^inner(Width|Height)$/]",
          message: 'innerWidth / innerHeight include the scrollbar. Use document.documentElement.clientWidth / clientHeight or layoutViewport(page) from ./helpers.',
        },
      ],
    },
  },
  {
    files: ['**/*.html'],
    rules: {
      '@angular-eslint/template/prefer-control-flow': 'error',
      '@angular-eslint/template/prefer-self-closing-tags': 'error',
      '@angular-eslint/template/elements-content': ['error', { allowList: ['aria-label', 'aria-labelledby', 'label', 'title', 'innerHTML', 'innerText', 'txTooltip', 'txPasswordGenerate', 'txDiagramPort'] }],
    },
  },
];
