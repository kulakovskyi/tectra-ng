import { DOC_COMPONENTS } from '../../generated/registry';
import { DocModule } from '../types/module.interface';
import { DocNavGroup } from '../types/navigation.interface';

const DIAGRAM_QUICK_START = `import { Component } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';

@Component({
  selector: 'app-flow',
  imports: [TxDiagram, TxDiagramViewport],
  template: \`
    <tx-diagram [value]="flow">
      <tx-diagram-viewport label="Order flow" autoFit style="height: 24rem" />
    </tx-diagram>
  \`,
})
export class Flow {
  readonly flow: DiagramModelInput = {
    nodes: [
      { id: 'order', type: 'rectangle', bounds: { x: 0, y: 0, width: 140, height: 56 } },
      { id: 'ship', type: 'rectangle', bounds: { x: 240, y: 0, width: 140, height: 56 } },
    ],
    connectors: [
      {
        id: 'next',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'order' },
        target: { kind: 'node', nodeId: 'ship' },
      },
    ],
  };
}`;

const CHARTS_QUICK_START = `import { Component } from '@angular/core';
import { TxChartSeries } from '@tectra-ng/charts/core';
import { TxLineChart } from '@tectra-ng/charts/line';

@Component({
  selector: 'app-visits',
  imports: [TxLineChart],
  template: \`
    <tx-line-chart
      [series]="series"
      [categories]="months"
      curve="smooth"
      area
      ariaLabel="Visits by month"
    />
  \`,
})
export class Visits {
  readonly months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
  readonly series: TxChartSeries[] = [{ name: 'Visits', data: [820, 932, 901, 1290, 1330, 1520] }];
}`;

const EDITOR_QUICK_START = `import { Component } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { TxEditor } from '@tectra-ng/editor';

@Component({
  selector: 'app-task',
  imports: [ReactiveFormsModule, TxEditor],
  template: \`
    <tx-editor
      [formControl]="description"
      toolbar="compact"
      placeholder="Describe the task"
      height="220px"
    />
  \`,
})
export class Task {
  readonly description = new FormControl('', { nonNullable: true, validators: Validators.required });
}`;

const CODE_QUICK_START = `import { Component, signal } from '@angular/core';
import { TxCodeEditor } from '@tectra-ng/code-editor';

@Component({
  selector: 'app-config',
  imports: [TxCodeEditor],
  template: \`
    <tx-code-editor
      language="json"
      [(value)]="config"
      height="320px"
      lineNumbers
      search
      ariaLabel="Config"
    />
  \`,
})
export class Config {
  readonly config = signal('{\\n  "replicas": 3\\n}');
}`;

