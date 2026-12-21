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

export const DOC_MODULES: DocModule[] = [
  {
    id: 'diagram',
    title: 'Diagram',
    path: '/diagram',
    icon: 'sitemap',
    packageName: '@tectra-ng/diagram',
    category: 'Diagram',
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
      install: 'npm install @tectra-ng/diagram',
      code: DIAGRAM_QUICK_START,
      next: [
        { label: 'Canvas and connectors', page: 'diagram' },
        { label: 'Model and store', page: 'diagram-model' },
        { label: 'Editor parts', page: 'diagram-editor' },
      ],
    },
  },
];

export const MODULE_CATEGORIES = new Set(DOC_MODULES.map((module) => module.category));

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
