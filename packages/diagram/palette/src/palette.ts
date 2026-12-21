import {
  type DiagramBounds,
  type DiagramClipboardFragment,
  type DiagramDiagnostic,
  type DiagramModel,
  type DiagramPastePlan,
  type DiagramPoint,
  type DiagramResult,
  type DiagramScene,
  type DiagramSymbolDefinition,
  type DiagramSymbolRegistry,
  captureDiagramClipboard,
  createDiagramSymbolNode,
  diagnostic,
  failure,
  parseDiagramClipboard,
  planDiagramPaste,
  serializeDiagramClipboard,
  success,
  validateDiagramSymbol,
} from '@tectra-ng/diagram/model';
import type { DiagramSymbolLibrary } from './libraries';

/** Limits of palettes. */
export const DIAGRAM_PALETTE_LIMITS = {
  /** Longest palette text read. */
  textLength: 8_000_000,
  /** Most items. */
  items: 512,
  /** Most symbol definitions carried. */
  definitions: 256,
  /** Items per page of a query. */
  pageSize: 64,
  /** Longest search text. */
  queryLength: 256,
} as const;

/** Format tag of palette text. */
export const DIAGRAM_PALETTE_FORMAT = 'tectra.diagram.palette';

interface DiagramPaletteItemBase {
  /** Id unique in the palette. */
  readonly id: string;
  /** Name shown on the item. */
  readonly name: string;
  /** Longer description. */
  readonly description?: string;
  /** Category the item is grouped under. */
  readonly category: string;
  /** Extra search words. */
  readonly keywords?: readonly string[];
}

/** An entry of a palette: a symbol to place, or a saved fragment of nodes and connectors. */
export type DiagramPaletteItem =
  | (DiagramPaletteItemBase & { readonly kind: 'symbol'; readonly symbolId: string; readonly width?: number; readonly height?: number })
  | (DiagramPaletteItemBase & { readonly kind: 'fragment'; readonly fragment: DiagramClipboardFragment });

/** A palette: items and the symbol definitions they need. */
export interface DiagramPalette {
  /** Always `tectra.diagram.palette`. */
  readonly format: typeof DIAGRAM_PALETTE_FORMAT;
  /** Palette version, 1. */
  readonly version: 1;
  /** Items in order. */
  readonly items: readonly DiagramPaletteItem[];
  /** Symbol definitions the items use. */
  readonly definitions: readonly DiagramSymbolDefinition[];
}

/** One page of palette results. */
export interface DiagramPaletteQueryResult {
  /** Items in the palette. */
  readonly total: number;
  /** Items that match. */
  readonly matching: number;
  /** Offset of the first item. */
  readonly offset: number;
  /** Up to 64 matching items. */
  readonly items: readonly DiagramPaletteItem[];
  /** Every category in palette order. */
  readonly categories: readonly string[];
}

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** A palette of symbol libraries: one item per symbol, the library name as its category. */
export function createDiagramLibraryPalette(libraries: readonly DiagramSymbolLibrary[]): DiagramPalette {
  const items: DiagramPaletteItem[] = [];
  const definitions: DiagramSymbolDefinition[] = [];
  for (const library of libraries) {
    for (const definition of library.symbols) {
      definitions.push(definition);
      items.push({
        id: definition.id,
        kind: 'symbol',
        symbolId: definition.id,
        name: definition.name,
        category: library.name,
        ...(definition.description ? { description: definition.description } : {}),
        ...(definition.keywords ? { keywords: definition.keywords } : {}),
      });
    }
  }
  return { format: DIAGRAM_PALETTE_FORMAT, version: 1, items, definitions };
}

/** Registers the symbols a palette carries; returns the function that removes them again. */
export function registerDiagramPaletteSymbols(registry: DiagramSymbolRegistry, palette: DiagramPalette): () => void {
  const leases = palette.definitions.map((definition) => registry.register(definition, true));
  return () => leases.forEach((release) => release());
}

