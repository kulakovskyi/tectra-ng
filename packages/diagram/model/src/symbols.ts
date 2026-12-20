import { type DiagramDiagnostic, type DiagramResult, diagnostic, failure, success } from './diagnostics';
import { isPlainObject } from './json';
import type { DiagramBounds, DiagramJsonObject, DiagramLabel, DiagramNode, DiagramPort, DiagramPortDirection } from './model.types';
import type { DiagramShape } from './shapes';

/** Limits of symbol definitions. */
export const DIAGRAM_SYMBOL_LIMITS = {
  /** Most graphics of one symbol. */
  graphics: 256,
  /** Most ports of one symbol. */
  ports: 64,
  /** Longest path data. */
  pathLength: 32_768,
  /** Most commands of one path. */
  pathCommands: 1024,
  /** Largest intrinsic width or height. */
  dimension: 4096,
  /** Largest absolute coordinate. */
  coordinate: 65_536,
  /** Largest PNG image in bytes. */
  pngBytes: 1_048_576,
  /** Longest SVG text imported. */
  svgLength: 131_072,
  /** Most symbols in one registry. */
  registrations: 512,
} as const;

/** One drawing element of a symbol, in the symbol's intrinsic units. */
export type DiagramSymbolGraphic =
  | (DiagramSymbolPaint & { readonly kind: 'path'; readonly d: string })
  | (DiagramSymbolPaint & { readonly kind: 'rect'; readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly radius?: number })
  | (DiagramSymbolPaint & { readonly kind: 'ellipse'; readonly cx: number; readonly cy: number; readonly rx: number; readonly ry: number })
  | (DiagramSymbolPaint & { readonly kind: 'text'; readonly x: number; readonly y: number; readonly text: string; readonly size?: number; readonly anchor?: 'start' | 'middle' | 'end'; readonly weight?: number })
  | (DiagramSymbolPaint & { readonly kind: 'image'; readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly href: string });

/** Paint of a symbol graphic: a colour, `nodeFill` (the node fill of the theme), `currentColor` (the node stroke) or `none`. */
export interface DiagramSymbolPaint {
  /** Name of the graphic. */
  readonly key?: string;
  /** Fill paint. */
  readonly fill?: string;
  /** Stroke paint. */
  readonly stroke?: string;
  /** Stroke width in intrinsic units. */
  readonly strokeWidth?: number;
  /** Dash pattern in intrinsic units. */
  readonly strokeDash?: readonly number[];
  /** Opacity 0–1. */
  readonly opacity?: number;
  /** Transform `[a, b, c, d, e, f]`. */
  readonly transform?: readonly [number, number, number, number, number, number];
}

/** A connection point of a symbol, in intrinsic units. */
export interface DiagramSymbolPort {
  /** Key; the node port id is `<node id>-<key>`. */
  readonly key: string;
  /** Position in intrinsic units. */
  readonly position: { readonly x: number; readonly y: number };
  /** Accepted end. */
  readonly direction?: DiagramPortDirection;
}

/** A reusable drawing that nodes of type `symbol` show, scaled to their size. */
export interface DiagramSymbolDefinition {
  /** Id unique in a registry. */
  readonly id: string;
  /** Name shown in palettes. */
  readonly name: string;
  /** Longer description. */
  readonly description?: string;
  /** Category of palettes. */
  readonly category?: string;
  /** Extra search words. */
  readonly keywords?: readonly string[];
  /** Intrinsic width, 1–4096. */
  readonly width: number;
  /** Intrinsic height, 1–4096. */
  readonly height: number;
  /** Outline used to pick and dock connectors, `rectangle` by default. */
  readonly boundary?: DiagramShape;
  /** Drawing in paint order. */
  readonly graphics: readonly DiagramSymbolGraphic[];
  /** Connection points. */
  readonly ports?: readonly DiagramSymbolPort[];
}

/** A symbol reference saved on a node in `extensions.txSymbol`. */
export interface DiagramSymbolReference {
  /** Symbol id. */
  readonly id: string;
  /** Outline of the symbol, copied so the scene can pick and dock without the registry. */
  readonly boundary?: DiagramShape;
}

const PATH_COMMANDS = /^[MLHVCQZ][^MLHVCQZ]*/;
const PAINT = /^(none|nodeFill|currentColor|#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6})$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const ARITY: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, Z: 0 };

function finite(value: unknown, limit: number = DIAGRAM_SYMBOL_LIMITS.coordinate): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;
}

