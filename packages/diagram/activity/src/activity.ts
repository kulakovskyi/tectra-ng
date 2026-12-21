import { type DiagramConnector, type DiagramJsonObject, type DiagramModel, type DiagramNode, type DiagramNotationIssue, type DiagramNotationModule, type DiagramStore, type DiagramSymbolGraphic, diagramNotationData, withDiagramNotation } from '@tectra-ng/diagram/model';
import {
  type DiagramNotationDefinition,
  type DiagramNotationEditResult,
  type DiagramNotationField,
  commitDiagramNotationEdit,
  createDiagramNotationSymbolNode,
  freeDiagramNotationId,
  glyphCircle,
  glyphPath,
  glyphRect,
  rejectDiagramNotationEdit,
} from '@tectra-ng/diagram/notation';

/** Module id of UML activity diagrams. */
export const DIAGRAM_ACTIVITY_MODULE = 'uml-activity';

/** Data of an activity node. */
export type DiagramActivityNode =
  | { readonly kind: 'action'; readonly name: string; readonly call?: string }
  | { readonly kind: 'accept'; readonly name: string; readonly time?: boolean }
  | { readonly kind: 'send'; readonly name: string }
  | { readonly kind: 'initial' }
  | { readonly kind: 'final' }
  | { readonly kind: 'flow-final' }
  | { readonly kind: 'decision'; readonly name?: string }
  | { readonly kind: 'merge' }
  | { readonly kind: 'fork' }
  | { readonly kind: 'join'; readonly spec?: string }
  | { readonly kind: 'object'; readonly name: string; readonly type?: string; readonly state?: string }
  | { readonly kind: 'pin'; readonly name: string; readonly direction: 'input' | 'output' }
  | { readonly kind: 'structured'; readonly name: string; readonly mode?: 'structured' | 'loop' | 'conditional' | 'expansion' }
  | { readonly kind: 'note'; readonly text: string };

/** Data of an activity edge. */
export type DiagramActivityEdge = { readonly kind: 'control'; readonly guard?: string; readonly weight?: string } | { readonly kind: 'object'; readonly guard?: string } | { readonly kind: 'exception'; readonly type?: string };

const SIZES: Record<DiagramActivityNode['kind'], { width: number; height: number }> = {
  action: { width: 130, height: 56 },
  accept: { width: 130, height: 56 },
  send: { width: 130, height: 56 },
  initial: { width: 28, height: 28 },
  final: { width: 30, height: 30 },
  'flow-final': { width: 28, height: 28 },
  decision: { width: 40, height: 40 },
  merge: { width: 40, height: 40 },
  fork: { width: 100, height: 8 },
  join: { width: 100, height: 8 },
  object: { width: 120, height: 50 },
  pin: { width: 14, height: 14 },
  structured: { width: 320, height: 180 },
  note: { width: 160, height: 56 },
};

const EXECUTABLE = new Set(['action', 'accept', 'send', 'structured']);

/** The node data of a record, or `null`. */
export function readDiagramActivityNode(node: Pick<DiagramNode, 'extensions'>): DiagramActivityNode | null {
  const data = diagramNotationData(node, DIAGRAM_ACTIVITY_MODULE);
  return data && (data['kind'] as string) in SIZES ? (data as unknown as DiagramActivityNode) : null;
}

/** The edge data of a connector, or `null`. */
export function readDiagramActivityEdge(connector: Pick<DiagramConnector, 'extensions'>): DiagramActivityEdge | null {
  const data = diagramNotationData(connector, DIAGRAM_ACTIVITY_MODULE);
  return data && ['control', 'object', 'exception'].includes(data['kind'] as string) ? (data as unknown as DiagramActivityEdge) : null;
}

