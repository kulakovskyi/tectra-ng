import {
  type DiagramBounds,
  type DiagramConnector,
  type DiagramDecorator,
  type DiagramLabel,
  type DiagramModel,
  type DiagramNode,
  type DiagramSceneConnector,
  type DiagramSceneNode,
  type DiagramSymbolDefinition,
  type DiagramSymbolGraphic,
  createDiagramScene,
  diagramCompartmentLayout,
  diagramLabelPlacement,
  diagramAdornmentPaths,
  diagramMarkerParts,
  diagramPathData,
  diagramPathEndTangent,
  diagramShapePolygon,
  resolveDiagramSymbol,
  transformDiagramBounds,
  unionDiagramBounds,
} from '@tectra-ng/diagram/model';
import { INK_SURFACE } from '@tectra-ng/tokens';
import type { DiagramExportDiagnostic, DiagramExportOptions, DiagramExportPage, DiagramExportPrimitive, DiagramExportResult, DiagramExportScene, DiagramExportTheme } from './export.types';

/** The built-in theme of a detached export in light mode, from the default neutral palette. */
export const DIAGRAM_EXPORT_LIGHT_THEME: DiagramExportTheme = Object.freeze({
  nodeFill: INK_SURFACE[0],
  nodeStroke: INK_SURFACE[300],
  connector: INK_SURFACE[500],
  text: INK_SURFACE[900],
  surface: INK_SURFACE[50],
  muted: INK_SURFACE[600],
  fontFamily: 'sans-serif',
  fontSize: 13,
});

/** The built-in theme of a detached export in dark mode. */
export const DIAGRAM_EXPORT_DARK_THEME: DiagramExportTheme = Object.freeze({
  nodeFill: INK_SURFACE[900],
  nodeStroke: INK_SURFACE[700],
  connector: INK_SURFACE[400],
  text: INK_SURFACE[50],
  surface: INK_SURFACE[950],
  muted: INK_SURFACE[400],
  fontFamily: 'sans-serif',
  fontSize: 13,
});

/** Node types every export draws without an adapter. */
export const DIAGRAM_EXPORT_BUILT_IN_TYPES: readonly string[] = ['rectangle', 'ellipse', 'diamond', 'note', 'text', 'symbol', 'container', 'pool', 'lane'];

