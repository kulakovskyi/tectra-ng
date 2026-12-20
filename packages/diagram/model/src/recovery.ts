import { type DiagramDiagnostic, diagnostic, pointer } from './diagnostics';
import { isPlainObject } from './json';
import type { DiagramJsonObject, DiagramModel } from './model.types';

/** Node types drawn by the package itself; they never need a template of the application. */
export const DIAGRAM_BUILT_IN_NODE_TYPES: readonly string[] = Object.freeze([
  'rectangle',
  'ellipse',
  'diamond',
  'text',
  'note',
  'frame',
  'container',
  'pool',
  'lane',
  'symbol',
]);

/** Extension keys the package owns: symbol references and embedded symbols, notations, data binding. */
export const DIAGRAM_RESERVED_EXTENSIONS: readonly string[] = Object.freeze(['txSymbol', 'txEmbeddedSymbol', 'txSymbolPort', 'txNotation', 'txData']);

/** What the application can render; an omitted list is not checked. */
export interface DiagramContentAvailability {
  /** Node types the application has templates for, besides the built-in ones. */
  readonly nodeTypes?: readonly string[];
  /** Ids of registered symbols. */
  readonly symbols?: readonly string[];
  /** Extension keys the application understands, besides the reserved ones. */
  readonly extensions?: readonly string[];
}

function extensionIssues(extensions: DiagramJsonObject | undefined, path: string, known: ReadonlySet<string> | null, issues: DiagramDiagnostic[]): void {
  if (!known || !extensions) {
    return;
  }
  for (const key of Object.keys(extensions)) {
    if (!known.has(key) && !DIAGRAM_RESERVED_EXTENSIONS.includes(key)) {
      issues.push(diagnostic('unavailable-extension', `${path}/extensions${pointer(key)}`, 'No part of the application reads this extension; its data is kept.'));
    }
  }
}

function symbolId(extensions: DiagramJsonObject | undefined): string | undefined {
  const reference = extensions?.['txSymbol'];
  return isPlainObject(reference) && typeof reference['id'] === 'string' ? reference['id'] : undefined;
}

function embeddedSymbolId(extensions: DiagramJsonObject | undefined): string | undefined {
  const embedded = extensions?.['txEmbeddedSymbol'];
  return isPlainObject(embedded) && typeof embedded['id'] === 'string' ? embedded['id'] : undefined;
}

/**
 * Lists content of a model the application cannot render now: unknown node types, missing symbols, unknown
 * extensions. Such records render as a placeholder and keep all their data.
 */
export function inspectDiagramRecovery(model: DiagramModel, availability: DiagramContentAvailability): readonly DiagramDiagnostic[] {
  const issues: DiagramDiagnostic[] = [];
  const types = availability.nodeTypes ? new Set([...DIAGRAM_BUILT_IN_NODE_TYPES, ...availability.nodeTypes]) : null;
  const symbols = availability.symbols ? new Set(availability.symbols) : null;
  const extensions = availability.extensions ? new Set(availability.extensions) : null;
  extensionIssues(model.extensions, '', extensions, issues);
  model.pages.forEach((page, index) => extensionIssues(page.extensions, pointer('pages', index), extensions, issues));
  model.layers.forEach((layer, index) => extensionIssues(layer.extensions, pointer('layers', index), extensions, issues));
  model.nodes.forEach((node, index) => {
    const path = pointer('nodes', index);
    if (types && !types.has(node.type)) {
      issues.push(diagnostic('unavailable-node', `${path}/type`, 'No template renders this node type; a placeholder is shown.'));
    }
    if (symbols && node.type === 'symbol') {
      const id = symbolId(node.extensions);
      if (!id || (!symbols.has(id) && embeddedSymbolId(node.extensions) !== id)) {
        issues.push(diagnostic('unavailable-symbol', `${path}/extensions/txSymbol`, 'The symbol is neither registered nor embedded; a placeholder is shown.'));
      }
    }
    extensionIssues(node.extensions, path, extensions, issues);
  });
  model.connectors.forEach((connector, index) => extensionIssues(connector.extensions, pointer('connectors', index), extensions, issues));
  return issues;
}