/** The graphics of an activity node at a size. */
export function diagramActivityGraphics(node: DiagramActivityNode, width: number, height: number): DiagramSymbolGraphic[] {
  switch (node.kind) {
    case 'action':
      return [glyphRect(0.75, 0.75, width - 1.5, height - 1.5, 'body', 12), ...(node.call ? [glyphPath([{ x: width - 18, y: height - 16 }, { x: width - 18, y: height - 6 }], false, 'line', 1.2), glyphPath([{ x: width - 24, y: height - 6 }, { x: width - 24, y: height - 11 }, { x: width - 12, y: height - 11 }, { x: width - 12, y: height - 6 }], false, 'line', 1.2)] : [])];
    case 'accept':
      return node.time
        ? [glyphPath([{ x: width / 2 - 12, y: 2 }, { x: width / 2 + 12, y: 2 }, { x: width / 2 - 12, y: height - 2 }, { x: width / 2 + 12, y: height - 2 }], true, 'body')]
        : [glyphPath([{ x: 1, y: 1 }, { x: width - 1, y: 1 }, { x: width - 1, y: height - 1 }, { x: 1, y: height - 1 }, { x: 18, y: height / 2 }], true, 'body')];
    case 'send':
      return [glyphPath([{ x: 1, y: 1 }, { x: width - 18, y: 1 }, { x: width - 1, y: height / 2 }, { x: width - 18, y: height - 1 }, { x: 1, y: height - 1 }], true, 'body')];
    case 'initial':
      return [glyphCircle(width / 2, height / 2, width / 2 - 1, 'solid')];
    case 'final':
      return [glyphCircle(width / 2, height / 2, width / 2 - 1, 'body', 1.5), glyphCircle(width / 2, height / 2, width / 2 - 6, 'solid')];
    case 'flow-final': {
      const r = width / 2 - 1;
      const d = r * 0.7;
      return [glyphCircle(width / 2, height / 2, r, 'body', 1.5), glyphPath([{ x: width / 2 - d, y: height / 2 - d }, { x: width / 2 + d, y: height / 2 + d }], false, 'line', 1.5), glyphPath([{ x: width / 2 + d, y: height / 2 - d }, { x: width / 2 - d, y: height / 2 + d }], false, 'line', 1.5)];
    }
    case 'decision':
    case 'merge':
      return [glyphPath([{ x: width / 2, y: 1 }, { x: width - 1, y: height / 2 }, { x: width / 2, y: height - 1 }, { x: 1, y: height / 2 }], true, 'body')];
    case 'fork':
    case 'join':
      return [glyphRect(0, 0, width, height, 'solid', 2, 1)];
    case 'object':
      return [glyphRect(0.75, 0.75, width - 1.5, height - 1.5, 'body', 0)];
    case 'pin':
      return [glyphRect(0.75, 0.75, width - 1.5, height - 1.5, 'body', 0), glyphPath(node.direction === 'input' ? [{ x: 3, y: height / 2 }, { x: width - 3, y: height / 2 }] : [{ x: width / 2, y: 3 }, { x: width / 2, y: height - 3 }], false, 'line', 1)];
    case 'structured':
      return [glyphRect(0.75, 0.75, width - 1.5, height - 1.5, 'line', 12, 1.5, [6, 4])];
    default:
      return [glyphPath([{ x: 1, y: 1 }, { x: width - 14, y: 1 }, { x: width - 1, y: 14 }, { x: width - 1, y: height - 1 }, { x: 1, y: height - 1 }], true, 'body', 1.2), glyphPath([{ x: width - 14, y: 1 }, { x: width - 14, y: 14 }, { x: width - 1, y: 14 }], false, 'line', 1)];
  }
}

function labelOf(node: DiagramActivityNode): { text: string; placement: 'inside' | 'below' | 'top' } | undefined {
  switch (node.kind) {
    case 'action':
    case 'accept':
    case 'send':
      return { text: node.name, placement: node.kind === 'accept' && node.time ? 'below' : 'inside' };
    case 'object':
      return { text: `${node.name}${node.type ? `: ${node.type}` : ''}${node.state ? `\n[${node.state}]` : ''}`, placement: 'inside' };
    case 'pin':
      return { text: node.name, placement: 'below' };
    case 'structured':
      return { text: `«${node.mode ?? 'structured'}» ${node.name}`, placement: 'top' };
    case 'note':
      return { text: node.text, placement: 'inside' };
    case 'decision':
      return node.name ? { text: node.name, placement: 'below' } : undefined;
    case 'join':
      return node.spec ? { text: `{joinSpec = ${node.spec}}`, placement: 'below' } : undefined;
    default:
      return undefined;
  }
}