const PAINT = /^(#[0-9a-fA-F]{3,8}|none|transparent)$/;
const SAFE_LINK = /^(https?:\/\/|mailto:)/i;

function error(code: string, message: string): DiagramExportDiagnostic {
  return { severity: 'error', code, message };
}

function textSize(lines: readonly string[], size: number): { width: number; height: number } {
  return { width: Math.max(0, ...lines.map((line) => line.length)) * size * 0.6, height: lines.length * size * 1.3 };
}

function labelText(label: DiagramLabel, theme: DiagramExportTheme, x: number, y: number, anchor: 'start' | 'middle' | 'end', baseline: 'top' | 'middle' | 'bottom' | 'alphabetic', angle = 0, halo?: string): DiagramExportPrimitive {
  return {
    kind: 'text',
    x,
    y,
    lines: label.text.split('\n'),
    size: label.font?.size ?? theme.fontSize,
    color: label.font?.color ?? theme.text,
    family: theme.fontFamily,
    anchor,
    baseline,
    ...(label.font?.weight ? { weight: label.font.weight } : {}),
    ...(angle ? { angle } : {}),
    ...(halo ? { halo } : {}),
  };
}

function symbolPaint(value: string | undefined, theme: DiagramExportTheme, fallback: string): string {
  if (value === undefined) {
    return fallback;
  }
  if (value === 'nodeFill') {
    return theme.nodeFill;
  }
  if (value === 'currentColor') {
    return theme.nodeStroke;
  }
  return value;
}

function symbolGraphic(graphic: DiagramSymbolGraphic, theme: DiagramExportTheme): DiagramExportPrimitive {
  const paint = {
    fill: symbolPaint(graphic.fill, theme, 'none'),
    stroke: symbolPaint(graphic.stroke, theme, 'none'),
    ...(graphic.strokeWidth !== undefined ? { strokeWidth: graphic.strokeWidth } : {}),
  };
  switch (graphic.kind) {
    case 'path':
      return { kind: 'path', d: graphic.d, ...paint };
    case 'rect':
      return { kind: 'rect', bounds: { x: graphic.x, y: graphic.y, width: graphic.width, height: graphic.height }, ...(graphic.radius ? { radius: graphic.radius } : {}), ...paint };
    case 'ellipse':
      return { kind: 'ellipse', bounds: { x: graphic.cx - graphic.rx, y: graphic.cy - graphic.ry, width: graphic.rx * 2, height: graphic.ry * 2 }, ...paint };
    case 'text':
      return { kind: 'text', x: graphic.x, y: graphic.y, lines: [graphic.text], size: graphic.size ?? theme.fontSize, color: paint.fill === 'none' ? theme.text : paint.fill, family: theme.fontFamily, anchor: graphic.anchor ?? 'start', baseline: 'alphabetic', ...(graphic.weight ? { weight: graphic.weight } : {}) };
    default:
      return { kind: 'image', bounds: { x: graphic.x, y: graphic.y, width: graphic.width, height: graphic.height }, href: graphic.href };
  }
}

function body(entry: DiagramSceneNode, theme: DiagramExportTheme, symbol: DiagramSymbolDefinition | null, options: DiagramExportOptions, problems: DiagramExportDiagnostic[], laneName: string | undefined): DiagramExportPrimitive[] {
  const node = entry.node;
  const box = entry.localBounds;
  const parts: DiagramExportPrimitive[] = [];
  const outline = { fill: theme.nodeFill, stroke: theme.nodeStroke, strokeWidth: 1 };
  if (node.pool || node.laneOf || node.container || node.frame) {
    parts.push({ kind: 'rect', bounds: box, radius: node.frame ? 0 : 8, fill: node.frame ? 'none' : theme.surface, stroke: theme.nodeStroke, strokeWidth: 1, ...(node.frame ? {} : { opacity: 0.9 }) });
  } else if (node.type === 'symbol') {
    if (symbol) {
      const scale = { x: box.width / symbol.width, y: box.height / symbol.height };
      parts.push({ kind: 'group', transform: { a: scale.x, b: 0, c: 0, d: scale.y, e: box.x, f: box.y }, children: symbol.graphics.map((graphic) => symbolGraphic(graphic, theme)) });
    } else {
      problems.push(error('missing-symbol', `The symbol of ${node.id} is neither registered nor embedded.`));
    }
  } else if (node.type === 'text') {
    parts.push({ kind: 'rect', bounds: box, fill: 'none' });
  } else if (DIAGRAM_EXPORT_BUILT_IN_TYPES.includes(node.type)) {
    if (entry.shape === 'ellipse') {
      parts.push({ kind: 'ellipse', bounds: box, ...outline });
    } else if (entry.shape === 'diamond') {
      parts.push({ kind: 'polygon', points: diagramShapePolygon('diamond', box.width, box.height, box.x, box.y), ...outline });
    } else {
      parts.push({ kind: 'rect', bounds: box, radius: 8, ...outline });
    }
  } else {
    const adapter = options.adapters?.[node.type];
    if (!adapter) {
      problems.push(error('missing-adapter', `The node type ${node.type} has its own template; pass an adapter for it in adapters.`));
    } else {
      const drawn = adapter({ node, width: box.width, height: box.height, theme });
      if (drawn.length < 1 || drawn.length > 4096) {
        problems.push(error('invalid-adapter', `The adapter of ${node.type} must return 1 to 4,096 primitives.`));
      } else {
        parts.push({ kind: 'group', transform: { a: 1, b: 0, c: 0, d: 1, e: box.x, f: box.y }, children: drawn });
      }
    }
  }
  if (node.compartments?.length) {
    const layout = diagramCompartmentLayout({ compartments: node.compartments, bounds: { ...node.bounds, width: box.width } });
    layout.compartments.forEach((compartment, index) => {
      const source = node.compartments?.[index];
      if (compartment.header) {
        const header = compartment.header;
        parts.push({ kind: 'rect', bounds: { x: box.x, y: box.y + header.y, width: header.width, height: header.height }, fill: theme.surface, stroke: theme.nodeStroke, strokeWidth: 1 });
        parts.push({ kind: 'text', x: box.x + header.width / 2, y: box.y + header.y + header.height / 2, lines: source?.subtitle ? [source.title ?? '', source.subtitle] : [source?.title ?? ''], size: theme.fontSize, color: theme.text, family: theme.fontFamily, anchor: 'middle', baseline: 'middle', weight: 600 });
      } else if (index > 0) {
        parts.push({ kind: 'path', d: `M ${box.x} ${box.y + compartment.bounds.y} H ${box.x + box.width}`, stroke: theme.nodeStroke, strokeWidth: 1 });
      }
      compartment.rows.forEach((row, rowIndex) => {
        const entry = source?.rows[rowIndex];
        parts.push({ kind: 'text', x: box.x + 10, y: box.y + row.bounds.y + row.bounds.height / 2, lines: [entry?.text ?? ''], size: theme.fontSize - 1, color: theme.text, family: theme.fontFamily, anchor: 'start', baseline: 'middle', ...(entry?.bold ? { weight: 600 } : {}) });
      });
    });
  }
  if (!node.pool && !node.laneOf) {
    for (const label of node.labels) {
      if (label.layout === 'centered-inside') {
        parts.push(labelText(label, theme, box.x + box.width / 2, box.y + box.height / 2, label.align === 'start' ? 'start' : label.align === 'end' ? 'end' : 'middle', 'middle', label.rotation));
      } else {
        const anchor = label.align === 'center' ? 'middle' : label.align === 'end' ? 'end' : 'start';
        const baseline = label.verticalAlign === 'top' ? 'top' : label.verticalAlign === 'middle' ? 'middle' : label.verticalAlign === 'bottom' ? 'bottom' : 'alphabetic';
        parts.push(labelText(label, theme, label.position.x, label.position.y, anchor, baseline, label.rotation));
      }
    }
  } else {
    const name = laneName ?? node.labels[0]?.text;
    if (name) {
      parts.push({ kind: 'text', x: box.x + 8, y: box.y + 8, lines: [name], size: theme.fontSize, color: theme.muted, family: theme.fontFamily, anchor: 'start', baseline: 'top', weight: 600 });
    }
  }
  return parts;
}

function markers(entry: DiagramSceneConnector, decorator: DiagramDecorator | undefined, end: 'source' | 'target', theme: DiagramExportTheme): DiagramExportPrimitive[] {
  if (!decorator) {
    return [];
  }
  const tip = end === 'source' ? entry.source.point : entry.target.point;
  return diagramMarkerParts(decorator, tip, diagramPathEndTangent(entry.path, end)).map((part) => ({
    kind: 'path' as const,
    d: part.d,
    fill: part.paint === 'fill' ? theme.connector : part.paint === 'surface' ? theme.surface : 'none',
    stroke: theme.connector,
    strokeWidth: 1.5,
  }));
}

function connectorPrimitives(entry: DiagramSceneConnector, theme: DiagramExportTheme): { parts: DiagramExportPrimitive[]; bounds: DiagramBounds[] } {
  const connector: DiagramConnector = entry.connector;
  const parts: DiagramExportPrimitive[] = [
    { kind: 'path', d: diagramPathData(entry.path), fill: 'none', stroke: theme.connector, strokeWidth: 2, ...(connector.strokeDash ? { dash: connector.strokeDash } : {}), ...(connector.lineCap ? { cap: connector.lineCap } : {}) },
    ...markers(entry, connector.sourceDecorator, 'source', theme),
    ...markers(entry, connector.targetDecorator, 'target', theme),
  ];
  if (connector.midpointAdornment) {
    const adornment = diagramAdornmentPaths(entry.path, connector.midpointAdornment);
    parts.push({ kind: 'path', d: adornment.outline, fill: connector.midpointAdornment.fill === 'line' ? theme.connector : connector.midpointAdornment.fill === 'muted' ? theme.nodeStroke : theme.surface, stroke: theme.connector, strokeWidth: 1.5 });
    parts.push(...adornment.strokes.map((d) => ({ kind: 'path' as const, d, fill: 'none', stroke: theme.connector, strokeWidth: 1.5 })));
  }
  const bounds = [entry.worldBounds];
  for (const label of connector.labels) {
    const placement = diagramLabelPlacement(entry.path, label);
    parts.push(labelText(label, theme, placement.point.x, placement.point.y, 'middle', 'middle', placement.angle, theme.surface));
    const size = textSize(label.text.split('\n'), label.font?.size ?? theme.fontSize);
    bounds.push({ x: placement.point.x - size.width / 2, y: placement.point.y - size.height / 2, width: size.width, height: size.height });
  }
  return { parts, bounds };
}

function withLink(node: DiagramNode, primitive: DiagramExportPrimitive, options: DiagramExportOptions): DiagramExportPrimitive {
  const href = node.data?.['href'];
  if (options.links !== 'safe' || typeof href !== 'string' || !SAFE_LINK.test(href) || primitive.kind !== 'group') {
    return primitive;
  }
  return { ...primitive, href };
}

/**
 * Builds a portable export scene from a model: plain data with drawing instructions per page. Runs without a DOM, on the
 * server too. Custom node types need `adapters`; nothing is silently dropped.
 */
export function createDiagramExportScene(model: DiagramModel, options: DiagramExportOptions = {}): DiagramExportResult<DiagramExportScene> {
  const problems: DiagramExportDiagnostic[] = [];
  const padding = options.padding ?? 8;
  const scale = options.scale ?? 1;
  if (!Number.isFinite(padding) || padding < 0 || padding > 65_536) {
    problems.push(error('invalid-options', 'padding must be from 0 to 65,536.'));
  }
  if (!Number.isFinite(scale) || scale < 0.001 || scale > 1000) {
    problems.push(error('invalid-options', 'scale must be from 0.001 to 1,000.'));
  }
  const theme: DiagramExportTheme = { ...(options.colorScheme === 'dark' ? DIAGRAM_EXPORT_DARK_THEME : DIAGRAM_EXPORT_LIGHT_THEME), ...options.theme };
  for (const key of ['nodeFill', 'nodeStroke', 'connector', 'text', 'surface', 'muted'] as const) {
    if (!PAINT.test(theme[key])) {
      problems.push(error('invalid-theme', `theme.${key} must be a hex colour, none or transparent.`));
    }
  }
  const background = options.background ?? theme.surface;
  if (!PAINT.test(background)) {
    problems.push(error('invalid-options', 'background must be a hex colour or transparent.'));
  }
  const pageIds = options.pageIds ?? model.pages.map((page) => page.id);
  for (const id of pageIds) {
    if (!model.pages.some((page) => page.id === id)) {
      problems.push(error('unknown-page', `The model has no page ${id}.`));
    }
  }
  const selected = options.selection ? new Set(options.selection.ids) : null;
  if (options.selection) {
    for (const id of options.selection.ids) {
      if (!model.nodes.some((node) => node.id === id) && !model.connectors.some((connector) => connector.id === id)) {
        problems.push(error('unknown-record', `The model has no record ${id}.`));
      }
    }
  }
  if (problems.length > 0) {
    return { ok: false, diagnostics: problems };
  }
  const pages: DiagramExportPage[] = [];
  for (const pageId of pageIds) {
    const page = model.pages.find((candidate) => candidate.id === pageId) as (typeof model.pages)[number];
    const scene = createDiagramScene(model, pageId);
    const included = new Set<string>();
    for (const entry of scene.nodes.values()) {
      if (entry.hidden !== null) {
        continue;
      }
      if (!selected) {
        included.add(entry.id);
        continue;
      }
      let current: DiagramSceneNode | undefined = entry;
      let take = selected.has(entry.id);
      while (!take && options.selection?.descendants && current?.node.parentId) {
        take = selected.has(current.node.parentId);
        current = scene.nodes.get(current.node.parentId);
      }
      if (take) {
        included.add(entry.id);
      }
    }
    const primitives: DiagramExportPrimitive[] = [];
    const boxes: DiagramBounds[] = [];
    const connectors = [...scene.connectors.values()].filter((entry) => entry.hidden === null).sort((left, right) => left.order - right.order);
    for (const entry of connectors) {
      if (selected) {
        const between = options.selection?.edges === 'between-selected';
        const ends = [entry.source.nodeId, entry.target.nodeId].filter((id): id is string => !!id);
        const take = between ? ends.length > 0 && ends.every((id) => included.has(id)) : selected.has(entry.id);
        if (!take) {
          continue;
        }
        if (!between && ends.some((id) => !included.has(id))) {
          problems.push({ severity: 'warning', code: 'partial-connector', message: `The connector ${entry.id} ends at a node that is not exported.` });
        }
      }
      const drawn = connectorPrimitives(entry, theme);
      primitives.push(...drawn.parts);
      boxes.push(...drawn.bounds);
    }
    const registry = options.symbols ?? null;
    const nodes = [...scene.nodes.values()].filter((entry) => included.has(entry.id)).sort((left, right) => left.order - right.order);
    for (const entry of nodes) {
      const symbol = entry.node.type === 'symbol' ? resolveDiagramSymbol(entry.node, registry) : null;
      const group: DiagramExportPrimitive = { kind: 'group', transform: entry.transform, children: body(entry, theme, symbol, options, problems, entry.node.laneOf ? scene.nodes.get(entry.node.laneOf)?.node.pool?.lanes.find((lane) => lane.id === entry.id)?.name : undefined) };
      primitives.push(withLink(entry.node, group, options));
      boxes.push(entry.worldBounds);
      for (const label of entry.node.labels) {
        if (label.layout !== 'centered-inside') {
          const size = textSize(label.text.split('\n'), label.font?.size ?? theme.fontSize);
          boxes.push(transformDiagramBounds(entry.transform, { x: label.position.x - size.width, y: label.position.y - size.height, width: size.width * 2, height: size.height * 2 }));
        }
      }
    }
    const content = unionDiagramBounds(boxes) ?? { x: 0, y: 0, width: 1, height: 1 };
    pages.push({
      id: page.id,
      name: page.name,
      bounds: { x: content.x - padding, y: content.y - padding, width: Math.max(1, content.width + padding * 2), height: Math.max(1, content.height + padding * 2) },
      primitives,
    });
  }
  if (problems.some((problem) => problem.severity === 'error')) {
    return { ok: false, diagnostics: problems };
  }
  return { ok: true, value: { version: 1, background, theme, scale, fonts: options.fonts ?? [], pages }, diagnostics: problems };
}