/** Checks path data: absolute `M L H V C Q Z` only, explicit coordinates, within the limits. */
export function validateDiagramSymbolPath(d: string): boolean {
  if (typeof d !== 'string' || d.length === 0 || d.length > DIAGRAM_SYMBOL_LIMITS.pathLength) {
    return false;
  }
  let rest = d.trim();
  let commands = 0;
  if (!rest.startsWith('M')) {
    return false;
  }
  while (rest.length > 0) {
    const match = PATH_COMMANDS.exec(rest);
    if (!match) {
      return false;
    }
    commands += 1;
    if (commands > DIAGRAM_SYMBOL_LIMITS.pathCommands) {
      return false;
    }
    const command = match[0][0];
    const numbers = match[0]
      .slice(1)
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (numbers.length !== ARITY[command] || !numbers.every((value) => finite(value))) {
      return false;
    }
    rest = rest.slice(match[0].length).trim();
  }
  return true;
}

/** Checks a PNG data URL: signature, IHDR size and the byte limit. Returns its pixel size. */
export function validateDiagramPng(href: string): DiagramResult<{ readonly width: number; readonly height: number }> {
  const prefix = 'data:image/png;base64,';
  if (typeof href !== 'string' || !href.startsWith(prefix)) {
    return failure([diagnostic('invalid-value', '/href', 'Images are PNG data URLs.')]);
  }
  const body = href.slice(prefix.length);
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(body) || (body.length * 3) / 4 > DIAGRAM_SYMBOL_LIMITS.pngBytes) {
    return failure([diagnostic('resource-limit', '/href', 'The image is not valid base64 or too large.')]);
  }
  const head = atobBytes(body.slice(0, 44));
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (head.length < 24 || !signature.every((byte, index) => head[index] === byte) || String.fromCharCode(...head.slice(12, 16)) !== 'IHDR') {
    return failure([diagnostic('invalid-value', '/href', 'The image is not a PNG.')]);
  }
  const read = (offset: number) => ((head[offset] << 24) | (head[offset + 1] << 16) | (head[offset + 2] << 8) | head[offset + 3]) >>> 0;
  const width = read(16);
  const height = read(20);
  if (width === 0 || height === 0 || width > DIAGRAM_SYMBOL_LIMITS.dimension || height > DIAGRAM_SYMBOL_LIMITS.dimension) {
    return failure([diagnostic('invalid-value', '/href', 'The image size is out of range.')]);
  }
  return success({ width, height });
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function atobBytes(text: string): number[] {
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of text) {
    const value = BASE64.indexOf(char);
    if (value < 0) {
      break;
    }
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return bytes;
}

/** Checks a symbol definition: id, size, graphics, paints, paths, images and ports within the limits. */
export function validateDiagramSymbol(definition: unknown): DiagramResult<DiagramSymbolDefinition> {
  const issues: DiagramDiagnostic[] = [];
  if (!isPlainObject(definition)) {
    return failure([diagnostic('invalid-schema', '', 'A symbol must be an object.')]);
  }
  const value = definition as Record<string, unknown>;
  if (typeof value['id'] !== 'string' || !ID.test(value['id'])) {
    issues.push(diagnostic('invalid-id', '/id', 'A symbol needs a valid id.'));
  }
  if (typeof value['name'] !== 'string' || !value['name'].trim()) {
    issues.push(diagnostic('invalid-schema', '/name', 'A symbol needs a name.'));
  }
  for (const key of ['width', 'height'] as const) {
    if (!finite(value[key], DIAGRAM_SYMBOL_LIMITS.dimension) || (value[key] as number) < 1) {
      issues.push(diagnostic('invalid-geometry', `/${key}`, 'The size is 1–4096 units.'));
    }
  }
  if (value['boundary'] !== undefined && !['rectangle', 'ellipse', 'diamond'].includes(value['boundary'] as string)) {
    issues.push(diagnostic('invalid-value', '/boundary', 'The boundary is rectangle, ellipse or diamond.'));
  }
  const graphics = value['graphics'];
  if (!Array.isArray(graphics) || graphics.length > DIAGRAM_SYMBOL_LIMITS.graphics) {
    issues.push(diagnostic('resource-limit', '/graphics', 'A symbol has up to 256 graphics.'));
  } else {
    graphics.forEach((graphic, index) => issues.push(...graphicIssues(graphic, `/graphics/${index}`)));
  }
  const ports = value['ports'];
  if (ports !== undefined) {
    const keys = new Set<string>();
    if (!Array.isArray(ports) || ports.length > DIAGRAM_SYMBOL_LIMITS.ports) {
      issues.push(diagnostic('resource-limit', '/ports', 'A symbol has up to 64 ports.'));
    } else {
      ports.forEach((port, index) => {
        const entry = isPlainObject(port) ? (port as Record<string, unknown>) : {};
        const position = isPlainObject(entry['position']) ? (entry['position'] as Record<string, unknown>) : {};
        if (typeof entry['key'] !== 'string' || !ID.test(entry['key']) || keys.has(entry['key'])) {
          issues.push(diagnostic('invalid-id', `/ports/${index}/key`, 'Port keys are valid and unique.'));
        } else {
          keys.add(entry['key']);
        }
        if (!finite(position['x']) || !finite(position['y'])) {
          issues.push(diagnostic('invalid-geometry', `/ports/${index}/position`, 'A port needs a position.'));
        }
        if (entry['direction'] !== undefined && !['input', 'output', 'both'].includes(entry['direction'] as string)) {
          issues.push(diagnostic('invalid-value', `/ports/${index}/direction`, 'The direction is input, output or both.'));
        }
      });
    }
  }
  return issues.length > 0 ? failure(issues) : success(definition as unknown as DiagramSymbolDefinition);
}

