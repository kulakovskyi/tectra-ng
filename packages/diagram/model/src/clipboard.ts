import type { DiagramCommand } from './commands';
import { type DiagramDiagnostic, type DiagramResult, diagnostic, failure, success } from './diagnostics';
import { DIAGRAM_IDENTITY, invertDiagramMatrix, transformDiagramPoint, unionDiagramBounds } from './geometry';
import { isPlainObject } from './json';
import type { DiagramBounds, DiagramConnector, DiagramEndpoint, DiagramModel, DiagramNode, DiagramPoint } from './model.types';
import { createDiagramModel } from './normalize';
import type { DiagramScene } from './scene';

/** Limits of clipboard text and fragments. */
export const DIAGRAM_CLIPBOARD_LIMITS = {
  /** Longest clipboard text read. */
  textLength: 8_000_000,
  /** Most nodes in one fragment. */
  nodes: 1000,
  /** Most connectors in one fragment. */
  connectors: 4000,
} as const;

/** Format tag of copied diagram content. */
export const DIAGRAM_CLIPBOARD_FORMAT = 'tectra.diagram.fragment';

/**
 * Copied diagram content: nodes and connectors with their subtrees, positions in world units of the page they came
 * from (top-level records have no parent), ends outside the copy turned into free points.
 */
export interface DiagramClipboardFragment {
  /** Always `tectra.diagram.fragment`. */
  readonly format: typeof DIAGRAM_CLIPBOARD_FORMAT;
  /** Fragment version, 1. */
  readonly version: 1;
  /** Nodes in paint order. */
  readonly nodes: readonly DiagramNode[];
  /** Connectors in paint order. */
  readonly connectors: readonly DiagramConnector[];
  /** World box of the copied top-level nodes and connectors. */
  readonly bounds: DiagramBounds;
}

/** Where pasted content goes. */
export interface DiagramPasteTarget {
  /** Page; the page of the scene by default. */
  readonly pageId: string;
  /** Layer; the first visible, unlocked layer of the page by default. */
  readonly layerId?: string;
  /** Container the content goes into. */
  readonly parentId?: string;
  /** Shift from the copied position, 24 / 24 by default. */
  readonly offset?: DiagramPoint;
  /** World point the centre of the content lands on, instead of `offset`. */
  readonly at?: DiagramPoint;
}

/** A paste ready to commit. */
export interface DiagramPastePlan {
  /** Commands of the transaction. */
  readonly commands: readonly DiagramCommand[];
  /** Ids of the new top-level nodes and connectors, to select. */
  readonly createdIds: readonly string[];
}

function endpointInside(endpoint: DiagramEndpoint, ids: ReadonlySet<string>): boolean {
  return endpoint.kind === 'node' && ids.has(endpoint.nodeId);
}