/** The node of an activity element. */
export function createDiagramActivityNode(input: { readonly id: string; readonly pageId: string; readonly layerId: string; readonly x: number; readonly y: number; readonly width?: number; readonly height?: number; readonly data: DiagramActivityNode; readonly parentId?: string; readonly attachment?: DiagramNode['attachment']; readonly extensions?: DiagramJsonObject }): DiagramNode {
  const size = SIZES[input.data.kind];
  const width = input.width ?? size.width;
  const height = input.height ?? size.height;
  const node = createDiagramNotationSymbolNode({
    id: input.id,
    pageId: input.pageId,
    layerId: input.layerId,
    bounds: { x: input.x, y: input.y, width, height },
    module: DIAGRAM_ACTIVITY_MODULE,
    data: input.data as unknown as DiagramJsonObject,
    symbolId: `tectra.activity.${input.data.kind}`,
    symbolName: input.data.kind,
    graphics: diagramActivityGraphics(input.data, width, height),
    boundary: input.data.kind === 'initial' || input.data.kind === 'final' || input.data.kind === 'flow-final' ? 'ellipse' : input.data.kind === 'decision' || input.data.kind === 'merge' ? 'diamond' : 'rectangle',
    ...(labelOf(input.data) ? { label: labelOf(input.data) } : {}),
    ...(input.parentId ? { parentId: input.parentId } : {}),
    ...(input.attachment ? { attachment: input.attachment } : {}),
    extensions: input.extensions,
  });
  return input.data.kind === 'structured' ? { ...node, container: { sizing: 'fixed' } } : node;
}

/** The connector of an activity edge: an arrow with its guard; exception handlers draw a lightning line. */
export function createDiagramActivityEdge(input: { readonly id: string; readonly pageId: string; readonly layerId: string; readonly sourceId: string; readonly targetId: string; readonly data: DiagramActivityEdge; readonly extensions?: DiagramJsonObject }): DiagramConnector {
  const { data, id } = input;
  const text = data.kind === 'exception' ? data.type : [data.guard ? `[${data.guard}]` : '', data.kind === 'control' && data.weight ? `{weight = ${data.weight}}` : ''].filter(Boolean).join(' ');
  return {
    id,
    type: data.kind === 'exception' ? 'polyline' : 'orthogonal',
    pageId: input.pageId,
    layerId: input.layerId,
    source: { kind: 'node', nodeId: input.sourceId },
    target: { kind: 'node', nodeId: input.targetId },
    waypoints: [],
    labels: text ? [data.kind === 'exception' ? { id: `${id}.label`, text, position: { x: 0, y: 0 }, path: { fraction: 0.5, offset: -20, rotate: 'upright' } } : { id: `${id}.label`, text, position: { x: 0, y: -10 }, path: { fraction: 0.5 } }] : [],
    targetDecorator: { kind: 'open-arrow', size: 10 },
    ...(data.kind === 'object' ? { strokeDash: [6, 4] } : {}),
    ...(data.kind === 'exception' ? { midpointAdornment: { outline: [{ x: -12, y: -10 }, { x: 3, y: -1.5 }, { x: -2.5, y: 1.5 }, { x: 12, y: 10 }, { x: -3, y: 1.5 }, { x: 2.5, y: -1.5 }], fill: 'line' as const, align: 'path' as const } } : {}),
    extensions: withDiagramNotation(input.extensions, DIAGRAM_ACTIVITY_MODULE, 1, data as unknown as DiagramJsonObject),
  };
}

const KIND_KEYS: Record<DiagramActivityNode['kind'], readonly string[]> = {
  action: ['call'],
  accept: ['time'],
  send: [],
  initial: [],
  final: [],
  'flow-final': [],
  decision: [],
  merge: [],
  fork: [],
  join: ['spec'],
  object: ['type', 'state'],
  pin: ['direction'],
  structured: ['mode'],
  note: [],
};