function graphicIssues(graphic: unknown, path: string): DiagramDiagnostic[] {
  if (!isPlainObject(graphic)) {
    return [diagnostic('invalid-schema', path, 'A graphic must be an object.')];
  }
  const value = graphic as Record<string, unknown>;
  const issues: DiagramDiagnostic[] = [];
  for (const key of ['fill', 'stroke'] as const) {
    if (value[key] !== undefined && (typeof value[key] !== 'string' || !PAINT.test(value[key] as string))) {
      issues.push(diagnostic('invalid-value', `${path}/${key}`, 'Paints are none, nodeFill, currentColor or a #RGB / #RRGGBB colour.'));
    }
  }
  if (value['strokeWidth'] !== undefined && (!finite(value['strokeWidth'], 256) || (value['strokeWidth'] as number) < 0)) {
    issues.push(diagnostic('invalid-value', `${path}/strokeWidth`, 'The stroke width is 0–256.'));
  }
  if (value['opacity'] !== undefined && (!finite(value['opacity'], 1) || (value['opacity'] as number) < 0)) {
    issues.push(diagnostic('invalid-value', `${path}/opacity`, 'The opacity is 0–1.'));
  }
  if (value['strokeDash'] !== undefined && (!Array.isArray(value['strokeDash']) || value['strokeDash'].length > 8 || !value['strokeDash'].every((item) => finite(item, 256) && item >= 0))) {
    issues.push(diagnostic('invalid-value', `${path}/strokeDash`, 'A dash has up to 8 lengths of 0–256.'));
  }
  if (value['transform'] !== undefined && (!Array.isArray(value['transform']) || value['transform'].length !== 6 || !value['transform'].every((item) => finite(item)))) {
    issues.push(diagnostic('invalid-value', `${path}/transform`, 'A transform has six numbers.'));
  }
  const numbers = (...keys: string[]) => {
    for (const key of keys) {
      if (!finite(value[key])) {
        issues.push(diagnostic('invalid-geometry', `${path}/${key}`, 'The value must be a finite number in range.'));
      }
    }
  };
  switch (value['kind']) {
    case 'path':
      if (!validateDiagramSymbolPath(value['d'] as string)) {
        issues.push(diagnostic('invalid-value', `${path}/d`, 'Paths use absolute M, L, H, V, C, Q and Z with explicit numbers.'));
      }
      break;
    case 'rect':
      numbers('x', 'y', 'width', 'height');
      break;
    case 'ellipse':
      numbers('cx', 'cy', 'rx', 'ry');
      break;
    case 'text':
      numbers('x', 'y');
      if (typeof value['text'] !== 'string' || (value['text'] as string).length > 256) {
        issues.push(diagnostic('invalid-value', `${path}/text`, 'Text is up to 256 characters.'));
      }
      break;
    case 'image': {
      numbers('x', 'y', 'width', 'height');
      const png = validateDiagramPng(value['href'] as string);
      if (!png.ok) {
        issues.push(...png.diagnostics.map((item) => ({ ...item, path: `${path}${item.path}` })));
      }
      break;
    }
    default:
      issues.push(diagnostic('invalid-value', `${path}/kind`, 'The kind is path, rect, ellipse, text or image.'));
  }
  return issues;
}

const SVG_ATTRIBUTE = /([a-zA-Z-]+)="([^"]*)"/g;

/**
 * Turns a flat SVG into a symbol: a root `svg` with a `0 0 w h` viewBox holding `path`, `rect`, `ellipse`, `circle`
 * and `text` elements with double-quoted attributes. Nested groups, entities, comments, declarations, styles,
 * scripts and references are refused; it is not a sanitizer of arbitrary SVG.
 */