/** Copies nodes (with their subtrees) and connectors of a scene; connectors between copied nodes come along. */
export function captureDiagramClipboard(model: DiagramModel, scene: DiagramScene, ids: readonly string[]): DiagramClipboardFragment | null {
  const chosen = new Set(ids);
  const nodeIds = new Set<string>();
  for (const node of model.nodes) {
    let current: DiagramNode | undefined = node;
    while (current) {
      if (chosen.has(current.id) && scene.nodes.has(current.id)) {
        nodeIds.add(node.id);
        break;
      }
      current = current.parentId ? model.nodes.find((candidate) => candidate.id === current?.parentId) : undefined;
    }
  }
  const nodes: DiagramNode[] = [];
  for (const node of model.nodes) {
    if (!nodeIds.has(node.id)) {
      continue;
    }
    if (node.parentId && nodeIds.has(node.parentId)) {
      nodes.push(node);
      continue;
    }
    const parentTransform = node.parentId ? (scene.nodes.get(node.parentId)?.transform ?? DIAGRAM_IDENTITY) : DIAGRAM_IDENTITY;
    const origin = transformDiagramPoint(parentTransform, { x: node.bounds.x, y: node.bounds.y });
    const copy: { -readonly [K in keyof DiagramNode]?: DiagramNode[K] } = { ...node, bounds: { ...node.bounds, x: origin.x, y: origin.y } };
    delete copy.parentId;
    delete copy.attachment;
    delete copy.laneOf;
    delete copy.phaseId;
    nodes.push(copy as DiagramNode);
  }
  const connectors: DiagramConnector[] = [];
  for (const connector of model.connectors) {
    const entry = scene.connectors.get(connector.id);
    if (!entry || entry.hidden) {
      continue;
    }
    const ends = [connector.source, connector.target];
    const inside = ends.some((end) => end.kind === 'node') && ends.every((end) => end.kind === 'point' || endpointInside(end, nodeIds));
    if (!chosen.has(connector.id) && !inside) {
      continue;
    }
    const keepsParent = !!connector.parentId && nodeIds.has(connector.parentId);
    const frame = !keepsParent && connector.parentId ? (scene.nodes.get(connector.parentId)?.transform ?? DIAGRAM_IDENTITY) : DIAGRAM_IDENTITY;
    const end = (endpoint: DiagramEndpoint, point: DiagramPoint): DiagramEndpoint => {
      if (endpointInside(endpoint, nodeIds)) {
        return endpoint;
      }
      if (endpoint.kind === 'point') {
        return keepsParent ? endpoint : { kind: 'point', point: transformDiagramPoint(frame, endpoint.point) };
      }
      return { kind: 'point', point };
    };
    const copy: { -readonly [K in keyof DiagramConnector]?: DiagramConnector[K] } = { ...connector };
    delete copy.parentId;
    connectors.push({
      ...(copy as DiagramConnector),
      ...(keepsParent ? { parentId: connector.parentId } : {}),
      source: end(connector.source, entry.source.point),
      target: end(connector.target, entry.target.point),
      waypoints: keepsParent ? connector.waypoints : connector.waypoints.map((point) => transformDiagramPoint(frame, point)),
      ...(connector.controls && !keepsParent
        ? { controls: { control1: transformDiagramPoint(frame, connector.controls.control1), control2: transformDiagramPoint(frame, connector.controls.control2) } }
        : {}),
    });
  }
  if (nodes.length === 0 && connectors.length === 0) {
    return null;
  }
  const boxes = [
    ...nodes.filter((node) => !node.parentId).map((node) => scene.nodes.get(node.id)?.worldBounds as DiagramBounds),
    ...connectors.filter((connector) => !connector.parentId).map((connector) => scene.connectors.get(connector.id)?.worldBounds as DiagramBounds),
  ];
  return { format: DIAGRAM_CLIPBOARD_FORMAT, version: 1, nodes, connectors, bounds: unionDiagramBounds(boxes) as DiagramBounds };
}

/** Clipboard text of a fragment. */
export function serializeDiagramClipboard(fragment: DiagramClipboardFragment): string {
  return JSON.stringify(fragment);
}