function validNode(data: DiagramJsonObject): boolean {
  const kind = data['kind'] as DiagramActivityNode['kind'];
  const extra = KIND_KEYS[kind];
  if (!extra) {
    return false;
  }
  const named = ['action', 'accept', 'send', 'object', 'pin', 'structured'].includes(kind) || kind === 'decision';
  const allowed = new Set(['kind', ...(named ? ['name'] : []), ...(kind === 'note' ? ['text'] : []), ...extra]);
  if (Object.keys(data).some((key) => !allowed.has(key))) {
    return false;
  }
  const strings = ['name', 'call', 'spec', 'type', 'state', 'text'];
  if (strings.some((key) => data[key] !== undefined && (typeof data[key] !== 'string' || (data[key] as string).length > 1024))) {
    return false;
  }
  if (kind !== 'decision' && named && typeof data['name'] !== 'string') {
    return false;
  }
  if (kind === 'note' && typeof data['text'] !== 'string') {
    return false;
  }
  if (data['time'] !== undefined && typeof data['time'] !== 'boolean') {
    return false;
  }
  if (kind === 'pin' && data['direction'] !== 'input' && data['direction'] !== 'output') {
    return false;
  }
  return data['mode'] === undefined || ['structured', 'loop', 'conditional', 'expansion'].includes(data['mode'] as string);
}

/** Rules of activity diagrams: valid nodes and edges, no edge into an initial node or out of a final node, pins on actions, exception handlers between executable nodes, object flows touching object nodes or pins. */
export function createDiagramActivityModule(): DiagramNotationModule {
  return {
    id: DIAGRAM_ACTIVITY_MODULE,
    version: 1,
    validate(model) {
      const issues: DiagramNotationIssue[] = [];
      const nodes = new Map<string, DiagramActivityNode>();
      for (const node of model.nodes) {
        const data = diagramNotationData(node, DIAGRAM_ACTIVITY_MODULE);
        if (!data) {
          continue;
        }
        if (!validNode(data)) {
          issues.push({ id: node.id, message: `${node.id}: the activity node data is not valid.` });
          continue;
        }
        nodes.set(node.id, data as unknown as DiagramActivityNode);
        if (data['kind'] === 'pin') {
          const owner = node.attachment ? model.nodes.find((candidate) => candidate.id === node.attachment?.nodeId) : undefined;
          const ownerData = owner ? (diagramNotationData(owner, DIAGRAM_ACTIVITY_MODULE) as unknown as DiagramActivityNode | null) : null;
          if (!ownerData || !EXECUTABLE.has(ownerData.kind)) {
            issues.push({ id: node.id, message: `${node.id}: a pin sits on the border of an action.` });
          }
        }
      }
      for (const connector of model.connectors) {
        const data = diagramNotationData(connector, DIAGRAM_ACTIVITY_MODULE);
        if (!data) {
          continue;
        }
        const kind = data['kind'];
        const keys = kind === 'control' ? ['kind', 'guard', 'weight'] : kind === 'object' ? ['kind', 'guard'] : kind === 'exception' ? ['kind', 'type'] : null;
        if (!keys || Object.keys(data).some((key) => !keys.includes(key)) || ['guard', 'weight', 'type'].some((key) => data[key] !== undefined && typeof data[key] !== 'string')) {
          issues.push({ id: connector.id, message: `${connector.id}: the activity edge data is not valid.` });
          continue;
        }
        const source = connector.source.kind === 'node' ? nodes.get(connector.source.nodeId) : undefined;
        const target = connector.target.kind === 'node' ? nodes.get(connector.target.nodeId) : undefined;
        if (!source || !target) {
          issues.push({ id: connector.id, message: `${connector.id}: both ends of an edge are activity nodes.` });
        } else if (target.kind === 'initial') {
          issues.push({ id: connector.id, message: `${connector.id}: nothing flows into an initial node.` });
        } else if (source.kind === 'final' || source.kind === 'flow-final') {
          issues.push({ id: connector.id, message: `${connector.id}: nothing flows out of a final node.` });
        } else if (kind === 'exception' && (!EXECUTABLE.has(source.kind) || !EXECUTABLE.has(target.kind))) {
          issues.push({ id: connector.id, message: `${connector.id}: an exception handler joins two actions.` });
        } else if (kind === 'object' && ![source, target].some((end) => end.kind === 'object' || end.kind === 'pin')) {
          issues.push({ id: connector.id, message: `${connector.id}: an object flow starts or ends at an object node or a pin.` });
        } else if (source.kind === 'note' || target.kind === 'note') {
          issues.push({ id: connector.id, message: `${connector.id}: notes are not part of the flow.` });
        }
      }
      return issues;
    },
    warnings(model) {
      const warnings: DiagramNotationIssue[] = [];
      const ins = new Map<string, number>();
      const outs = new Map<string, number>();
      for (const connector of model.connectors) {
        if (readDiagramActivityEdge(connector) && connector.source.kind === 'node' && connector.target.kind === 'node') {
          outs.set(connector.source.nodeId, (outs.get(connector.source.nodeId) ?? 0) + 1);
          ins.set(connector.target.nodeId, (ins.get(connector.target.nodeId) ?? 0) + 1);
        }
      }
      let initials = 0;
      for (const node of model.nodes) {
        const data = readDiagramActivityNode(node);
        if (!data || data.kind === 'note' || data.kind === 'pin' || data.kind === 'structured') {
          continue;
        }
        const incoming = ins.get(node.id) ?? 0;
        const outgoing = outs.get(node.id) ?? 0;
        if (data.kind === 'initial') {
          initials += 1;
        }
        if ((data.kind === 'action' || data.kind === 'accept' || data.kind === 'send' || data.kind === 'object') && !data.name.trim()) {
          warnings.push({ id: node.id, message: 'The node has no name.' });
        }
        if (data.kind !== 'initial' && data.kind !== 'accept' && incoming === 0) {
          warnings.push({ id: node.id, message: 'Nothing reaches the node.' });
        }
        if (data.kind !== 'final' && data.kind !== 'flow-final' && outgoing === 0) {
          warnings.push({ id: node.id, message: 'The node leads nowhere.' });
        }
        if ((data.kind === 'decision' || data.kind === 'fork') && outgoing < 2) {
          warnings.push({ id: node.id, message: `The ${data.kind} has fewer than two outgoing edges.` });
        }
        if ((data.kind === 'merge' || data.kind === 'join') && incoming < 2) {
          warnings.push({ id: node.id, message: `The ${data.kind} has fewer than two incoming edges.` });
        }
      }
      if (model.nodes.some((node) => readDiagramActivityNode(node)) && initials === 0) {
        warnings.push({ id: '', message: 'The activity has no initial node.' });
      }
      return warnings;
    },
  };
}