export function importDiagramSymbolSvg(svg: string, meta: Pick<DiagramSymbolDefinition, 'id' | 'name'> & Partial<Pick<DiagramSymbolDefinition, 'description' | 'category' | 'keywords' | 'boundary' | 'ports'>>): DiagramResult<DiagramSymbolDefinition> {
  if (typeof svg !== 'string' || svg.length > DIAGRAM_SYMBOL_LIMITS.svgLength) {
    return failure([diagnostic('resource-limit', '', 'The SVG text is too long.')]);
  }
  const text = svg.trim();
  if (/<!|<\?|&|<g[\s>]|<style|<script|<use|<defs|xlink:|url\(/i.test(text)) {
    return failure([diagnostic('invalid-value', '', 'Only flat SVG with path, rect, ellipse, circle and text is accepted.')]);
  }
  const root = /^<svg\b([^>]*)>([\s\S]*)<\/svg>$/.exec(text);
  if (!root) {
    return failure([diagnostic('invalid-schema', '', 'The text is not one svg element.')]);
  }
  const attributes = (source: string) => {
    const map = new Map<string, string>();
    for (const match of source.matchAll(SVG_ATTRIBUTE)) {
      map.set(match[1], match[2]);
    }
    return map;
  };
  const viewBox = attributes(root[1]).get('viewBox')?.trim().split(/[\s,]+/).map(Number);
  if (!viewBox || viewBox.length !== 4 || viewBox[0] !== 0 || viewBox[1] !== 0) {
    return failure([diagnostic('invalid-value', '/viewBox', 'The svg needs a viewBox of 0 0 width height.')]);
  }
  const graphics: DiagramSymbolGraphic[] = [];
  const element = /<(path|rect|ellipse|circle|text)\b([^>]*?)(?:\/>|>([^<]*)<\/\1>)/g;
  let consumed = root[2].replace(element, '').trim();
  for (const match of root[2].matchAll(element)) {
    const attrs = attributes(match[2]);
    const paint = (): DiagramSymbolPaint => {
      const result: { fill?: string; stroke?: string; strokeWidth?: number; opacity?: number } = {};
      const fill = attrs.get('fill');
      const stroke = attrs.get('stroke');
      if (fill !== undefined) {
        result.fill = fill === 'currentcolor' ? 'currentColor' : fill;
      }
      if (stroke !== undefined) {
        result.stroke = stroke === 'currentcolor' ? 'currentColor' : stroke;
      }
      if (attrs.has('stroke-width')) {
        result.strokeWidth = Number(attrs.get('stroke-width'));
      }
      if (attrs.has('opacity')) {
        result.opacity = Number(attrs.get('opacity'));
      }
      return result;
    };
    const num = (key: string) => Number(attrs.get(key) ?? 0);
    switch (match[1]) {
      case 'path':
        graphics.push({ kind: 'path', d: attrs.get('d') ?? '', ...paint() });
        break;
      case 'rect':
        graphics.push({ kind: 'rect', x: num('x'), y: num('y'), width: num('width'), height: num('height'), ...(attrs.has('rx') ? { radius: num('rx') } : {}), ...paint() });
        break;
      case 'ellipse':
        graphics.push({ kind: 'ellipse', cx: num('cx'), cy: num('cy'), rx: num('rx'), ry: num('ry'), ...paint() });
        break;
      case 'circle':
        graphics.push({ kind: 'ellipse', cx: num('cx'), cy: num('cy'), rx: num('r'), ry: num('r'), ...paint() });
        break;
      default:
        graphics.push({ kind: 'text', x: num('x'), y: num('y'), text: (match[3] ?? '').trim(), ...(attrs.has('font-size') ? { size: num('font-size') } : {}), ...paint() });
    }
  }
  consumed = consumed.replace(/\s+/g, '');
  if (consumed.length > 0) {
    return failure([diagnostic('invalid-value', '', 'The svg holds elements that are not accepted.')]);
  }
  return validateDiagramSymbol({ ...meta, width: viewBox[2], height: viewBox[3], graphics });
}

/** A registry of symbols for one or more diagrams. Registering returns a lease; a stale lease never removes a replacement. */
export class DiagramSymbolRegistry {
  private readonly symbols = new Map<string, { definition: DiagramSymbolDefinition; token: object }>();
  private readonly listeners = new Set<() => void>();

  /** Adds a symbol (`replace` swaps one with the same id); returns the function that removes this registration. */
  register(definition: DiagramSymbolDefinition, replace = false): () => void {
    const checked = validateDiagramSymbol(definition);
    if (!checked.ok) {
      throw new Error(`Invalid diagram symbol: ${checked.diagnostics.map((item) => `${item.path || '/'} ${item.message}`).join('; ')}`);
    }
    if (this.symbols.has(definition.id) && !replace) {
      throw new Error(`A diagram symbol "${definition.id}" exists; pass replace to override it.`);
    }
    if (!this.symbols.has(definition.id) && this.symbols.size >= DIAGRAM_SYMBOL_LIMITS.registrations) {
      throw new Error('The registry holds 512 symbols at most.');
    }
    const token = {};
    this.symbols.set(definition.id, { definition, token });
    this.emit();
    return () => {
      if (this.symbols.get(definition.id)?.token === token) {
        this.symbols.delete(definition.id);
        this.emit();
      }
    };
  }

  /** A symbol by id. */
  get(id: string): DiagramSymbolDefinition | undefined {
    return this.symbols.get(id)?.definition;
  }

  /** Every symbol in registration order. */
  snapshot(): DiagramSymbolDefinition[] {
    return [...this.symbols.values()].map((entry) => entry.definition);
  }

  /** Called after every change; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Removes every symbol and listener. */
  dispose(): void {
    this.symbols.clear();
    this.listeners.clear();
  }

  private emit(): void {
    for (const listener of [...this.listeners]) {
      listener();
    }
  }
}

/** The symbol reference of a node, or `null`. */
export function diagramSymbolReference(node: Pick<DiagramNode, 'type' | 'extensions'>): DiagramSymbolReference | null {
  const value = node.extensions?.['txSymbol'];
  if (node.type !== 'symbol' || !isPlainObject(value) || typeof value['id'] !== 'string') {
    return null;
  }
  const boundary = value['boundary'];
  return { id: value['id'], ...(boundary === 'ellipse' || boundary === 'diamond' || boundary === 'rectangle' ? { boundary } : {}) };
}

/** The definition a node shows: the registered symbol, else the one embedded in the node, else `null`. */
export function resolveDiagramSymbol(node: Pick<DiagramNode, 'type' | 'extensions'>, registry: DiagramSymbolRegistry | null): DiagramSymbolDefinition | null {
  const reference = diagramSymbolReference(node);
  if (!reference) {
    return null;
  }
  const registered = registry?.get(reference.id);
  if (registered) {
    return registered;
  }
  const embedded = node.extensions?.['txEmbeddedSymbol'];
  if (isPlainObject(embedded) && embedded['id'] === reference.id) {
    const checked = validateDiagramSymbol(embedded);
    return checked.ok ? checked.value : null;
  }
  return null;
}

/** Input of `createDiagramSymbolNode`. */
export interface DiagramSymbolNodeInput {
  /** Node id. */
  readonly id: string;
  /** Page. */
  readonly pageId: string;
  /** Layer. */
  readonly layerId: string;
  /** Box; the intrinsic size at the origin by default. */
  readonly bounds?: DiagramBounds;
  /** Owning node. */
  readonly parentId?: string;
  /** Labels. */
  readonly labels?: readonly DiagramLabel[];
  /** Application data. */
  readonly data?: DiagramJsonObject;
  /** Saves the definition in the node so it renders without the registry. */
  readonly embed?: boolean;
}

/** A node of type `symbol` for a definition: the reference, the boundary and the ports (`<id>-<key>`, dynamic). */
export function createDiagramSymbolNode(definition: DiagramSymbolDefinition, input: DiagramSymbolNodeInput): DiagramNode {
  const ports: DiagramPort[] = (definition.ports ?? []).map((port) => ({
    id: `${input.id}-${port.key}`,
    mode: 'dynamic',
    position: { x: port.position.x / definition.width, y: port.position.y / definition.height },
    ...(port.direction ? { direction: port.direction } : {}),
  }));
  const reference: DiagramJsonObject = { id: definition.id, ...(definition.boundary ? { boundary: definition.boundary } : {}) };
  return {
    id: input.id,
    type: 'symbol',
    pageId: input.pageId,
    layerId: input.layerId,
    ...(input.parentId ? { parentId: input.parentId } : {}),
    bounds: input.bounds ?? { x: 0, y: 0, width: definition.width, height: definition.height },
    rotation: 0,
    ports,
    labels: input.labels ?? [],
    ...(input.data ? { data: input.data } : {}),
    extensions: { txSymbol: reference, ...(input.embed ? { txEmbeddedSymbol: definition as unknown as DiagramJsonObject } : {}) },
  };
}