/** Reads clipboard text written by `serializeDiagramClipboard`: checks the format, the limits and every record. */
export function parseDiagramClipboard(text: string): DiagramResult<DiagramClipboardFragment> {
  if (text.length > DIAGRAM_CLIPBOARD_LIMITS.textLength) {
    return failure([diagnostic('resource-limit', '', 'The clipboard text is too long.')]);
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return failure([diagnostic('invalid-json', '', 'The clipboard does not hold diagram content.')]);
  }
  if (!isPlainObject(value) || value['format'] !== DIAGRAM_CLIPBOARD_FORMAT) {
    return failure([diagnostic('unknown-format', '/format', 'The clipboard does not hold diagram content.')]);
  }
  if (value['version'] !== 1) {
    return failure([diagnostic('unsupported-version', '/version', 'The clipboard content has an unknown version.')]);
  }
  const nodes = value['nodes'];
  const connectors = value['connectors'];
  const bounds = value['bounds'];
  if (!Array.isArray(nodes) || !Array.isArray(connectors) || !isPlainObject(bounds)) {
    return failure([diagnostic('invalid-schema', '', 'The clipboard content is incomplete.')]);
  }
  if (nodes.length > DIAGRAM_CLIPBOARD_LIMITS.nodes || connectors.length > DIAGRAM_CLIPBOARD_LIMITS.connectors) {
    return failure([diagnostic('resource-limit', '', 'The clipboard content has too many records.')]);
  }
  const strip = (record: unknown) => {
    const copy = { ...(record as Record<string, unknown>) };
    delete copy['pageId'];
    delete copy['layerId'];
    return copy;
  };
  const checked = createDiagramModel({ nodes: nodes.map(strip), connectors: connectors.map(strip) } as never);
  if (!checked.ok) {
    return failure(checked.diagnostics);
  }
  return success({
    format: DIAGRAM_CLIPBOARD_FORMAT,
    version: 1,
    nodes: nodes as DiagramNode[],
    connectors: connectors as DiagramConnector[],
    bounds: bounds as unknown as DiagramBounds,
  });
}

function takenIds(model: DiagramModel): Set<string> {
  const taken = new Set<string>([model.id, ...model.pages.map((page) => page.id), ...model.layers.map((layer) => layer.id)]);
  for (const node of model.nodes) {
    taken.add(node.id);
    node.ports.forEach((port) => taken.add(port.id));
    node.labels.forEach((label) => taken.add(label.id));
    node.compartments?.forEach((compartment) => {
      taken.add(compartment.id);
      compartment.rows.forEach((row) => taken.add(row.id));
    });
  }
  for (const connector of model.connectors) {
    taken.add(connector.id);
    connector.labels.forEach((label) => taken.add(label.id));
  }
  return taken;
}

function fresh(id: string, taken: Set<string>): string {
  const base = id.replace(/-copy(-\d+)?$/, '');
  let next = `${base}-copy`;
  for (let suffix = 2; taken.has(next); suffix += 1) {
    next = `${base}-copy-${suffix}`;
  }
  taken.add(next);
  return next.length <= 128 ? next : fresh(`c${taken.size}`, taken);
}

/**
 * Plans a paste: every node, port, label, compartment row and connector gets a new id, references inside the
 * fragment follow, and the content lands on the target page, layer and container at an offset or a point.
 */