function taken(model: DiagramModel): (id: string) => boolean {
  const ids = new Set<string>([...model.nodes.map((node) => node.id), ...model.connectors.map((connector) => connector.id)]);
  model.nodes.forEach((node) => node.labels.forEach((label) => ids.add(label.id)));
  model.connectors.forEach((connector) => connector.labels.forEach((label) => ids.add(label.id)));
  return (id) => ids.has(id);
}

/** Edits of an activity diagram; every call is one transaction and one undo step. */
export class DiagramActivityEditor {
  constructor(
    /** The store edits go to. */
    readonly store: DiagramStore,
  ) {}

  /** Adds a node at a point, inside a partition lane or structured node with `parentId`. */
  add(input: { readonly data: DiagramActivityNode; readonly x: number; readonly y: number; readonly id?: string; readonly parentId?: string; readonly pageId?: string; readonly width?: number; readonly height?: number }): DiagramNotationEditResult {
    const model = this.store.getSnapshot();
    const parent = input.parentId ? model.nodes.find((node) => node.id === input.parentId) : undefined;
    const pageId = parent?.pageId ?? input.pageId ?? model.pages[0].id;
    const layerId = parent?.layerId ?? model.layers.find((layer) => layer.pageId === pageId)?.id ?? model.layers[0].id;
    const id = input.id ?? freeDiagramNotationId(taken(model), input.data.kind);
    return commitDiagramNotationEdit(this.store, [{ kind: 'add', collection: 'nodes', record: createDiagramActivityNode({ id, pageId, layerId, x: input.x, y: input.y, width: input.width, height: input.height, data: input.data, ...(input.parentId ? { parentId: input.parentId } : {}) }) }], [id]);
  }