/** Searches a palette: every word of the query (case and accent insensitive) in the name, category, description or keywords; 64 items per page. */
export function queryDiagramPalette(palette: DiagramPalette, query = '', category?: string, offset = 0): DiagramPaletteQueryResult {
  const words = fold(query.slice(0, DIAGRAM_PALETTE_LIMITS.queryLength))
    .split(/\s+/)
    .filter(Boolean);
  const categories = [...new Set(palette.items.map((item) => item.category))];
  const matching = palette.items.filter((item) => {
    if (category && item.category !== category) {
      return false;
    }
    const text = fold([item.name, item.category, item.description ?? '', ...(item.keywords ?? [])].join(' '));
    return words.every((word) => text.includes(word));
  });
  const page = DIAGRAM_PALETTE_LIMITS.pageSize;
  const last = matching.length === 0 ? 0 : Math.floor((matching.length - 1) / page) * page;
  const start = Math.min(Math.max(0, Math.floor(offset)), last);
  return { total: palette.items.length, matching: matching.length, offset: start, items: matching.slice(start, start + page), categories };
}

/** Saves selected nodes and connectors as a palette item. */
export function captureDiagramPaletteItem(model: DiagramModel, scene: DiagramScene, ids: readonly string[], meta: Pick<DiagramPaletteItem, 'id' | 'name' | 'category'> & Partial<Pick<DiagramPaletteItem, 'description' | 'keywords'>>): DiagramPaletteItem | null {
  const fragment = captureDiagramClipboard(model, scene, ids);
  return fragment ? { ...meta, kind: 'fragment', fragment } : null;
}

/** Palette text. */
export function serializeDiagramPalette(palette: DiagramPalette): string {
  return JSON.stringify(palette);
}

/** Reads palette text: format, version, limits, unique ids, valid symbols and fragments. */
export function parseDiagramPalette(text: string): DiagramResult<DiagramPalette> {
  if (text.length > DIAGRAM_PALETTE_LIMITS.textLength) {
    return failure([diagnostic('resource-limit', '', 'The palette text is too long.')]);
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return failure([diagnostic('invalid-json', '', 'The text is not a palette.')]);
  }
  const record = value as Record<string, unknown> | null;
  if (!record || typeof record !== 'object' || record['format'] !== DIAGRAM_PALETTE_FORMAT) {
    return failure([diagnostic('unknown-format', '/format', 'The text is not a palette.')]);
  }
  if (record['version'] !== 1) {
    return failure([diagnostic('unsupported-version', '/version', 'The palette has an unknown version.')]);
  }
  const items = record['items'];
  const definitions = record['definitions'] ?? [];
  if (!Array.isArray(items) || !Array.isArray(definitions)) {
    return failure([diagnostic('invalid-schema', '', 'A palette lists items and definitions.')]);
  }
  if (items.length > DIAGRAM_PALETTE_LIMITS.items || definitions.length > DIAGRAM_PALETTE_LIMITS.definitions) {
    return failure([diagnostic('resource-limit', '', 'The palette has too many items or definitions.')]);
  }
  const issues: DiagramDiagnostic[] = [];
  definitions.forEach((definition, index) => {
    const checked = validateDiagramSymbol(definition);
    if (!checked.ok) {
      issues.push(...checked.diagnostics.map((item) => ({ ...item, path: `/definitions/${index}${item.path}` })));
    }
  });
  const ids = new Set<string>();
  items.forEach((item, index) => {
    const entry = (item ?? {}) as Record<string, unknown>;
    const path = `/items/${index}`;
    if (typeof entry['id'] !== 'string' || !entry['id'] || ids.has(entry['id'])) {
      issues.push(diagnostic('invalid-id', `${path}/id`, 'Item ids are unique.'));
    } else {
      ids.add(entry['id']);
    }
    if (typeof entry['name'] !== 'string' || typeof entry['category'] !== 'string') {
      issues.push(diagnostic('invalid-schema', path, 'An item has a name and a category.'));
    }
    if (entry['kind'] === 'symbol') {
      if (typeof entry['symbolId'] !== 'string') {
        issues.push(diagnostic('invalid-schema', `${path}/symbolId`, 'A symbol item names its symbol.'));
      }
    } else if (entry['kind'] === 'fragment') {
      const fragment = parseDiagramClipboard(JSON.stringify(entry['fragment'] ?? null));
      if (!fragment.ok) {
        issues.push(...fragment.diagnostics.map((item) => ({ ...item, path: `${path}/fragment${item.path}` })));
      }
    } else {
      issues.push(diagnostic('invalid-value', `${path}/kind`, 'The kind is symbol or fragment.'));
    }
  });
  return issues.length > 0 ? failure(issues) : success(value as DiagramPalette);
}

