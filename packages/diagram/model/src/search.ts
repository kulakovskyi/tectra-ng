import type { DiagramConnector, DiagramModel, DiagramNode } from './model.types';

/** A search over one page. */
export interface DiagramSemanticQuery {
  /** Text to find, case and accent insensitive; up to 200 characters; empty lists everything. */
  readonly search?: string;
  /** First result to return, 0 by default. */
  readonly offset?: number;
  /** Most results, 20 by default and 50 at most. */
  readonly limit?: number;
  /** Whether a record can be shown now (collapsed containers, hidden layers); unavailable results say why. */
  readonly isVisible?: (id: string) => boolean;
}

/** One result of a page search. */
export interface DiagramSemanticEntry {
  /** Record id. */
  readonly id: string;
  /** `node` or `connector`. */
  readonly kind: 'node' | 'connector';
  /** Name: `data.title`, the first label or the id. */
  readonly name: string;
  /** Where it sits: its layer and its containers. */
  readonly context: string;
  /** What it connects: the ends of a connector, the number of links of a node. */
  readonly relationship: string;
  /** Whether it can be revealed now. */
  readonly available: boolean;
  /** Why it cannot. */
  readonly unavailableReason?: 'hidden-layer' | 'collapsed' | 'not-visible';
}

/** Results of a page search. */
export interface DiagramSemanticResult {
  /** Name of the page. */
  readonly pageName: string;
  /** Records on the page. */
  readonly total: number;
  /** Records that match. */
  readonly matching: number;
  /** Offset of the first entry. */
  readonly offset: number;
  /** Results in model order: nodes, then connectors. */
  readonly entries: readonly DiagramSemanticEntry[];
}

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** Name of a node: its `data.title`, its first label or its id. */
export function diagramRecordName(record: DiagramNode | DiagramConnector): string {
  const title = record.data?.['title'];
  if (typeof title === 'string' && title.trim()) {
    return title.trim();
  }
  const label = record.labels.find((item) => item.text.trim());
  return label ? label.text.trim() : record.id;
}

/**
 * Searches one page without rendering it: names, labels, port ids and titles, record ids, layer names, container
 * names and the text of connected items. Every word must match.
 */
export function queryDiagramSemanticPage(model: DiagramModel, pageId: string, query: DiagramSemanticQuery = {}): DiagramSemanticResult {
  const page = model.pages.find((candidate) => candidate.id === pageId);
  const nodes = model.nodes.filter((node) => node.pageId === pageId);
  const connectors = model.connectors.filter((connector) => connector.pageId === pageId);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const layers = new Map(model.layers.map((layer) => [layer.id, layer]));
  const words = fold((query.search ?? '').trim().slice(0, 200))
    .split(/\s+/)
    .filter(Boolean);
  const ancestors = (node: DiagramNode | DiagramConnector) => {
    const names: string[] = [];
    let current = node.parentId ? byId.get(node.parentId) : undefined;
    while (current) {
      names.push(diagramRecordName(current));
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return names;
  };
  const endName = (end: DiagramConnector['source']) => (end.kind === 'node' ? diagramRecordName(byId.get(end.nodeId) ?? ({ id: end.nodeId, labels: [] } as unknown as DiagramNode)) : 'a free point');
  const entries: DiagramSemanticEntry[] = [];
  const consider = (record: DiagramNode | DiagramConnector, kind: 'node' | 'connector') => {
    const layer = layers.get(record.layerId);
    const parents = ancestors(record);
    const name = diagramRecordName(record);
    let relationship: string;
    let linked: string[];
    if (kind === 'connector') {
      const connector = record as DiagramConnector;
      relationship = `${endName(connector.source)} → ${endName(connector.target)}`;
      linked = [endName(connector.source), endName(connector.target)];
    } else {
      const links = connectors.filter((connector) => [connector.source, connector.target].some((end) => end.kind === 'node' && end.nodeId === record.id));
      relationship = `${links.length} connection${links.length === 1 ? '' : 's'}`;
      linked = links.flatMap((connector) => [diagramRecordName(connector), endName(connector.source), endName(connector.target)]);
    }
    const ports = kind === 'node' ? (record as DiagramNode).ports.flatMap((port) => [port.id, typeof port.data?.['title'] === 'string' ? (port.data['title'] as string) : '']) : [];
    const haystack = fold([name, record.id, ...record.labels.map((label) => label.text), ...ports, layer?.name ?? '', ...parents, ...linked].join(' '));
    if (!words.every((word) => haystack.includes(word))) {
      return;
    }
    let reason: DiagramSemanticEntry['unavailableReason'];
    if (layer?.visible === false) {
      reason = 'hidden-layer';
    } else if (parents.length > 0 && kind === 'node' && (() => {
      let current = record.parentId ? byId.get(record.parentId) : undefined;
      while (current) {
        if (current.container?.collapsed) {
          return true;
        }
        current = current.parentId ? byId.get(current.parentId) : undefined;
      }
      return false;
    })()) {
      reason = 'collapsed';
    } else if (query.isVisible && !query.isVisible(record.id)) {
      reason = 'not-visible';
    }
    entries.push({
      id: record.id,
      kind,
      name,
      context: [layer?.name ?? '', ...parents].filter(Boolean).join(' › '),
      relationship,
      available: !reason,
      ...(reason ? { unavailableReason: reason } : {}),
    });
  };
  nodes.forEach((node) => consider(node, 'node'));
  connectors.forEach((connector) => consider(connector, 'connector'));
  const limit = Math.min(50, Math.max(1, Math.floor(query.limit ?? 20) || 20));
  const lastPage = entries.length === 0 ? 0 : Math.floor((entries.length - 1) / limit) * limit;
  const offset = Math.min(Math.max(0, Math.floor(query.offset ?? 0)), lastPage);
  return { pageName: page?.name ?? pageId, total: nodes.length + connectors.length, matching: entries.length, offset, entries: entries.slice(offset, offset + limit) };
}