  /** Adds a pin on a side of an action. */
  addPin(actionId: string, name: string, direction: 'input' | 'output', side: 'top' | 'right' | 'bottom' | 'left' = direction === 'input' ? 'left' : 'right', offset = 0.5, id?: string): DiagramNotationEditResult {
    const action = this.store.getRecord('nodes', actionId);
    if (!action) {
      return rejectDiagramNotationEdit(`${actionId} does not exist.`);
    }
    const pinId = id ?? freeDiagramNotationId(taken(this.store.getSnapshot()), `${actionId}-pin`);
    const { width, height } = action.bounds;
    const centre = side === 'top' ? { x: width * offset, y: 0 } : side === 'bottom' ? { x: width * offset, y: height } : side === 'left' ? { x: 0, y: height * offset } : { x: width, y: height * offset };
    const node = createDiagramActivityNode({ id: pinId, pageId: action.pageId, layerId: action.layerId, x: centre.x - 7, y: centre.y - 7, data: { kind: 'pin', name, direction }, parentId: actionId, attachment: { nodeId: actionId, side, offset } });
    return commitDiagramNotationEdit(this.store, [{ kind: 'add', collection: 'nodes', record: node }], [pinId]);
  }

  /** Changes a node and redraws it. */
  update(id: string, changes: Record<string, unknown>): DiagramNotationEditResult {
    const node = this.store.getRecord('nodes', id);
    const data = node ? readDiagramActivityNode(node) : null;
    if (!node || !data) {
      return rejectDiagramNotationEdit(`${id} is not an activity node.`);
    }
    const next: Record<string, unknown> = { ...data, ...changes, kind: data.kind };
    for (const key of Object.keys(next)) {
      if ((next[key] === '' || next[key] === false || next[key] === undefined) && key !== 'name' && key !== 'text') {
        delete next[key];
      }
    }
    const record = createDiagramActivityNode({ id, pageId: node.pageId, layerId: node.layerId, x: node.bounds.x, y: node.bounds.y, width: node.bounds.width, height: node.bounds.height, data: next as unknown as DiagramActivityNode, ...(node.parentId ? { parentId: node.parentId } : {}), ...(node.attachment ? { attachment: node.attachment } : {}) });
    return commitDiagramNotationEdit(this.store, [{ kind: 'replace', collection: 'nodes', record: { ...node, ...record, extensions: { ...node.extensions, ...record.extensions } } }]);
  }

  /** Connects two nodes. */
  connect(input: { readonly sourceId: string; readonly targetId: string; readonly data?: DiagramActivityEdge; readonly id?: string }): DiagramNotationEditResult {
    const source = this.store.getRecord('nodes', input.sourceId);
    if (!source || !this.store.getRecord('nodes', input.targetId)) {
      return rejectDiagramNotationEdit('Both ends of an edge are nodes.');
    }
    const id = input.id ?? freeDiagramNotationId(taken(this.store.getSnapshot()), `${input.sourceId}-${input.targetId}`);
    return commitDiagramNotationEdit(this.store, [{ kind: 'add', collection: 'connectors', record: createDiagramActivityEdge({ id, pageId: source.pageId, layerId: source.layerId, sourceId: input.sourceId, targetId: input.targetId, data: input.data ?? { kind: 'control' } }) }], [id]);
  }

  /** Changes an edge. */
  updateEdge(id: string, changes: Record<string, unknown>): DiagramNotationEditResult {
    const connector = this.store.getRecord('connectors', id);
    const data = connector ? readDiagramActivityEdge(connector) : null;
    if (!connector || !data || connector.source.kind !== 'node' || connector.target.kind !== 'node') {
      return rejectDiagramNotationEdit(`${id} is not an activity edge.`);
    }
    const next: Record<string, unknown> = { ...data, ...changes, kind: data.kind };
    for (const key of Object.keys(next)) {
      if (next[key] === '' || next[key] === undefined) {
        delete next[key];
      }
    }
    const record = createDiagramActivityEdge({ id, pageId: connector.pageId, layerId: connector.layerId, sourceId: connector.source.nodeId, targetId: connector.target.nodeId, data: next as unknown as DiagramActivityEdge, extensions: connector.extensions });
    return commitDiagramNotationEdit(this.store, [{ kind: 'replace', collection: 'connectors', record: { ...connector, ...record } }]);
  }
}

