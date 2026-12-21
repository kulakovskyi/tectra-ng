import {
  type DiagramCommand,
  type DiagramConnector,
  type DiagramJsonObject,
  type DiagramModel,
  type DiagramNode,
  type DiagramNotationIssue,
  type DiagramNotationModule,
  type DiagramPage,
  type DiagramStore,
  type DiagramSymbolGraphic,
  diagramNotationData,
  withDiagramNotation,
} from '@tectra-ng/diagram/model';
import {
  DIAGRAM_GLYPHS,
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

/** Module id of sequence diagrams. */
export const DIAGRAM_SEQUENCE_MODULE = 'uml-sequence';

/** Kind of participant. */
export type DiagramSequenceParticipantKind = 'participant' | 'actor' | 'boundary' | 'control' | 'entity' | 'database';

/** Sort of message. */
export type DiagramSequenceMessageSort = 'synchronous' | 'asynchronous' | 'reply' | 'create' | 'delete' | 'found' | 'lost';

/** Operator of a combined fragment. */
export type DiagramSequenceOperator = 'alt' | 'opt' | 'loop' | 'par' | 'break' | 'critical' | 'neg' | 'assert' | 'strict' | 'seq' | 'ignore' | 'consider';

/** Data of a participant node. */
export interface DiagramSequenceParticipant {
  /** Kind. */
  readonly kind: 'participant';
  /** How the head is drawn. */
  readonly participant: DiagramSequenceParticipantKind;
  /** Name. */
  readonly name: string;
}

/** Data of a message connector. */
export interface DiagramSequenceMessage {
  /** Kind. */
  readonly kind: 'message';
  /** Sort. */
  readonly sort: DiagramSequenceMessageSort;
  /** Text, for example `submit(order)`. */
  readonly text: string;
}

/** Data of an execution (activation bar). */
export interface DiagramSequenceExecution {
  /** Kind. */
  readonly kind: 'execution';
  /** Message where it starts. */
  readonly from: string;
  /** Message where it ends. */
  readonly to: string;
}

/** An operand of a fragment. */
export interface DiagramSequenceOperand {
  /** Id unique in the fragment. */
  readonly id: string;
  /** Guard, for example `paid`. */
  readonly guard?: string;
  /** First message of the operand. */
  readonly from: string;
  /** Last message of the operand. */
  readonly to: string;
}

/** Data of a combined fragment. */
export interface DiagramSequenceFragment {
  /** Kind. */
  readonly kind: 'fragment';
  /** Operator. */
  readonly operator: DiagramSequenceOperator;
  /** Operands top to bottom. */
  readonly operands: readonly DiagramSequenceOperand[];
  /** Participants it covers. */
  readonly covers: readonly string[];
}

/** Data of the page: the order of messages. */
export interface DiagramSequencePage {
  /** Kind. */
  readonly kind: 'sequence';
  /** Message ids top to bottom. */
  readonly order: readonly string[];
}

/** Layout sizes of sequence diagrams. */
export const DIAGRAM_SEQUENCE_LAYOUT = Object.freeze({ head: 44, top: 88, step: 44, tail: 40, width: 120, gap: 60, bar: 12, margin: 24 });

const PARTICIPANTS: readonly DiagramSequenceParticipantKind[] = ['participant', 'actor', 'boundary', 'control', 'entity', 'database'];
const SORTS: readonly DiagramSequenceMessageSort[] = ['synchronous', 'asynchronous', 'reply', 'create', 'delete', 'found', 'lost'];
const OPERATORS: readonly DiagramSequenceOperator[] = ['alt', 'opt', 'loop', 'par', 'break', 'critical', 'neg', 'assert', 'strict', 'seq', 'ignore', 'consider'];

function read<T>(record: { readonly extensions?: DiagramJsonObject }, kind: string): T | null {
  const data = diagramNotationData(record, DIAGRAM_SEQUENCE_MODULE);
  return data?.['kind'] === kind ? (data as unknown as T) : null;
}

/** The participant data of a node, or `null`. */
export const readDiagramSequenceParticipant = (node: Pick<DiagramNode, 'extensions'>) => read<DiagramSequenceParticipant>(node, 'participant');
/** The message data of a connector, or `null`. */
export const readDiagramSequenceMessage = (connector: Pick<DiagramConnector, 'extensions'>) => read<DiagramSequenceMessage>(connector, 'message');
/** The execution data of a node, or `null`. */
export const readDiagramSequenceExecution = (node: Pick<DiagramNode, 'extensions'>) => read<DiagramSequenceExecution>(node, 'execution');
/** The fragment data of a node, or `null`. */
export const readDiagramSequenceFragment = (node: Pick<DiagramNode, 'extensions'>) => read<DiagramSequenceFragment>(node, 'fragment');
/** The sequence data of a page, or `null`. */
export const readDiagramSequencePage = (page: Pick<DiagramPage, 'extensions'>) => read<DiagramSequencePage>(page, 'sequence');

function head(kind: DiagramSequenceParticipantKind, width: number): DiagramSymbolGraphic[] {
  const { head: size } = DIAGRAM_SEQUENCE_LAYOUT;
  const icon = (name: string, box: { x: number; y: number; width: number; height: number }) => DIAGRAM_GLYPHS[name](box, 'body');
  switch (kind) {
    case 'actor': {
      const cx = width / 2;
      return [glyphCircle(cx, 7, 6, 'body', 1.5), glyphPath([{ x: cx, y: 13 }, { x: cx, y: 28 }], false), glyphPath([{ x: cx - 10, y: 18 }, { x: cx + 10, y: 18 }], false), glyphPath([{ x: cx - 9, y: 40 }, { x: cx, y: 28 }, { x: cx + 9, y: 40 }], false)];
    }
    case 'database':
      return icon('cylinder', { x: width / 2 - 22, y: 1, width: 44, height: size - 4 });
    case 'boundary':
      return [glyphPath([{ x: width / 2 - 22, y: 8 }, { x: width / 2 - 22, y: 36 }], false), glyphPath([{ x: width / 2 - 22, y: 22 }, { x: width / 2 - 12, y: 22 }], false), glyphCircle(width / 2 + 4, 22, 15, 'body')];
    case 'control':
      return [glyphCircle(width / 2, 22, 16, 'body'), glyphPath([{ x: width / 2 - 5, y: 6 }, { x: width / 2 + 3, y: 1.5 }, { x: width / 2 + 3, y: 10.5 }], true, 'solid', 1)];
    case 'entity':
      return [glyphCircle(width / 2, 20, 15, 'body'), glyphPath([{ x: width / 2 - 15, y: 39 }, { x: width / 2 + 15, y: 39 }], false)];
    default:
      return [glyphRect(1, 1, width - 2, size - 2, 'body', 4)];
  }
}

function participantNode(node: DiagramNode, data: DiagramSequenceParticipant, length: number, ports: readonly { id: string; y: number }[]): DiagramNode {
  const { head: size, width } = DIAGRAM_SEQUENCE_LAYOUT;
  const height = size + length;
  const record = createDiagramNotationSymbolNode({
    id: node.id,
    pageId: node.pageId,
    layerId: node.layerId,
    bounds: { x: node.bounds.x, y: 0, width, height },
    module: DIAGRAM_SEQUENCE_MODULE,
    data: data as unknown as DiagramJsonObject,
    symbolId: `tectra.sequence.${data.participant}`,
    symbolName: data.participant,
    graphics: [...head(data.participant, width), { kind: 'path', d: `M ${width / 2} ${size} L ${width / 2} ${height}`, fill: 'none', stroke: 'currentColor', strokeWidth: 1.2, strokeDash: [5, 4] }],
    label: { text: data.name, placement: data.participant === 'participant' ? 'top' : 'below' },
    ports: ports.map((port) => ({ id: port.id, position: { x: width / 2, y: port.y } })),
    extensions: node.extensions,
  });
  if (data.participant === 'participant') {
    return { ...record, container: { sizing: 'fixed' }, labels: record.labels.map((label) => ({ ...label, position: { x: width / 2, y: size / 2 }, align: 'center' as const, verticalAlign: 'middle' as const })) };
  }
  return { ...record, container: { sizing: 'fixed' }, labels: record.labels.map((label) => ({ ...label, position: { x: width / 2, y: size + 2 }, align: 'center' as const, verticalAlign: 'top' as const })) };
}

/** Re-lays a sequence page out: message rows, lifeline lengths, ports, executions and fragments. Commands for one transaction. */
export function layoutDiagramSequence(model: DiagramModel, pageId: string): DiagramCommand[] {
  const { head: size, top, step, tail, width, bar, margin } = DIAGRAM_SEQUENCE_LAYOUT;
  const page = model.pages.find((candidate) => candidate.id === pageId);
  const order = (page && readDiagramSequencePage(page)?.order) ?? [];
  const row = new Map(order.map((id, index) => [id, top + index * step]));
  const length = top + order.length * step + tail - size;
  const participants = model.nodes.filter((node) => node.pageId === pageId && readDiagramSequenceParticipant(node));
  const ports = new Map<string, { id: string; y: number }[]>(participants.map((node) => [node.id, []]));
  const commands: DiagramCommand[] = [];
  const center = new Map(participants.map((node) => [node.id, node.bounds.x + width / 2]));
  for (const connector of model.connectors) {
    const data = connector.pageId === pageId ? readDiagramSequenceMessage(connector) : null;
    const y = data ? row.get(connector.id) : undefined;
    if (!data || y === undefined) {
      continue;
    }
    const ends = { source: connector.source, target: connector.target };
    const next: Record<string, unknown> = {};
    for (const end of ['source', 'target'] as const) {
      const endpoint = ends[end];
      if (endpoint.kind === 'node' && ports.has(endpoint.nodeId)) {
        const portId = `${connector.id}.${end}`;
        ports.get(endpoint.nodeId)?.push({ id: portId, y });
        next[end] = { kind: 'node', nodeId: endpoint.nodeId, portId };
      } else if (endpoint.kind === 'point') {
        const other = end === 'source' ? ends.target : ends.source;
        const x = other.kind === 'node' ? (center.get(other.nodeId) ?? 0) + (end === 'source' ? -100 : 100) : endpoint.point.x;
        next[end] = { kind: 'point', point: { x, y } };
      }
    }
    const self = connector.source.kind === 'node' && connector.target.kind === 'node' && connector.source.nodeId === connector.target.nodeId;
    const x = connector.source.kind === 'node' ? (center.get(connector.source.nodeId) ?? 0) : 0;
    commands.push({ kind: 'update', collection: 'connectors', id: connector.id, changes: { ...next, ...(self ? { type: 'polyline', waypoints: [{ x: x + 40, y }, { x: x + 40, y: y + step / 2 }] } : {}) } });
  }
  for (const node of participants) {
    const data = readDiagramSequenceParticipant(node) as DiagramSequenceParticipant;
    const created = model.connectors.find((connector) => readDiagramSequenceMessage(connector)?.sort === 'create' && connector.target.kind === 'node' && connector.target.nodeId === node.id);
    const deleted = model.connectors.find((connector) => readDiagramSequenceMessage(connector)?.sort === 'delete' && connector.target.kind === 'node' && connector.target.nodeId === node.id);
    const startY = created ? (row.get(created.id) ?? top) - size / 2 : 0;
    const endY = deleted ? (row.get(deleted.id) ?? length) : size + length;
    const record = participantNode(node, data, Math.max(8, endY - startY - size), (ports.get(node.id) ?? []).map((port) => ({ ...port, y: port.y - startY })));
    const graphics = deleted ? [...((record.extensions?.['txEmbeddedSymbol'] as unknown as { graphics: DiagramSymbolGraphic[] }).graphics), ...DIAGRAM_GLYPHS['cross']({ x: width / 2 - 8, y: endY - startY - 8, width: 16, height: 16 }, 'line')] : null;
    const embedded = record.extensions?.['txEmbeddedSymbol'] as DiagramJsonObject;
    commands.push({
      kind: 'replace',
      collection: 'nodes',
      record: { ...node, ...record, bounds: { ...record.bounds, y: startY }, ...(graphics ? { extensions: { ...record.extensions, txEmbeddedSymbol: { ...embedded, graphics: graphics as unknown as DiagramJsonObject[] } } } : {}) },
    });
  }
  for (const node of model.nodes) {
    if (node.pageId !== pageId) {
      continue;
    }
    const execution = readDiagramSequenceExecution(node);
    const owner = node.parentId ? model.nodes.find((candidate) => candidate.id === node.parentId) : undefined;
    if (execution && owner) {
      const from = row.get(execution.from) ?? top;
      const to = Math.max(from + 12, row.get(execution.to) ?? from + 12);
      const ownerTop = owner.bounds.y;
      const record = createDiagramNotationSymbolNode({
        id: node.id,
        pageId,
        layerId: node.layerId,
        parentId: owner.id,
        bounds: { x: width / 2 - bar / 2, y: from - 6 - ownerTop, width: bar, height: to - from + 12 },
        module: DIAGRAM_SEQUENCE_MODULE,
        data: execution as unknown as DiagramJsonObject,
        symbolId: 'tectra.sequence.execution',
        symbolName: 'execution',
        graphics: [glyphRect(0.75, 0.75, bar - 1.5, to - from + 12 - 1.5, 'body', 0)],
        extensions: node.extensions,
      });
      commands.push({ kind: 'replace', collection: 'nodes', record: { ...node, ...record } });
    }
    const fragment = readDiagramSequenceFragment(node);
    if (fragment) {
      const xs = fragment.covers.map((id) => center.get(id)).filter((value): value is number => value !== undefined);
      const rows = fragment.operands.flatMap((operand) => [row.get(operand.from), row.get(operand.to)]).filter((value): value is number => value !== undefined);
      if (xs.length === 0 || rows.length === 0) {
        continue;
      }
      const left = Math.min(...xs) - width / 2 - margin / 2;
      const right = Math.max(...xs) + width / 2 + margin / 2;
      const upper = Math.min(...rows) - step / 2 - 10;
      const lower = Math.max(...rows) + step / 2;
      const w = right - left;
      const h = lower - upper;
      const dividers = fragment.operands.slice(1).map((operand) => (row.get(operand.from) ?? upper) - step / 2 - upper);
      const guards = fragment.operands.map((operand, index) => ({ text: operand.guard ? `[${operand.guard}]` : '', y: index === 0 ? 30 : dividers[index - 1] + 12 }));
      const tag = fragment.operator.length * 7 + 18;
      const graphics: DiagramSymbolGraphic[] = [
        glyphRect(0.75, 0.75, w - 1.5, h - 1.5, 'line', 0, 1.2),
        glyphPath([{ x: 0.75, y: 20 }, { x: tag - 6, y: 20 }, { x: tag, y: 14 }, { x: tag, y: 0.75 }], false, 'line', 1.2),
        { kind: 'text', x: 6, y: 15, text: fragment.operator, size: 12, weight: 600, fill: 'currentColor' },
        ...dividers.map((y) => ({ kind: 'path' as const, d: `M 0 ${y} L ${w} ${y}`, fill: 'none', stroke: 'currentColor', strokeWidth: 1, strokeDash: [6, 4] })),
        ...guards.filter((guard) => guard.text).map((guard) => ({ kind: 'text' as const, x: tag + 8, y: guard.y, text: guard.text, size: 11, fill: 'currentColor' })),
      ];
      const record = createDiagramNotationSymbolNode({ id: node.id, pageId, layerId: node.layerId, bounds: { x: left, y: upper, width: w, height: h }, module: DIAGRAM_SEQUENCE_MODULE, data: fragment as unknown as DiagramJsonObject, symbolId: 'tectra.sequence.fragment', symbolName: 'fragment', graphics, extensions: node.extensions });
      commands.push({ kind: 'replace', collection: 'nodes', record: { ...node, ...record, frame: true } });
    }
  }
  return commands;
}

function messageConnector(input: { readonly id: string; readonly pageId: string; readonly layerId: string; readonly source: DiagramConnector['source']; readonly target: DiagramConnector['target']; readonly data: DiagramSequenceMessage; readonly extensions?: DiagramJsonObject }): DiagramConnector {
  const { data } = input;
  const dashed = data.sort === 'reply' || data.sort === 'create';
  const filled = data.sort === 'synchronous' || data.sort === 'delete';
  return {
    id: input.id,
    type: 'straight',
    pageId: input.pageId,
    layerId: input.layerId,
    source: input.source,
    target: input.target,
    waypoints: [],
    labels: data.text ? [{ id: `${input.id}.text`, text: data.text, position: { x: 0, y: -10 }, path: { fraction: 0.5 } }] : [],
    targetDecorator: filled ? { kind: 'arrow', size: 9 } : data.sort === 'lost' ? { kind: 'circle', size: 7 } : { kind: 'open-arrow', size: 10 },
    ...(data.sort === 'found' ? { sourceDecorator: { kind: 'circle', size: 7 } } : {}),
    ...(dashed ? { strokeDash: [6, 4] } : {}),
    extensions: withDiagramNotation(input.extensions, DIAGRAM_SEQUENCE_MODULE, 1, data as unknown as DiagramJsonObject),
  };
}

/** Rules of sequence diagrams: participants, messages listed once in the page order between lifelines (found and lost messages from or to a point), executions on a lifeline between two messages, fragments covering participants around listed messages. */
export function createDiagramSequenceModule(): DiagramNotationModule {
  return {
    id: DIAGRAM_SEQUENCE_MODULE,
    version: 1,
    validate(model) {
      const issues: DiagramNotationIssue[] = [];
      const participants = new Set<string>();
      for (const node of model.nodes) {
        const data = diagramNotationData(node, DIAGRAM_SEQUENCE_MODULE);
        if (data?.['kind'] === 'participant') {
          if (Object.keys(data).some((key) => !['kind', 'participant', 'name'].includes(key)) || !PARTICIPANTS.includes(data['participant'] as DiagramSequenceParticipantKind) || typeof data['name'] !== 'string') {
            issues.push({ id: node.id, message: `${node.id}: a participant has a kind and a name.` });
          } else {
            participants.add(node.id);
          }
        }
      }
      const orders = new Map<string, readonly string[]>();
      for (const page of model.pages) {
        const data = diagramNotationData(page, DIAGRAM_SEQUENCE_MODULE);
        if (data) {
          const order = data['order'];
          if (data['kind'] !== 'sequence' || !Array.isArray(order) || order.some((id) => typeof id !== 'string') || new Set(order).size !== order.length) {
            issues.push({ id: page.id, message: `${page.id}: the page lists each message once in order.` });
          } else {
            orders.set(page.id, order as string[]);
          }
        }
      }
      const messages = new Set<string>();
      for (const connector of model.connectors) {
        const data = diagramNotationData(connector, DIAGRAM_SEQUENCE_MODULE);
        if (!data) {
          continue;
        }
        const sort = data['sort'] as DiagramSequenceMessageSort;
        if (data['kind'] !== 'message' || Object.keys(data).some((key) => !['kind', 'sort', 'text'].includes(key)) || !SORTS.includes(sort) || typeof data['text'] !== 'string') {
          issues.push({ id: connector.id, message: `${connector.id}: a message has a sort and a text.` });
          continue;
        }
        messages.add(connector.id);
        const endsOk = (end: DiagramConnector['source'], point: boolean) => (point ? end.kind === 'point' : end.kind === 'node' && participants.has(end.nodeId));
        if (!endsOk(connector.source, sort === 'found') || !endsOk(connector.target, sort === 'lost')) {
          issues.push({ id: connector.id, message: `${connector.id}: a message runs between lifelines; a found message starts and a lost one ends at a point.` });
        }
        if (!(orders.get(connector.pageId) ?? []).includes(connector.id)) {
          issues.push({ id: connector.id, message: `${connector.id}: the message is missing from the order of its page.` });
        }
      }
      for (const [pageId, order] of orders) {
        for (const id of order) {
          if (!messages.has(id)) {
            issues.push({ id: pageId, message: `${pageId}: the order names ${id}, which is not a message.` });
          }
        }
      }
      for (const node of model.nodes) {
        const execution = diagramNotationData(node, DIAGRAM_SEQUENCE_MODULE);
        if (execution?.['kind'] === 'execution') {
          const order = orders.get(node.pageId) ?? [];
          const from = order.indexOf(execution['from'] as string);
          const to = order.indexOf(execution['to'] as string);
          if (!node.parentId || !participants.has(node.parentId) || from < 0 || to < from) {
            issues.push({ id: node.id, message: `${node.id}: an execution sits on a lifeline from one message to the same or a later one.` });
          }
        } else if (execution?.['kind'] === 'fragment') {
          const order = orders.get(node.pageId) ?? [];
          const operands = execution['operands'] as DiagramJsonObject[] | undefined;
          const covers = execution['covers'] as string[] | undefined;
          const valid =
            OPERATORS.includes(execution['operator'] as DiagramSequenceOperator) &&
            Array.isArray(operands) &&
            operands.length > 0 &&
            Array.isArray(covers) &&
            covers.length > 0 &&
            covers.every((id) => participants.has(id)) &&
            operands.every((operand, index) => {
              const from = order.indexOf(operand['from'] as string);
              const to = order.indexOf(operand['to'] as string);
              const previous = index > 0 ? order.indexOf(operands[index - 1]['to'] as string) : -1;
              return typeof operand['id'] === 'string' && (operand['guard'] === undefined || typeof operand['guard'] === 'string') && from >= 0 && to >= from && from > previous;
            });
          if (!valid) {
            issues.push({ id: node.id, message: `${node.id}: a fragment has an operator, covers participants and has operands of listed messages in order.` });
          }
        }
      }
      return issues;
    },
    warnings(model) {
      const warnings: DiagramNotationIssue[] = [];
      for (const node of model.nodes) {
        const participant = readDiagramSequenceParticipant(node);
        if (participant && !participant.name.trim()) {
          warnings.push({ id: node.id, message: 'The participant has no name.' });
        }
        const fragment = readDiagramSequenceFragment(node);
        if (fragment && (fragment.operator === 'alt' || fragment.operator === 'opt' || fragment.operator === 'loop') && fragment.operands.some((operand) => !operand.guard)) {
          warnings.push({ id: node.id, message: `The ${fragment.operator} fragment has an operand without a guard.` });
        }
        if (fragment?.operator === 'alt' && fragment.operands.length < 2) {
          warnings.push({ id: node.id, message: 'The alt fragment has only one operand.' });
        }
      }
      for (const connector of model.connectors) {
        const message = readDiagramSequenceMessage(connector);
        if (message && !message.text.trim() && message.sort !== 'reply') {
          warnings.push({ id: connector.id, message: 'The message has no text.' });
        }
      }
      return warnings;
    },
  };
}

function taken(model: DiagramModel): (id: string) => boolean {
  const ids = new Set<string>([...model.nodes.map((node) => node.id), ...model.connectors.map((connector) => connector.id), ...model.pages.map((page) => page.id)]);
  model.nodes.forEach((node) => [...node.labels, ...node.ports].forEach((entry) => ids.add(entry.id)));
  model.connectors.forEach((connector) => connector.labels.forEach((label) => ids.add(label.id)));
  return (id) => ids.has(id);
}

/** Edits of a sequence diagram; every call is one transaction that also re-lays the page out. */
export class DiagramSequenceEditor {
  constructor(
    /** The store edits go to. */
    readonly store: DiagramStore,
    /** The page edited, the first one by default. */
    readonly pageId: string = store.getSnapshot().pages[0].id,
  ) {}

  private order(): readonly string[] {
    const page = this.store.getRecord('pages', this.pageId);
    return (page && readDiagramSequencePage(page)?.order) ?? [];
  }

  private commit(commands: DiagramCommand[], order: readonly string[] | null, createdIds: readonly string[] = []): DiagramNotationEditResult {
    const page = this.store.getRecord('pages', this.pageId) as DiagramPage;
    const all: DiagramCommand[] = [...commands];
    if (order) {
      all.push({ kind: 'update', collection: 'pages', id: this.pageId, changes: { extensions: withDiagramNotation(page.extensions, DIAGRAM_SEQUENCE_MODULE, 1, { kind: 'sequence', order: [...order] }) } });
    }
    const preview = this.store.getSnapshot();
    const applied = applyPreview(preview, all);
    return commitDiagramNotationEdit(this.store, [...all, ...layoutDiagramSequence(applied, this.pageId)], createdIds);
  }

  private layer(): string {
    const model = this.store.getSnapshot();
    return model.layers.find((layer) => layer.pageId === this.pageId)?.id ?? model.layers[0].id;
  }

  /** Adds a participant at the end, or after the participant at `index`. */
  addParticipant(name: string, participant: DiagramSequenceParticipantKind = 'participant', id?: string): DiagramNotationEditResult {
    const model = this.store.getSnapshot();
    const nodeId = id ?? freeDiagramNotationId(taken(model), 'participant');
    const existing = model.nodes.filter((node) => node.pageId === this.pageId && readDiagramSequenceParticipant(node));
    const x = existing.length === 0 ? 0 : Math.max(...existing.map((node) => node.bounds.x)) + DIAGRAM_SEQUENCE_LAYOUT.width + DIAGRAM_SEQUENCE_LAYOUT.gap;
    const data: DiagramSequenceParticipant = { kind: 'participant', participant, name };
    const node: DiagramNode = { id: nodeId, type: 'symbol', pageId: this.pageId, layerId: this.layer(), bounds: { x, y: 0, width: DIAGRAM_SEQUENCE_LAYOUT.width, height: 100 }, rotation: 0, ports: [], labels: [], extensions: withDiagramNotation(undefined, DIAGRAM_SEQUENCE_MODULE, 1, data as unknown as DiagramJsonObject) };
    const page = this.store.getRecord('pages', this.pageId);
    return this.commit([{ kind: 'add', collection: 'nodes', record: node }], page && readDiagramSequencePage(page) ? null : [], [nodeId]);
  }

  /** Adds a message between two participants (`null` for the point of a found or lost message) at `index` of the order, the end by default. */
  addMessage(input: { readonly from: string | null; readonly to: string | null; readonly sort?: DiagramSequenceMessageSort; readonly text: string; readonly index?: number; readonly id?: string }): DiagramNotationEditResult {
    const model = this.store.getSnapshot();
    const id = input.id ?? freeDiagramNotationId(taken(model), 'message');
    const end = (participant: string | null): DiagramConnector['source'] => (participant ? { kind: 'node', nodeId: participant } : { kind: 'point', point: { x: 0, y: 0 } });
    const connector = messageConnector({ id, pageId: this.pageId, layerId: this.layer(), source: end(input.from), target: end(input.to), data: { kind: 'message', sort: input.sort ?? 'synchronous', text: input.text } });
    const order = [...this.order()];
    order.splice(input.index ?? order.length, 0, id);
    return this.commit([{ kind: 'add', collection: 'connectors', record: connector }], order, [id]);
  }

  /** Changes the sort or text of a message. */
  updateMessage(id: string, changes: Partial<Omit<DiagramSequenceMessage, 'kind'>>): DiagramNotationEditResult {
    const connector = this.store.getRecord('connectors', id);
    const data = connector ? readDiagramSequenceMessage(connector) : null;
    if (!connector || !data) {
      return rejectDiagramNotationEdit(`${id} is not a message.`);
    }
    const record = messageConnector({ id, pageId: connector.pageId, layerId: connector.layerId, source: connector.source, target: connector.target, data: { ...data, ...changes }, extensions: connector.extensions });
    return this.commit([{ kind: 'replace', collection: 'connectors', record: { ...connector, ...record, sourceDecorator: record.sourceDecorator, strokeDash: record.strokeDash } as DiagramConnector }], null);
  }

  /** Moves a message by `offset` rows. */
  moveMessage(id: string, offset: number): DiagramNotationEditResult {
    const order = [...this.order()];
    const index = order.indexOf(id);
    if (index < 0) {
      return rejectDiagramNotationEdit(`${id} is not a message of the page.`);
    }
    const target = Math.max(0, Math.min(order.length - 1, index + offset));
    if (target === index) {
      return { status: 'noop' };
    }
    order.splice(index, 1);
    order.splice(target, 0, id);
    return this.commit([], order);
  }

  /** Removes a message, with the executions and operands that start or end at it. */
  removeMessage(id: string): DiagramNotationEditResult {
    const order = this.order().filter((entry) => entry !== id);
    if (order.length === this.order().length) {
      return rejectDiagramNotationEdit(`${id} is not a message of the page.`);
    }
    const commands: DiagramCommand[] = [{ kind: 'remove', collection: 'connectors', id }];
    for (const node of this.store.getSnapshot().nodes) {
      const execution = readDiagramSequenceExecution(node);
      const fragment = readDiagramSequenceFragment(node);
      if (execution && (execution.from === id || execution.to === id)) {
        commands.push({ kind: 'remove', collection: 'nodes', id: node.id });
      } else if (fragment && fragment.operands.some((operand) => operand.from === id || operand.to === id)) {
        const operands = fragment.operands.filter((operand) => operand.from !== id && operand.to !== id);
        commands.push(operands.length === 0 ? { kind: 'remove', collection: 'nodes', id: node.id } : { kind: 'update', collection: 'nodes', id: node.id, changes: { extensions: withDiagramNotation(node.extensions, DIAGRAM_SEQUENCE_MODULE, 1, { ...fragment, operands } as unknown as DiagramJsonObject) } });
      }
    }
    return this.commit(commands, order);
  }

  /** Adds an execution bar on a participant from one message to another. */
  addExecution(participant: string, from: string, to: string, id?: string): DiagramNotationEditResult {
    const owner = this.store.getRecord('nodes', participant);
    if (!owner || !readDiagramSequenceParticipant(owner)) {
      return rejectDiagramNotationEdit(`${participant} is not a participant.`);
    }
    const nodeId = id ?? freeDiagramNotationId(taken(this.store.getSnapshot()), `${participant}-execution`);
    const data: DiagramSequenceExecution = { kind: 'execution', from, to };
    const node: DiagramNode = { id: nodeId, type: 'symbol', pageId: this.pageId, layerId: owner.layerId, parentId: participant, bounds: { x: 0, y: 0, width: 12, height: 12 }, rotation: 0, ports: [], labels: [], extensions: withDiagramNotation(undefined, DIAGRAM_SEQUENCE_MODULE, 1, data as unknown as DiagramJsonObject) };
    return this.commit([{ kind: 'add', collection: 'nodes', record: node }], null, [nodeId]);
  }

  /** Adds a combined fragment around messages. */
  addFragment(input: { readonly operator: DiagramSequenceOperator; readonly covers: readonly string[]; readonly operands: readonly DiagramSequenceOperand[]; readonly id?: string }): DiagramNotationEditResult {
    const nodeId = input.id ?? freeDiagramNotationId(taken(this.store.getSnapshot()), input.operator);
    const data: DiagramSequenceFragment = { kind: 'fragment', operator: input.operator, covers: input.covers, operands: input.operands };
    const node: DiagramNode = { id: nodeId, type: 'symbol', pageId: this.pageId, layerId: this.layer(), bounds: { x: 0, y: 0, width: 10, height: 10 }, rotation: 0, ports: [], labels: [], frame: true, extensions: withDiagramNotation(undefined, DIAGRAM_SEQUENCE_MODULE, 1, data as unknown as DiagramJsonObject) };
    return this.commit([{ kind: 'add', collection: 'nodes', record: node }], null, [nodeId]);
  }

  /** Changes a participant or a fragment. */
  update(id: string, changes: Record<string, unknown>): DiagramNotationEditResult {
    const node = this.store.getRecord('nodes', id);
    const data = node ? diagramNotationData(node, DIAGRAM_SEQUENCE_MODULE) : null;
    if (!node || !data || data['kind'] === 'execution') {
      return rejectDiagramNotationEdit(`${id} is not a participant or a fragment.`);
    }
    return this.commit([{ kind: 'update', collection: 'nodes', id, changes: { extensions: withDiagramNotation(node.extensions, DIAGRAM_SEQUENCE_MODULE, 1, { ...data, ...changes } as DiagramJsonObject) } }], null);
  }
}

function applyPreview(model: DiagramModel, commands: readonly DiagramCommand[]): DiagramModel {
  let nodes = [...model.nodes];
  let connectors = [...model.connectors];
  let pages = [...model.pages];
  for (const command of commands) {
    if (command.kind === 'add') {
      if (command.collection === 'nodes') {
        nodes = [...nodes, command.record as DiagramNode];
      } else {
        connectors = [...connectors, command.record as DiagramConnector];
      }
    } else if (command.kind === 'remove') {
      nodes = nodes.filter((node) => node.id !== command.id);
      connectors = connectors.filter((connector) => connector.id !== command.id);
    } else if (command.kind === 'replace') {
      connectors = connectors.map((connector) => (connector.id === (command.record as DiagramConnector).id ? (command.record as DiagramConnector) : connector));
    } else if (command.kind === 'update') {
      const patch = command.changes as Record<string, unknown>;
      if (command.collection === 'pages') {
        pages = pages.map((page) => (page.id === command.id ? ({ ...page, ...patch } as DiagramPage) : page));
      } else {
        nodes = nodes.map((node) => (node.id === command.id ? ({ ...node, ...patch } as DiagramNode) : node));
      }
    }
  }
  return { ...model, nodes, connectors, pages };
}

const option = (value: string) => ({ label: value[0].toUpperCase() + value.slice(1), value });

/** Sequence diagrams for `tx-diagram-notation-inspector`. */
export function createDiagramSequenceNotation(): DiagramNotationDefinition {
  const module = createDiagramSequenceModule();
  const all = module.warnings as (model: DiagramModel) => readonly DiagramNotationIssue[];
  const warningsOf = (model: DiagramModel, id: string) => all(model).filter((issue) => issue.id === id).map((issue) => issue.message);
  return {
    id: DIAGRAM_SEQUENCE_MODULE,
    module,
    warnings: all,
    form(model, id) {
      const node = model.nodes.find((candidate) => candidate.id === id);
      const participant = node ? readDiagramSequenceParticipant(node) : null;
      if (participant) {
        return { title: 'Participant', warnings: warningsOf(model, id), fields: [{ kind: 'text', key: 'name', label: 'Name', value: participant.name }, { kind: 'select', key: 'participant', label: 'Kind', value: participant.participant, options: PARTICIPANTS.map(option) }] };
      }
      const fragment = node ? readDiagramSequenceFragment(node) : null;
      if (fragment) {
        const fields: DiagramNotationField[] = [
          { kind: 'select', key: 'operator', label: 'Operator', value: fragment.operator, options: OPERATORS.map((value) => ({ label: value, value })) },
          { kind: 'list', key: 'operands', label: 'Operands', addLabel: 'Add operand', items: fragment.operands.map((operand) => ({ id: operand.id, label: operand.guard || operand.id, fields: [{ kind: 'text', key: 'guard', label: 'Guard', value: operand.guard ?? '' }] })) },
        ];
        return { title: 'Fragment', warnings: warningsOf(model, id), fields };
      }
      const connector = model.connectors.find((candidate) => candidate.id === id);
      const message = connector ? readDiagramSequenceMessage(connector) : null;
      if (!message) {
        return null;
      }
      return { title: 'Message', warnings: warningsOf(model, id), fields: [{ kind: 'text', key: 'text', label: 'Text', value: message.text }, { kind: 'select', key: 'sort', label: 'Sort', value: message.sort, options: SORTS.map(option) }] };
    },
    change(store, id, path, value) {
      const pageId = store.getRecord('nodes', id)?.pageId ?? store.getRecord('connectors', id)?.pageId ?? store.getSnapshot().pages[0].id;
      const editor = new DiagramSequenceEditor(store, pageId);
      if (store.getRecord('connectors', id)) {
        return editor.updateMessage(id, { [path[0]]: value });
      }
      if (path[0] === 'operands') {
        const fragment = readDiagramSequenceFragment(store.getRecord('nodes', id) as DiagramNode) as DiagramSequenceFragment;
        return editor.update(id, { operands: fragment.operands.map((operand) => (operand.id === path[1] ? { ...operand, guard: String(value) } : operand)) });
      }
      return editor.update(id, { [path[0]]: value });
    },
  };
}