/** Where a palette item lands. */
export interface DiagramPaletteTarget {
  /** Page. */
  readonly pageId: string;
  /** World point the centre of the item lands on. */
  readonly at: DiagramPoint;
  /** Layer; the first visible, unlocked layer of the page by default. */
  readonly layerId?: string;
}

/** The symbol of an item: from the registry, else from the palette. */
export function diagramPaletteSymbol(palette: DiagramPalette, item: DiagramPaletteItem, registry: DiagramSymbolRegistry | null): DiagramSymbolDefinition | null {
  if (item.kind !== 'symbol') {
    return null;
  }
  return registry?.get(item.symbolId) ?? palette.definitions.find((definition) => definition.id === item.symbolId) ?? null;
}

/** Plans the insertion of a palette item: a symbol node centred on the point, or a fragment pasted there. */
export function planDiagramPaletteInsert(model: DiagramModel, scene: DiagramScene, palette: DiagramPalette, item: DiagramPaletteItem, registry: DiagramSymbolRegistry | null, target: DiagramPaletteTarget): DiagramResult<DiagramPastePlan> {
  if (item.kind === 'fragment') {
    return planDiagramPaste(model, scene, item.fragment, { pageId: target.pageId, layerId: target.layerId, at: target.at });
  }
  const definition = diagramPaletteSymbol(palette, item, registry);
  if (!definition) {
    return failure([diagnostic('invalid-reference', '/symbolId', 'The symbol is not available.')]);
  }
  const layers = model.layers.filter((layer) => layer.pageId === target.pageId);
  const layer = target.layerId ? layers.find((candidate) => candidate.id === target.layerId) : layers.find((candidate) => candidate.visible !== false && !candidate.locked);
  if (!layer || layer.locked) {
    return failure([diagnostic('invalid-command', '/layerId', 'There is no unlocked layer to place the symbol on.')]);
  }
  const taken = new Set<string>();
  for (const node of model.nodes) {
    taken.add(node.id);
    node.ports.forEach((port) => taken.add(port.id));
  }
  model.connectors.forEach((connector) => taken.add(connector.id));
  model.pages.forEach((page) => taken.add(page.id));
  model.layers.forEach((entry) => taken.add(entry.id));
  const base = definition.id.split('.').pop() as string;
  let id = base;
  for (let suffix = 2; taken.has(id) || (definition.ports ?? []).some((port) => taken.has(`${id}-${port.key}`)); suffix += 1) {
    id = `${base}-${suffix}`;
  }
  const width = item.width ?? definition.width;
  const height = item.height ?? definition.height;
  const bounds: DiagramBounds = { x: target.at.x - width / 2, y: target.at.y - height / 2, width, height };
  const node = createDiagramSymbolNode(definition, {
    id,
    pageId: target.pageId,
    layerId: layer.id,
    bounds,
    data: { title: definition.name },
    embed: !registry?.get(definition.id),
  });
  return success({ commands: [{ kind: 'add', collection: 'nodes', record: node }], createdIds: [id] });
}

/** Palette text of a fragment item, for the system clipboard. */
export function diagramPaletteItemText(item: DiagramPaletteItem): string | null {
  return item.kind === 'fragment' ? serializeDiagramClipboard(item.fragment) : null;
}