const TITLES: Record<DiagramActivityNode['kind'], string> = { action: 'Action', accept: 'Accept event', send: 'Send signal', initial: 'Initial node', final: 'Activity final', 'flow-final': 'Flow final', decision: 'Decision', merge: 'Merge', fork: 'Fork', join: 'Join', object: 'Object node', pin: 'Pin', structured: 'Structured node', note: 'Note' };

function nodeFields(data: DiagramActivityNode): DiagramNotationField[] {
  const value = data as unknown as Record<string, string | boolean | undefined>;
  const text = (key: string, label: string): DiagramNotationField => ({ kind: 'text', key, label, value: String(value[key] ?? '') });
  switch (data.kind) {
    case 'action':
      return [text('name', 'Name'), text('call', 'Calls activity')];
    case 'accept':
      return [text('name', 'Name'), { kind: 'toggle', key: 'time', label: 'Time event', value: data.time ?? false }];
    case 'send':
    case 'decision':
      return [text('name', 'Name')];
    case 'join':
      return [text('spec', 'Join specification')];
    case 'object':
      return [text('name', 'Name'), text('type', 'Type'), text('state', 'State')];
    case 'pin':
      return [text('name', 'Name'), { kind: 'select', key: 'direction', label: 'Direction', value: data.direction, options: [{ label: 'Input', value: 'input' }, { label: 'Output', value: 'output' }] }];
    case 'structured':
      return [text('name', 'Name'), { kind: 'select', key: 'mode', label: 'Kind', value: data.mode ?? 'structured', options: ['structured', 'loop', 'conditional', 'expansion'].map((mode) => ({ label: mode[0].toUpperCase() + mode.slice(1), value: mode })) }];
    case 'note':
      return [{ kind: 'text', key: 'text', label: 'Text', value: data.text, multiline: true }];
    default:
      return [];
  }
}

/** Activity diagrams for `tx-diagram-notation-inspector`. */
export function createDiagramActivityNotation(): DiagramNotationDefinition {
  const module = createDiagramActivityModule();
  const all = module.warnings as (model: DiagramModel) => readonly DiagramNotationIssue[];
  const warningsOf = (model: DiagramModel, id: string) => all(model).filter((issue) => issue.id === id).map((issue) => issue.message);
  return {
    id: DIAGRAM_ACTIVITY_MODULE,
    module,
    warnings: all,
    form(model, id) {
      const node = model.nodes.find((candidate) => candidate.id === id);
      const data = node ? readDiagramActivityNode(node) : null;
      if (data) {
        return { title: TITLES[data.kind], warnings: warningsOf(model, id), fields: nodeFields(data) };
      }
      const connector = model.connectors.find((candidate) => candidate.id === id);
      const edge = connector ? readDiagramActivityEdge(connector) : null;
      if (!edge) {
        return null;
      }
      const fields: DiagramNotationField[] =
        edge.kind === 'exception'
          ? [{ kind: 'text', key: 'type', label: 'Exception type', value: edge.type ?? '' }]
          : [{ kind: 'text', key: 'guard', label: 'Guard', value: edge.guard ?? '' }, ...(edge.kind === 'control' ? [{ kind: 'text' as const, key: 'weight', label: 'Weight', value: edge.weight ?? '' }] : [])];
      return { title: edge.kind === 'control' ? 'Control flow' : edge.kind === 'object' ? 'Object flow' : 'Exception handler', warnings: warningsOf(model, id), fields };
    },
    change(store, id, path, value) {
      const editor = new DiagramActivityEditor(store);
      return store.getRecord('connectors', id) ? editor.updateEdge(id, { [path[0]]: value }) : editor.update(id, { [path[0]]: value });
    },
  };
}