export const DOC_MODULES: DocModule[] = [
  {
    id: 'diagram',
    title: 'Diagram',
    path: '/diagram',
    icon: 'sitemap',
    packageName: '@tectra-ng/diagram',
    tagline: 'Diagrams that people edit, not pictures they look at.',
    lead: 'A diagram editor for Angular: nodes with your own templates, ports, four kinds of connectors with obstacle routing, full editing with undo, pages, layers and swimlanes, eleven automatic layouts, SVG, PNG and print, and five notations — BPMN with XML, UML class, sequence, activity and ER. No dependencies, rendered on the server.',
    showcase: { page: 'diagram-showcase', text: 'Eight applications built on the same canvas. Every one is an ordinary example — open its code from the showcase page.' },
    groups: [
      { title: 'Get started', icon: 'compass', pages: ['diagram', 'diagram-model', 'diagram-performance'] },
      { title: 'See it work', icon: 'play', pages: ['diagram-showcase', 'diagram-examples'] },
      { title: 'Build an editor', icon: 'pencil', pages: ['diagram-editor', 'diagram-palette'] },
      { title: 'Layout and output', icon: 'sitemap', pages: ['diagram-layout', 'diagram-export'] },
      { title: 'Notations', icon: 'share-alt', pages: ['diagram-bpmn', 'diagram-activity', 'diagram-uml', 'diagram-sequence', 'diagram-er'] },
    ],
    sections: [
      {
        id: 'canvas',
        eyebrow: 'Canvas',
        title: 'Your components on a canvas that stays fast.',
        text: 'Nodes are Angular templates or components. Connectors are SVG paths the canvas works out for you, and the page renders on the server exactly as it does in the browser.',
        cards: [
          { tag: 'Nodes', title: 'Templates, shapes and symbols', text: 'Cards with buttons and fields, built-in shapes, or symbols from a registry — all on the same canvas, with labels inside or around them.', art: 'canvas', page: 'diagram' },
          { tag: 'Ports', title: 'Ports, rules and connections', text: 'Fixed or dynamic ports, connection types, capacity and direction rules, and an approval step where the app accepts or rejects a link.', art: 'ports', page: 'diagram' },
          { tag: 'Routing', title: 'Lines that go around things', text: 'Straight, polyline, orthogonal and curved connectors. Orthogonal lines route around nodes, share buses in org charts and bridge where they cross.', art: 'routing', page: 'diagram' },
          { tag: 'Scale', title: 'Ten thousand nodes', text: 'Only what is visible is rendered; the rest waits in a spatial index. Pan, zoom and select stay smooth on large drawings.', art: 'virtual', page: 'diagram-performance' },
        ],
      },
      {
        id: 'editing',
        eyebrow: 'Editing',
        title: 'Everything a diagram editor needs, already wired.',
        text: 'Move, resize, rotate, snap, draw, connect, copy and undo — through the mouse, touch or the keyboard alone. One transaction is one undo step, and the app can approve every change.',
        cards: [
          { tag: 'Editor parts', title: 'A full editor in a few lines', text: 'Shell, tools, inspector, pages, layers, explorer, overview, context menu and persistence — made of kit components.', art: 'editor', page: 'diagram-editor' },
          { tag: 'Palette', title: 'Six libraries of symbols', text: 'Basic shapes, flowchart, network, electrical, process and workflow symbols; drag them in or save a selection as your own.', art: 'palette', page: 'diagram-palette' },
          { tag: 'Structure', title: 'Containers, pages and swimlanes', text: 'Groups that fit their content, nested containers, pools with lanes and phases, layers you can hide and lock, pages linked to each other.', art: 'swimlanes', page: 'diagram' },
          { tag: 'Data', title: 'Your records, your store', text: 'Bind records to nodes and links, keep the model in your own store, save and load JSON with migrations, and sync snapshots from a server.', art: 'data', page: 'diagram-model' },
        ],
      },
      {
        id: 'output',
        eyebrow: 'Layout and output',
        title: 'Arrange it, then take it with you.',
        text: 'Eleven automatic layouts run in the page or in a worker. Exports are drawn from the model or captured from the canvas, in light or dark.',
        cards: [
          { tag: 'Layouts', title: 'Trees, layers, forces and more', text: 'Layered, tree, mind map, radial, force, bracket, family tree, grid, timeline, spiral and Venn — one undo step each.', art: 'layouts', page: 'diagram-layout' },
          { tag: 'Export', title: 'SVG, PNG, JPEG and print', text: 'A detached SVG without a browser, a capture of what you see, raster images at any scale, and print on A4 or Letter.', art: 'export', page: 'diagram-export' },
          { tag: 'Accessibility', title: 'Keyboard, screen readers, high contrast', text: 'Every gesture has a keyboard way, nodes and links are named for screen readers, and forced colours keep the drawing readable.', art: 'a11y', page: 'diagram' },
        ],
      },
      {
        id: 'notations',
        eyebrow: 'Notations',
        title: 'Five notations with their rules built in.',
        text: 'Each notation checks its own rules on every change, has an inspector for its fields, and draws its glyphs into the node so every export shows them.',
        cards: [
          { tag: 'BPMN 2.0', title: 'Processes with XML in and out', text: 'Tasks, events, gateways, pools and lanes, boundary events and data — read and written as BPMN XML.', art: 'bpmn', page: 'diagram-bpmn' },
          { tag: 'UML', title: 'Class models', text: 'Classes, interfaces and enums with attributes and operations, and every kind of relationship.', art: 'uml', page: 'diagram-uml' },
          { tag: 'Sequence', title: 'Messages over time', text: 'Participants, lifelines, activations, fragments and messages that lay themselves out.', art: 'sequence', page: 'diagram-sequence' },
          { tag: 'Activity', title: 'Flows of work', text: 'Actions, decisions, forks and joins, object flows, pins and exception handlers.', art: 'activity', page: 'diagram-activity' },
          { tag: 'ER', title: 'Data models', text: 'Entities with typed fields, keys on every row, and crow’s-foot relationships from field to field.', art: 'er', page: 'diagram-er' },
        ],
      },
    ],
    quickStart: {
      title: 'A canvas on the page in two steps.',
      install: 'npm install @tectra-ng/diagram',
      installText: 'Its own package, no other dependencies. Components, tokens and icons come from the kit you already use.',
      codeTitle: 'Put a diagram on a page',
      codeText: 'Pass a model, add a viewport, and the canvas fits it into view. Every edit can be undone from the start.',
      codeLabel: 'flow.ts',
      code: DIAGRAM_QUICK_START,
      next: [
        { label: 'Canvas and connectors', page: 'diagram' },
        { label: 'Model and store', page: 'diagram-model' },
        { label: 'Editor parts', page: 'diagram-editor' },
      ],
    },
  },

  {
    id: 'charts',
    title: 'Charts',
    path: '/charts',
    icon: 'chart-line',
    packageName: '@tectra-ng/charts',
    tagline: 'Twenty-three charts, drawn by the kit itself.',
    lead: 'SVG and HTML charts for Angular without a chart library: lines, columns, combos, pies, gauges, funnels, candles, heatmaps, treemaps, sankeys, Gantt and org charts. They render on the server, take every colour from the design tokens, share one legend, tooltip and locale, and read out to screen readers.',
    showcase: { page: 'charts-showcase', text: 'Eight dashboard panels built from the charts. Every one is an ordinary example — open its code from the showcase page.' },
    groups: [
      { title: 'See it work', icon: 'play', pages: ['charts-showcase'] },
      { title: 'Trends', icon: 'chart-line', pages: ['line-chart', 'column-chart', 'combo-chart', 'range-area-chart', 'waterfall-chart'] },
      { title: 'Shares', icon: 'chart-pie', pages: ['pie-chart', 'radial-bar', 'gauge', 'funnel-chart', 'segmented-bar', 'bar-list', 'bullet-chart'] },
      { title: 'Spread and finance', icon: 'chart-scatter', pages: ['scatter-chart', 'boxplot-chart', 'candlestick-chart', 'rank-chart', 'radar-chart'] },
      { title: 'Density', icon: 'th-large', pages: ['heatmap', 'treemap', 'sunburst-chart'] },
      { title: 'Flows and plans', icon: 'sitemap', pages: ['sankey-chart', 'gantt-chart', 'org-chart'] },
    ],
    sections: [
      {
        id: 'types',
        eyebrow: 'Chart types',
        title: 'A chart for every question your data asks.',
        text: 'Trends and comparisons, parts of a whole, spread and prices, density and hierarchy, flows and plans — each a small entry point, so an app ships only the charts it imports.',
        cards: [
          { tag: 'Trends', title: 'Lines, columns and combos', text: 'Smooth, straight or stepped lines, areas, stacked and 100% columns, bars, waterfalls and two value axes in one plot.', art: 'chart-line', page: 'line-chart' },
          { tag: 'Shares', title: 'Pies, rings and gauges', text: 'Pie, donut and half donut, progress rings, gauges with bands, funnels, segmented bars and top-N lists.', art: 'chart-pie', page: 'pie-chart' },
          { tag: 'Finance', title: 'Candles, spread and rank', text: 'Candles and OHLC with volume, box plots, scatter and bubbles with trend lines, ranks over time and radar.', art: 'chart-candles', page: 'candlestick-chart' },
          { tag: 'Density', title: 'Heatmaps and treemaps', text: 'Calendar and grid heatmaps with value scales, squarified treemaps and sunbursts you zoom into.', art: 'chart-heatmap', page: 'heatmap' },
          { tag: 'Flows', title: 'Sankey, Gantt and org charts', text: 'Flows as wide as their value, tasks on a calendar with dependencies, and trees of cards with search and a minimap.', art: 'chart-sankey', page: 'sankey-chart' },
        ],
      },
      {
        id: 'parts',
        eyebrow: 'Shared parts',
        title: 'Learn one chart, know them all.',
        text: 'Axes, formats, the legend, the tooltip and annotations work the same way on every chart, and every one of them takes your own template.',
        cards: [
          { tag: 'Axes', title: 'Category, value and time', text: 'Ticks that fit, compact, percent and currency formats, a time axis that picks days, months or years, and a second value axis.', art: 'chart-axes', page: 'line-chart' },
          { tag: 'Legend and tooltip', title: 'Toggle, read, template', text: 'Legends in four looks that hide and show series, and a tooltip that follows the pointer or the keyboard — with your own template.', art: 'chart-legend', page: 'line-chart' },
          { tag: 'Annotations', title: 'Mark what matters', text: 'Lines, bands and points with labels in a tone: a goal, a campaign, a release — on the plot, under the series.', art: 'chart-annotations', page: 'line-chart' },
          { tag: 'Zoom', title: 'Zoom, pan and overview', text: 'Ctrl and the wheel, a pinch or a drag zooms along x; an overview strip under the chart moves the visible window.', art: 'chart-zoom', page: 'line-chart' },
        ],
      },
      {
        id: 'apps',
        eyebrow: 'Built for apps',
        title: 'Ready for real dashboards.',
        text: 'Server rendering, themes, live data, downloads and accessibility are part of every chart, not extras.',
        cards: [
          { tag: 'Theming', title: 'Tokens, dark mode, dt', text: 'Every colour, font and size is a design token, so themes and dark mode just work; tune one chart with dt.', art: 'chart-tokens', page: 'line-chart' },
          { tag: 'Live', title: 'Live data and large series', text: 'Series update in place with smooth motion; long series are thinned so thousands of points stay fast.', art: 'chart-live', page: 'line-chart' },
          { tag: 'Download', title: 'SVG, PNG and CSV', text: 'A chart menu downloads the picture or the data, named after the chart.', art: 'export', page: 'column-chart' },
          { tag: 'Accessibility', title: 'Keyboard and screen readers', text: 'A spoken summary, arrow keys through the values, and the tooltip on focus.', art: 'a11y', page: 'line-chart' },
        ],
      },
    ],
    quickStart: {
      title: 'A chart on the page in two steps.',
      install: 'npm install @tectra-ng/charts',
      installText: 'One entry point per chart, no chart library underneath. It is part of tectra-ng too.',
      codeTitle: 'Put a chart on a page',
      codeText: 'Pass series and categories; the chart sizes itself, follows the theme and reads out to screen readers.',
      codeLabel: 'visits.ts',
      code: CHARTS_QUICK_START,
      next: [
        { label: 'Line chart', page: 'line-chart' },
        { label: 'Column chart', page: 'column-chart' },
        { label: 'Showcase', page: 'charts-showcase' },
      ],
    },
  },

  {
    id: 'editor',
    title: 'Text editor',
    path: '/editor',
    icon: 'pencil',
    packageName: '@tectra-ng/editor',
    tagline: 'A rich text editor that writes clean HTML.',
    lead: 'A rich text editor for descriptions, comments and reports: toolbar presets or your own tools, headings, lists and checklists, tables, callouts, images, links, mentions, emoji, a slash menu and a menu over the selection, drafts, AI actions and a full view. It writes clean HTML or Quill 2 markup, reads both, and works as a form control.',
    showcase: { page: 'editor-showcase', text: 'Six places where people write, built on the same editor. Every one is an ordinary example — open its code from the showcase page.' },
    groups: [
      { title: 'See it work', icon: 'play', pages: ['editor-showcase'] },
      { title: 'Editor', icon: 'pencil', pages: ['editor', 'editor-content'] },
    ],
    sections: [
      {
        id: 'writing',
        eyebrow: 'Writing',
        title: 'Everything people expect from a text box.',
        text: 'Formatting through the toolbar, Markdown shortcuts or menus that appear where the cursor is — and blocks that go beyond paragraphs.',
        cards: [
          { tag: 'Toolbar', title: 'Presets or your own tools', text: 'Full, compact or minimal toolbars, or your own groups of thirty tools: styles, sizes, colours, lists, alignment and more.', art: 'editor-toolbar', page: 'editor' },
          { tag: 'Menus', title: 'Slash and selection menus', text: 'Type / for any block, select text for the format menu, and Markdown shortcuts such as # or - turn into blocks as you type.', art: 'editor-slash', page: 'editor' },
          { tag: 'Blocks', title: 'Tables, callouts and images', text: 'Tables with header rows and resizable columns, callouts in four tones, images by upload or paste, code blocks and quotes.', art: 'editor-blocks', page: 'editor' },
          { tag: 'People', title: 'Mentions and emoji', text: 'Type @ for a list of people from your own search, : and two letters for emoji, and typography that turns -- into a dash.', art: 'editor-mentions', page: 'editor' },
        ],
      },
      {
        id: 'apps',
        eyebrow: 'In your app',
        title: 'Built into forms, pages and stores.',
        text: 'The editor is a form control with validation, writes the markup your backend already has, and shows saved text without loading the engine.',
        cards: [
          { tag: 'Forms', title: 'A form control', text: 'formControl, ngModel and signal forms, required and length checks, a character counter and drafts kept in the browser.', art: 'editor-forms', page: 'editor' },
          { tag: 'Formats', title: 'Clean HTML or Quill', text: 'It writes clean HTML or Quill 2 markup and reads both, so text saved by Quill opens as it was.', art: 'editor-formats', page: 'editor' },
          { tag: 'Renderer', title: 'Show text without the editor', text: 'tx-editor-content renders saved text with the same styles, on the server too, without the editing engine.', art: 'editor-content', page: 'editor-content' },
          { tag: 'AI', title: 'Actions on the selection', text: 'Your actions in the selection menu; answers stream into the text and Keep or Undo decide.', art: 'editor-ai', page: 'editor' },
        ],
      },
    ],
    quickStart: {
      title: 'An editor in a form in two steps.',
      install: 'npm install @tectra-ng/editor',
      installText: 'Its own package: tectra-ng does not include it, so apps without an editor do not carry the engine.',
      codeTitle: 'Bind it to a form control',
      codeText: 'It validates with the rest of the form and writes clean HTML into the control.',
      codeLabel: 'task.ts',
      code: EDITOR_QUICK_START,
      next: [
        { label: 'Editor', page: 'editor' },
        { label: 'Content renderer', page: 'editor-content' },
        { label: 'Showcase', page: 'editor-showcase' },
      ],
    },
  },

  {
    id: 'code-editor',
    title: 'Code editor',
    path: '/code-editor',
    icon: 'code',
    packageName: '@tectra-ng/code-editor',
    tagline: 'Write, review and show code in the kit’s own colours.',
    lead: 'A code editor for HTML, CSS, JavaScript, TypeScript, JSON and Markdown with syntax colours from the design tokens, line numbers, smart indents, auto-closed brackets and tags, search and replace, and form support — plus a diff view and a static highlight that renders on the server without the engine.',
    showcase: { page: 'code-editor-showcase', text: 'Six places where code is written and read, built on the same editor. Every one is an ordinary example — open its code from the showcase page.' },
    groups: [
      { title: 'See it work', icon: 'play', pages: ['code-editor-showcase'] },
      { title: 'Code', icon: 'code', pages: ['code-editor', 'code-diff', 'code-highlight'] },
    ],
    sections: [
      {
        id: 'writing',
        eyebrow: 'Writing code',
        title: 'Feels like the editor you already use.',
        text: 'The keys people expect, six languages with their own tokenizers, and search that knows about whole words and regular expressions.',
        cards: [
          { tag: 'Editing', title: 'Smart indents and brackets', text: 'New lines keep the indent, brackets and tags close themselves, Ctrl/⌘+/ comments lines, and Tab indents a selection.', art: 'code-editing', page: 'code-editor' },
          { tag: 'Languages', title: 'Six languages, one look', text: 'HTML, CSS, JavaScript, TypeScript, JSON and Markdown, coloured by the kit’s own tokenizers.', art: 'code-languages', page: 'code-editor' },
          { tag: 'Search', title: 'Find and replace', text: 'Ctrl/⌘+F opens search with case, whole word and regular expressions; replace one match or all of them.', art: 'code-search', page: 'code-editor' },
          { tag: 'Forms', title: 'A form control', text: 'formControl and ngModel, disabled and invalid states, and read-only mode that keeps selection and copy.', art: 'editor-forms', page: 'code-editor' },
        ],
      },
      {
        id: 'reading',
        eyebrow: 'Reading code',
        title: 'Reviews and snippets without the engine.',
        text: 'Compare two versions, show code on a page that renders on the server, and paint it all with the same tokens.',
        cards: [
          { tag: 'Diff', title: 'Inline or side by side', text: 'Added and removed lines with the changed characters inside them; scroll to the first change, edit the new side.', art: 'code-diff', page: 'code-diff' },
          { tag: 'Highlight', title: 'Static, on the server', text: 'tx-code-highlight shows read-only code with the same colours, rendered on the server and without the editing engine.', art: 'code-highlight', page: 'code-highlight' },
          { tag: 'Theming', title: 'Syntax colours are tokens', text: 'Keywords, strings, types and comments are design tokens, in light and dark; change them in a preset or per editor.', art: 'code-theme', page: 'code-editor' },
          { tag: 'Accessibility', title: 'Keyboard first', text: 'A named text area, Escape then Tab to leave the editor, and search that reads its results out.', art: 'a11y', page: 'code-editor' },
        ],
      },
    ],
    quickStart: {
      title: 'A code editor on the page in two steps.',
      install: 'npm install @tectra-ng/code-editor',
      installText: 'Its own package on the CodeMirror core; tectra-ng does not include it, so apps without code do not carry the engine.',
      codeTitle: 'Bind it to a signal',
      codeText: 'Two-way value, a language and a height — line numbers and search are one attribute each.',
      codeLabel: 'config.ts',
      code: CODE_QUICK_START,
      next: [
        { label: 'Code editor', page: 'code-editor' },
        { label: 'Code diff', page: 'code-diff' },
        { label: 'Showcase', page: 'code-editor-showcase' },
      ],
    },
  },
];

export const MODULE_PAGES = new Set(DOC_MODULES.flatMap((module) => module.groups.flatMap((group) => group.pages)));

export function pageTitle(name: string): string {
  return DOC_COMPONENTS.find((component) => component.name === name)?.title ?? name;
}

export function modulePagePath(name: string): string {
  return `/components/${name}`;
}

export function moduleForPath(path: string): DocModule | null {
  return (
    DOC_MODULES.find((module) => path === module.path || path.startsWith(`${module.path}/`) || module.groups.some((group) => group.pages.some((page) => path === modulePagePath(page)))) ?? null
  );
}

export function moduleNavigation(module: DocModule): DocNavGroup[] {
  return [
    ...module.groups.map((group) => ({ id: `${module.id}-${group.title.toLowerCase().replace(/\s+/g, '-')}`, title: group.title, icon: group.icon, links: group.pages.map((page) => ({ label: pageTitle(page), path: modulePagePath(page) })) })),
  ];
}