export function planDiagramPaste(model: DiagramModel, scene: DiagramScene, fragment: DiagramClipboardFragment, target: DiagramPasteTarget): DiagramResult<DiagramPastePlan> {
  const problems: DiagramDiagnostic[] = [];
  const layers = model.layers.filter((layer) => layer.pageId === target.pageId);
  const layer = target.layerId ? layers.find((candidate) => candidate.id === target.layerId) : layers.find((candidate) => candidate.visible !== false && !candidate.locked);
  if (!layer || layer.locked) {
    problems.push(diagnostic('invalid-command', '/layerId', 'There is no unlocked layer to paste on.'));
  }
  const parent = target.parentId ? scene.nodes.get(target.parentId) : undefined;
  if (target.parentId && (!parent || parent.node.frame)) {
    problems.push(diagnostic('invalid-reference', '/parentId', 'The paste target is not a container on this page.'));
  }
  if (problems.length > 0 || !layer) {
    return failure(problems);
  }
  const taken = takenIds(model);
  const map = new Map<string, string>();
  const remap = (id: string) => {
    const next = map.get(id) ?? fresh(id, taken);
    map.set(id, next);
    return next;
  };
  const shift = target.at
    ? { x: target.at.x - (fragment.bounds.x + fragment.bounds.width / 2), y: target.at.y - (fragment.bounds.y + fragment.bounds.height / 2) }
    : (target.offset ?? { x: 24, y: 24 });
  const toParent = invertDiagramMatrix(parent?.transform ?? DIAGRAM_IDENTITY) ?? DIAGRAM_IDENTITY;
  const place = (point: DiagramPoint) => transformDiagramPoint(toParent, { x: point.x + shift.x, y: point.y + shift.y });
  fragment.nodes.forEach((node) => remap(node.id));
  const ownership = { pageId: target.pageId, layerId: layer.id };
  const nodes = fragment.nodes.map((node): DiagramNode => {
    const top = !node.parentId || !map.has(node.parentId);
    const origin = top ? place({ x: node.bounds.x, y: node.bounds.y }) : { x: node.bounds.x, y: node.bounds.y };
    const ports = node.ports.map((port) => ({ ...port, id: remap(port.id) }));
    const portIds = new Map(node.ports.map((port, index) => [port.id, ports[index].id]));
    return {
      ...node,
      ...ownership,
      id: map.get(node.id) as string,
      ...(top ? (parent ? { parentId: parent.id } : { parentId: undefined }) : { parentId: map.get(node.parentId as string) }),
      bounds: { ...node.bounds, x: origin.x, y: origin.y },
      ports,
      labels: node.labels.map((label) => ({ ...label, id: remap(label.id) })),
      ...(node.compartments
        ? {
            compartments: node.compartments.map((compartment) => ({
              ...compartment,
              id: remap(compartment.id),
              rows: compartment.rows.map((row) => ({
                ...row,
                id: remap(row.id),
                ...(row.leftPortId ? { leftPortId: portIds.get(row.leftPortId) ?? row.leftPortId } : {}),
                ...(row.rightPortId ? { rightPortId: portIds.get(row.rightPortId) ?? row.rightPortId } : {}),
              })),
            })),
          }
        : {}),
    } as DiagramNode;
  });
  const portMap = new Map<string, string>();
  fragment.nodes.forEach((node, index) => node.ports.forEach((port, portIndex) => portMap.set(port.id, nodes[index].ports[portIndex].id)));
  const connectors = fragment.connectors.map((connector): DiagramConnector => {
    const top = !connector.parentId || !map.has(connector.parentId);
    const point = (value: DiagramPoint) => (top ? place(value) : value);
    const end = (endpoint: DiagramEndpoint): DiagramEndpoint => {
      if (endpoint.kind === 'point') {
        return { kind: 'point', point: point(endpoint.point) };
      }
      return { kind: 'node', nodeId: map.get(endpoint.nodeId) ?? endpoint.nodeId, ...(endpoint.portId ? { portId: portMap.get(endpoint.portId) ?? endpoint.portId } : {}) };
    };
    return {
      ...connector,
      ...ownership,
      id: remap(connector.id),
      ...(top ? (parent ? { parentId: parent.id } : { parentId: undefined }) : { parentId: map.get(connector.parentId as string) }),
      source: end(connector.source),
      target: end(connector.target),
      waypoints: connector.waypoints.map(point),
      labels: connector.labels.map((label) => ({ ...label, id: remap(label.id) })),
      ...(connector.controls ? { controls: { control1: point(connector.controls.control1), control2: point(connector.controls.control2) } } : {}),
    };
  });
  const clean = <T extends object>(record: T): T => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as T;
  const commands: DiagramCommand[] = [
    ...nodes.map((node): DiagramCommand => ({ kind: 'add', collection: 'nodes', record: clean(node) })),
    ...connectors.map((connector): DiagramCommand => ({ kind: 'add', collection: 'connectors', record: clean(connector) })),
  ];
  const createdIds = [
    ...nodes.filter((node, index) => !fragment.nodes[index].parentId || !map.has(fragment.nodes[index].parentId as string)).map((node) => node.id),
    ...connectors.filter((_, index) => !fragment.connectors[index].parentId || !map.has(fragment.connectors[index].parentId as string)).map((connector) => connector.id),
  ];
  return success({ commands, createdIds });
}
