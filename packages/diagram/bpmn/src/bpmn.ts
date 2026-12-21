import {
  type DiagramBounds,
  type DiagramConnector,
  type DiagramDecorator,
  type DiagramJsonObject,
  type DiagramModel,
  type DiagramNode,
  type DiagramNotationIssue,
  type DiagramNotationModule,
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
import type { DiagramBpmnElement, DiagramBpmnEventDefinition, DiagramBpmnFlow, DiagramBpmnGatewayType, DiagramBpmnLoop, DiagramBpmnTaskType } from './bpmn.types';

/** Module id of BPMN. */
export const DIAGRAM_BPMN_MODULE = 'bpmn';

/** Default sizes of BPMN elements. */
export const DIAGRAM_BPMN_SIZES: Readonly<Record<DiagramBpmnElement['kind'] | 'expanded', { readonly width: number; readonly height: number }>> = Object.freeze({
  task: { width: 120, height: 80 },
  subprocess: { width: 120, height: 80 },
  expanded: { width: 360, height: 200 },
  call: { width: 120, height: 80 },
  event: { width: 36, height: 36 },
  gateway: { width: 50, height: 50 },
  'data-object': { width: 36, height: 50 },
  'data-store': { width: 50, height: 50 },
  annotation: { width: 120, height: 50 },
  group: { width: 240, height: 160 },
});

const TASKS: readonly DiagramBpmnTaskType[] = ['none', 'user', 'service', 'script', 'send', 'receive', 'manual', 'business-rule'];
const DEFINITIONS: readonly DiagramBpmnEventDefinition[] = ['none', 'message', 'timer', 'error', 'signal', 'escalation', 'conditional', 'compensation', 'link', 'terminate', 'cancel', 'multiple'];
const GATEWAYS: readonly DiagramBpmnGatewayType[] = ['exclusive', 'inclusive', 'parallel', 'event-based', 'complex'];
const LOOPS: readonly DiagramBpmnLoop[] = ['standard', 'parallel', 'sequential'];
const POSITIONS = ['start', 'intermediate', 'end', 'boundary'] as const;
const FLOW_NODES = new Set(['task', 'subprocess', 'call', 'event', 'gateway']);
const ACTIVITIES = new Set(['task', 'subprocess', 'call']);

const TASK_GLYPH: Record<Exclude<DiagramBpmnTaskType, 'none'>, { glyph: string; kind: 'line' | 'solid' | 'body' }> = {
  user: { glyph: 'person', kind: 'body' },
  service: { glyph: 'gear', kind: 'body' },
  script: { glyph: 'wave', kind: 'body' },
  send: { glyph: 'envelope', kind: 'solid' },
  receive: { glyph: 'envelope', kind: 'body' },
  manual: { glyph: 'hand', kind: 'body' },
  'business-rule': { glyph: 'table', kind: 'body' },
};

const EVENT_GLYPH: Record<Exclude<DiagramBpmnEventDefinition, 'none'>, string> = {
  message: 'envelope',
  timer: 'clock',
  error: 'lightning',
  signal: 'triangle',
  escalation: 'chevron',
  conditional: 'page',
  compensation: 'rewind',
  link: 'arrow',
  terminate: 'terminate',
  cancel: 'cross',
  multiple: 'pentagon',
};

const GATEWAY_GLYPH: Record<DiagramBpmnGatewayType, string> = { exclusive: 'cross', inclusive: 'ring', parallel: 'plus', 'event-based': 'pentagon', complex: 'asterisk' };

/** The element data of a node, or `null`. */
export function readDiagramBpmnElement(node: Pick<DiagramNode, 'extensions'>): DiagramBpmnElement | null {
  const data = diagramNotationData(node, DIAGRAM_BPMN_MODULE);
  return data && (data['kind'] as string) in DIAGRAM_BPMN_SIZES ? (data as unknown as DiagramBpmnElement) : null;
}

/** The flow data of a connector, or `null`. */
export function readDiagramBpmnFlow(connector: Pick<DiagramConnector, 'extensions'>): DiagramBpmnFlow | null {
  const data = diagramNotationData(connector, DIAGRAM_BPMN_MODULE);
  return data && ['sequence', 'message', 'association', 'data-association'].includes(data['kind'] as string) ? (data as unknown as DiagramBpmnFlow) : null;
}

function glyph(name: string, box: DiagramBounds, kind: 'line' | 'solid' | 'body'): DiagramSymbolGraphic[] {
  if (name === 'terminate') {
    return [glyphCircle(box.x + box.width / 2, box.y + box.height / 2, box.width / 2, 'solid')];
  }
  return DIAGRAM_GLYPHS[name](box, kind);
}

function markers(width: number, height: number, element: { readonly loop?: DiagramBpmnLoop; readonly compensation?: boolean }, collapsed: boolean): DiagramSymbolGraphic[] {
  const list: string[] = [];
  if (element.loop) {
    list.push(element.loop === 'standard' ? 'loop' : element.loop === 'parallel' ? 'bars' : 'lines');
  }
  if (collapsed) {
    list.push('plus-box');
  }
  if (element.compensation) {
    list.push('rewind');
  }
  const size = 12;
  const start = width / 2 - (list.length * (size + 4) - 4) / 2;
  return list.flatMap((name, index) => glyph(name, { x: start + index * (size + 4), y: height - size - 6, width: size, height: size }, 'line'));
}

/** The graphics of an element at a size: our own glyphs for every task, event, gateway and marker. */
export function diagramBpmnGraphics(element: DiagramBpmnElement, width: number, height: number): DiagramSymbolGraphic[] {
  switch (element.kind) {
    case 'task': {
      const icon = element.task !== 'none' ? glyph(TASK_GLYPH[element.task].glyph, { x: 8, y: 8, width: 16, height: 16 }, TASK_GLYPH[element.task].kind) : [];
      return [glyphRect(0.75, 0.75, width - 1.5, height - 1.5, 'body', 10), ...icon, ...markers(width, height, element, false)];
    }
    case 'subprocess': {
      const dash = element.event ? [4, 3] : undefined;
      const inner = element.transaction ? [glyphRect(4, 4, width - 8, height - 8, 'line', 8, 1.2)] : [];
      return [glyphRect(0.75, 0.75, width - 1.5, height - 1.5, 'body', 10, 1.5, dash), ...inner, ...markers(width, height, element, !element.expanded)];
    }
    case 'call':
      return [glyphRect(2, 2, width - 4, height - 4, 'body', 10, 4), ...markers(width, height, element, false)];
    case 'event': {
      const r = Math.min(width, height) / 2;
      const c = { x: width / 2, y: height / 2 };
      const dash = element.interrupting === false ? [3, 2] : undefined;
      const outer = element.position === 'end' ? glyphCircle(c.x, c.y, r - 2, 'body', 3.5) : glyphCircle(c.x, c.y, r - 1, 'body', 1.5, dash);
      const inner = element.position === 'intermediate' || element.position === 'boundary' ? [glyphCircle(c.x, c.y, r - 4, 'line', 1.2, dash)] : [];
      const icon = element.definition !== 'none' ? glyph(EVENT_GLYPH[element.definition], { x: c.x - r * 0.45, y: c.y - r * 0.45, width: r * 0.9, height: r * 0.9 }, element.throwing || element.position === 'end' ? 'solid' : 'body') : [];
      return [outer, ...inner, ...icon];
    }
    case 'gateway': {
      const body = glyphPath([{ x: width / 2, y: 1 }, { x: width - 1, y: height / 2 }, { x: width / 2, y: height - 1 }, { x: 1, y: height / 2 }], true, 'body');
      const inner = element.gateway === 'event-based' ? [glyphCircle(width / 2, height / 2, width * 0.27, 'line', 1.2), glyphCircle(width / 2, height / 2, width * 0.22, 'line', 1.2)] : [];
      const size = element.gateway === 'event-based' ? width * 0.26 : width * 0.4;
      return [body, ...inner, ...glyph(GATEWAY_GLYPH[element.gateway], { x: (width - size) / 2, y: (height - size) / 2, width: size, height: size }, 'line')];
    }
    case 'data-object': {
      const page = DIAGRAM_GLYPHS['document']({ x: 1, y: 1, width: width - 2, height: height - 2 }, 'body');
      const marks = [...(element.collection ? glyph('bars', { x: width / 2 - 6, y: height - 14, width: 12, height: 10 }, 'line') : []), ...(element.direction ? glyph('arrow', { x: 5, y: 5, width: 12, height: 10 }, element.direction === 'output' ? 'solid' : 'body') : [])];
      return [...page, ...marks];
    }
    case 'data-store':
      return DIAGRAM_GLYPHS['cylinder']({ x: 1, y: 1, width: width - 2, height: height - 2 }, 'body');
    case 'annotation':
      return [glyphRect(0, 0, width, height, 'line', 0, 0.01), glyphPath([{ x: 14, y: 1 }, { x: 1, y: 1 }, { x: 1, y: height - 1 }, { x: 14, y: height - 1 }], false, 'line', 1.5)];
    default:
      return [glyphRect(0.75, 0.75, width - 1.5, height - 1.5, 'line', 10, 1.5, [8, 4, 2, 4])];
  }
}

function labelOf(element: DiagramBpmnElement): { text: string; placement: 'inside' | 'below' | 'top' } {
  if (element.kind === 'annotation') {
    return { text: element.text, placement: 'inside' };
  }
  if (element.kind === 'event' || element.kind === 'gateway' || element.kind === 'data-object' || element.kind === 'data-store') {
    return { text: element.name, placement: 'below' };
  }
  if ((element.kind === 'subprocess' && element.expanded) || element.kind === 'group') {
    return { text: element.name, placement: 'top' };
  }
  return { text: element.name, placement: 'inside' };
}

/** The node of an element: an embedded symbol at the element size with its label inside or below. */
export function createDiagramBpmnElement(input: { readonly id: string; readonly pageId: string; readonly layerId: string; readonly x: number; readonly y: number; readonly width?: number; readonly height?: number; readonly data: DiagramBpmnElement; readonly parentId?: string; readonly attachment?: DiagramNode['attachment']; readonly extensions?: DiagramJsonObject }): DiagramNode {
  const { data } = input;
  const size = DIAGRAM_BPMN_SIZES[data.kind === 'subprocess' && data.expanded ? 'expanded' : data.kind];
  const lines = data.kind === 'annotation' ? data.text.split('\n') : [];
  const width = input.width ?? (data.kind === 'annotation' ? Math.max(size.width, Math.max(...lines.map((line) => line.length)) * 7 + 28) : size.width);
  const height = input.height ?? (data.kind === 'annotation' ? Math.max(size.height, lines.length * 18 + 16) : size.height);
  const node = createDiagramNotationSymbolNode({
    id: input.id,
    pageId: input.pageId,
    layerId: input.layerId,
    bounds: { x: input.x, y: input.y, width, height },
    module: DIAGRAM_BPMN_MODULE,
    data: data as unknown as DiagramJsonObject,
    symbolId: `tectra.bpmn.${data.kind}`,
    symbolName: data.kind,
    graphics: diagramBpmnGraphics(data, width, height),
    boundary: data.kind === 'event' ? 'ellipse' : data.kind === 'gateway' ? 'diamond' : 'rectangle',
    label: labelOf(data),
    ...(input.parentId ? { parentId: input.parentId } : {}),
    ...(input.attachment ? { attachment: input.attachment } : {}),
    extensions: input.extensions,
  });
  return (data.kind === 'subprocess' && data.expanded) || data.kind === 'group' ? { ...node, container: { sizing: 'fixed' }, ...(data.kind === 'group' ? { frame: true } : {}) } : node;
}

function decorations(flow: DiagramBpmnFlow, sourceKind: string | undefined): { source?: DiagramDecorator; target?: DiagramDecorator; dash?: readonly number[]; type: DiagramConnector['type'] } {
  switch (flow.kind) {
    case 'sequence':
      return {
        type: 'orthogonal',
        target: { kind: 'arrow', size: 9 },
        ...(flow.default ? { source: { kind: 'slash', size: 10 } } : flow.condition && sourceKind && ACTIVITIES.has(sourceKind) ? { source: { kind: 'hollow-diamond', size: 12 } } : {}),
      };
    case 'message':
      return { type: 'orthogonal', source: { kind: 'open-circle', size: 8 }, target: { kind: 'hollow-triangle', size: 10 }, dash: [6, 4] };
    case 'association':
      return { type: 'straight', dash: [2, 3], ...(flow.directed ? { target: { kind: 'open-arrow', size: 9 } } : {}) };
    default:
      return { type: 'straight', dash: [2, 3], target: { kind: 'open-arrow', size: 9 } };
  }
}

/** The connector of a flow: sequence, message, association or data association with their BPMN markers. */
export function createDiagramBpmnFlow(input: { readonly id: string; readonly pageId: string; readonly layerId: string; readonly sourceId: string; readonly targetId: string; readonly data: DiagramBpmnFlow; readonly sourceKind?: string; readonly extensions?: DiagramJsonObject }): DiagramConnector {
  const { data, id } = input;
  const look = decorations(data, input.sourceKind);
  const name = data.kind === 'sequence' ? (data.condition ? `[${data.condition}]${data.name ? ` ${data.name}` : ''}` : data.name) : data.kind === 'message' ? data.name : undefined;
  return {
    id,
    type: look.type,
    pageId: input.pageId,
    layerId: input.layerId,
    source: { kind: 'node', nodeId: input.sourceId },
    target: { kind: 'node', nodeId: input.targetId },
    waypoints: [],
    labels: name ? [{ id: `${id}.label`, text: name, position: { x: 0, y: -10 }, path: { fraction: 0.5 } }] : [],
    ...(look.source ? { sourceDecorator: look.source } : {}),
    ...(look.target ? { targetDecorator: look.target } : {}),
    ...(look.dash ? { strokeDash: look.dash } : {}),
    extensions: withDiagramNotation(input.extensions, DIAGRAM_BPMN_MODULE, 1, data as unknown as DiagramJsonObject),
  };
}

function text(value: unknown, max: number): boolean {
  return typeof value === 'string' && value.length <= max;
}

function optional(value: unknown, check: (value: unknown) => boolean): boolean {
  return value === undefined || check(value);
}

const bool = (value: unknown) => typeof value === 'boolean';
const among = (list: readonly unknown[]) => (value: unknown) => list.includes(value);

function validElement(data: DiagramJsonObject): boolean {
  const keys: Record<string, readonly string[]> = {
    task: ['kind', 'name', 'task', 'loop', 'compensation'],
    subprocess: ['kind', 'name', 'expanded', 'event', 'transaction', 'loop', 'compensation'],
    call: ['kind', 'name', 'calledElement', 'loop'],
    event: ['kind', 'name', 'position', 'definition', 'throwing', 'interrupting'],
    gateway: ['kind', 'name', 'gateway'],
    'data-object': ['kind', 'name', 'collection', 'direction'],
    'data-store': ['kind', 'name'],
    annotation: ['kind', 'text'],
    group: ['kind', 'name'],
  };
  const kind = data['kind'] as string;
  const allowed = keys[kind];
  if (!allowed || Object.keys(data).some((key) => !allowed.includes(key))) {
    return false;
  }
  if (kind === 'annotation') {
    return text(data['text'], 2048);
  }
  if (!text(data['name'], 256)) {
    return false;
  }
  switch (kind) {
    case 'task':
      return among(TASKS)(data['task']) && optional(data['loop'], among(LOOPS)) && optional(data['compensation'], bool);
    case 'subprocess':
      return optional(data['expanded'], bool) && optional(data['event'], bool) && optional(data['transaction'], bool) && optional(data['loop'], among(LOOPS)) && optional(data['compensation'], bool);
    case 'call':
      return optional(data['calledElement'], (value) => text(value, 256)) && optional(data['loop'], among(LOOPS));
    case 'event':
      return among(POSITIONS)(data['position']) && among(DEFINITIONS)(data['definition']) && optional(data['throwing'], bool) && optional(data['interrupting'], bool);
    case 'gateway':
      return among(GATEWAYS)(data['gateway']);
    case 'data-object':
      return optional(data['collection'], bool) && optional(data['direction'], among(['input', 'output']));
    default:
      return true;
  }
}

function validFlow(data: DiagramJsonObject): boolean {
  const keys: Record<string, readonly string[]> = { sequence: ['kind', 'name', 'condition', 'default'], message: ['kind', 'name'], association: ['kind', 'directed'], 'data-association': ['kind'] };
  const allowed = keys[data['kind'] as string];
  return !!allowed && Object.keys(data).every((key) => allowed.includes(key)) && optional(data['name'], (value) => text(value, 256)) && optional(data['condition'], (value) => text(value, 2048)) && optional(data['default'], bool) && optional(data['directed'], bool);
}

function poolOf(model: DiagramModel, id: string): string | null {
  let node = model.nodes.find((candidate) => candidate.id === id);
  while (node) {
    if (node.pool) {
      return node.id;
    }
    node = node.parentId ? model.nodes.find((candidate) => candidate.id === node?.parentId) : undefined;
  }
  return null;
}

/** Rules of BPMN: valid elements and flows; sequence flows between flow nodes of one pool, never into a start or out of an end event; message flows between pools; boundary events on activities; associations to annotations; data associations to data. */
export function createDiagramBpmnModule(): DiagramNotationModule {
  return {
    id: DIAGRAM_BPMN_MODULE,
    version: 1,
    validate(model) {
      const issues: DiagramNotationIssue[] = [];
      const elements = new Map<string, DiagramBpmnElement>();
      for (const node of model.nodes) {
        const data = diagramNotationData(node, DIAGRAM_BPMN_MODULE);
        if (!data) {
          continue;
        }
        if (!validElement(data)) {
          issues.push({ id: node.id, message: `${node.id}: the BPMN element data is not valid.` });
          continue;
        }
        const element = data as unknown as DiagramBpmnElement;
        elements.set(node.id, element);
        if (element.kind === 'event') {
          if (element.position === 'start' && element.throwing) {
            issues.push({ id: node.id, message: `${node.id}: a start event catches; it cannot throw.` });
          }
          if (element.position === 'end' && element.throwing === false) {
            issues.push({ id: node.id, message: `${node.id}: an end event throws.` });
          }
          if (element.position === 'boundary') {
            const host = node.attachment ? model.nodes.find((candidate) => candidate.id === node.attachment?.nodeId) : undefined;
            const hostElement = host ? (diagramNotationData(host, DIAGRAM_BPMN_MODULE) as unknown as DiagramBpmnElement | null) : null;
            if (!hostElement || !ACTIVITIES.has(hostElement.kind)) {
              issues.push({ id: node.id, message: `${node.id}: a boundary event sits on the border of an activity.` });
            }
          }
        }
      }
      for (const connector of model.connectors) {
        const data = diagramNotationData(connector, DIAGRAM_BPMN_MODULE);
        if (!data) {
          continue;
        }
        if (!validFlow(data)) {
          issues.push({ id: connector.id, message: `${connector.id}: the BPMN flow data is not valid.` });
          continue;
        }
        const flow = data as unknown as DiagramBpmnFlow;
        const sourceId = connector.source.kind === 'node' ? connector.source.nodeId : null;
        const targetId = connector.target.kind === 'node' ? connector.target.nodeId : null;
        const source = sourceId ? elements.get(sourceId) : undefined;
        const target = targetId ? elements.get(targetId) : undefined;
        if (flow.kind === 'sequence') {
          if (!source || !target || !FLOW_NODES.has(source.kind) || !FLOW_NODES.has(target.kind)) {
            issues.push({ id: connector.id, message: `${connector.id}: a sequence flow joins tasks, events, gateways and subprocesses.` });
          } else if (source.kind === 'event' && source.position === 'end') {
            issues.push({ id: connector.id, message: `${connector.id}: nothing flows out of an end event.` });
          } else if (target.kind === 'event' && (target.position === 'start' || target.position === 'boundary')) {
            issues.push({ id: connector.id, message: `${connector.id}: nothing flows into a start or boundary event.` });
          } else if (poolOf(model, sourceId as string) !== poolOf(model, targetId as string)) {
            issues.push({ id: connector.id, message: `${connector.id}: a sequence flow stays inside one pool; use a message flow between pools.` });
          }
        } else if (flow.kind === 'message') {
          const from = sourceId ? poolOf(model, sourceId) : null;
          const to = targetId ? poolOf(model, targetId) : null;
          if (!from || !to || from === to) {
            issues.push({ id: connector.id, message: `${connector.id}: a message flow joins two different pools.` });
          }
        } else if (flow.kind === 'association') {
          if (source?.kind !== 'annotation' && target?.kind !== 'annotation') {
            issues.push({ id: connector.id, message: `${connector.id}: an association has a text annotation at one end.` });
          }
        } else {
          const data = [source, target].filter((element) => element?.kind === 'data-object' || element?.kind === 'data-store').length;
          if (data !== 1 || !source || !target) {
            issues.push({ id: connector.id, message: `${connector.id}: a data association joins a data object or store with an activity or event.` });
          }
        }
      }
      return issues;
    },
    warnings(model) {
      const warnings: DiagramNotationIssue[] = [];
      const incoming = new Map<string, number>();
      const outgoing = new Map<string, DiagramConnector[]>();
      for (const connector of model.connectors) {
        const flow = readDiagramBpmnFlow(connector);
        if (flow?.kind === 'sequence' && connector.source.kind === 'node' && connector.target.kind === 'node') {
          incoming.set(connector.target.nodeId, (incoming.get(connector.target.nodeId) ?? 0) + 1);
          outgoing.set(connector.source.nodeId, [...(outgoing.get(connector.source.nodeId) ?? []), connector]);
        }
      }
      let starts = 0;
      let flowNodes = 0;
      for (const node of model.nodes) {
        const element = readDiagramBpmnElement(node);
        if (!element || !FLOW_NODES.has(element.kind)) {
          continue;
        }
        flowNodes += 1;
        const named = 'name' in element ? element.name.trim() : 'x';
        const ins = incoming.get(node.id) ?? 0;
        const outs = outgoing.get(node.id) ?? [];
        if (ACTIVITIES.has(element.kind) && !named) {
          warnings.push({ id: node.id, message: 'The activity has no name.' });
        }
        if (element.kind === 'event' && element.position === 'start') {
          starts += 1;
          if (outs.length === 0) {
            warnings.push({ id: node.id, message: 'The start event leads nowhere.' });
          }
        } else if (element.kind === 'event' && element.position === 'end') {
          if (ins === 0) {
            warnings.push({ id: node.id, message: 'Nothing reaches the end event.' });
          }
        } else if (element.kind === 'event' && element.position === 'boundary') {
          if (outs.length === 0) {
            warnings.push({ id: node.id, message: 'The boundary event leads nowhere.' });
          }
        } else if (ins === 0 && outs.length === 0) {
          warnings.push({ id: node.id, message: 'The element is not connected.' });
        }
        if (element.kind === 'gateway') {
          if (ins <= 1 && outs.length <= 1) {
            warnings.push({ id: node.id, message: 'The gateway neither splits nor joins.' });
          }
          const conditional = outs.filter((connector) => (readDiagramBpmnFlow(connector) as { condition?: string }).condition);
          if ((element.gateway === 'exclusive' || element.gateway === 'inclusive') && conditional.length > 0 && !outs.some((connector) => (readDiagramBpmnFlow(connector) as { default?: boolean }).default)) {
            warnings.push({ id: node.id, message: 'The gateway has conditions but no default flow.' });
          }
        }
      }
      if (flowNodes > 0 && starts === 0) {
        warnings.push({ id: '', message: 'The process has no start event.' });
      }
      return warnings;
    },
  };
}

function taken(model: DiagramModel): (id: string) => boolean {
  const ids = new Set<string>([...model.nodes.map((node) => node.id), ...model.connectors.map((connector) => connector.id)]);
  model.nodes.forEach((node) => [...node.labels, ...node.ports].forEach((entry) => ids.add(entry.id)));
  model.connectors.forEach((connector) => connector.labels.forEach((label) => ids.add(label.id)));
  return (id) => ids.has(id);
}

/** Edits of a BPMN diagram; every call is one transaction and one undo step. */
export class DiagramBpmnEditor {
  constructor(
    /** The store edits go to. */
    readonly store: DiagramStore,
  ) {}

  /** Adds an element at a point of a page, or inside a lane or expanded subprocess with `parentId` (point in its frame). */
  add(input: { readonly data: DiagramBpmnElement; readonly x: number; readonly y: number; readonly id?: string; readonly pageId?: string; readonly parentId?: string; readonly width?: number; readonly height?: number }): DiagramNotationEditResult {
    const model = this.store.getSnapshot();
    const parent = input.parentId ? model.nodes.find((node) => node.id === input.parentId) : undefined;
    const pageId = parent?.pageId ?? input.pageId ?? model.pages[0].id;
    const layerId = parent?.layerId ?? model.layers.find((layer) => layer.pageId === pageId)?.id ?? model.layers[0].id;
    const id = input.id ?? freeDiagramNotationId(taken(model), input.data.kind);
    const node = createDiagramBpmnElement({ id, pageId, layerId, x: input.x, y: input.y, width: input.width, height: input.height, data: input.data, ...(input.parentId ? { parentId: input.parentId } : {}) });
    return commitDiagramNotationEdit(this.store, [{ kind: 'add', collection: 'nodes', record: node }], [id]);
  }

  /** Adds a boundary event on a side of an activity. */
  addBoundaryEvent(activityId: string, data: Omit<Extract<DiagramBpmnElement, { kind: 'event' }>, 'kind' | 'position'>, side: 'top' | 'right' | 'bottom' | 'left' = 'bottom', offset = 0.5, id?: string): DiagramNotationEditResult {
    const activity = this.store.getRecord('nodes', activityId);
    if (!activity) {
      return rejectDiagramNotationEdit(`${activityId} does not exist.`);
    }
    const eventId = id ?? freeDiagramNotationId(taken(this.store.getSnapshot()), `${activityId}-boundary`);
    const { width, height } = activity.bounds;
    const centre = side === 'top' ? { x: width * offset, y: 0 } : side === 'bottom' ? { x: width * offset, y: height } : side === 'left' ? { x: 0, y: height * offset } : { x: width, y: height * offset };
    const size = DIAGRAM_BPMN_SIZES.event;
    const node = createDiagramBpmnElement({ id: eventId, pageId: activity.pageId, layerId: activity.layerId, x: centre.x - size.width / 2, y: centre.y - size.height / 2, data: { kind: 'event', position: 'boundary', ...data }, parentId: activityId, attachment: { nodeId: activityId, side, offset } });
    return commitDiagramNotationEdit(this.store, [{ kind: 'add', collection: 'nodes', record: node }], [eventId]);
  }

  /** Changes an element and redraws it. */
  update(id: string, changes: Partial<DiagramBpmnElement>): DiagramNotationEditResult {
    const node = this.store.getRecord('nodes', id);
    const data = node ? readDiagramBpmnElement(node) : null;
    if (!node || !data) {
      return rejectDiagramNotationEdit(`${id} is not a BPMN element.`);
    }
    const next: Record<string, unknown> = { ...data, ...changes, kind: data.kind };
    for (const key of Object.keys(next)) {
      if (next[key] === undefined || next[key] === '' || (next[key] === false && key !== 'throwing' && key !== 'interrupting')) {
        if (key !== 'name' && key !== 'text') {
          delete next[key];
        }
      }
    }
    const element = next as unknown as DiagramBpmnElement;
    const resized = 'expanded' in changes && data.kind === 'subprocess' ? DIAGRAM_BPMN_SIZES[element.kind === 'subprocess' && element.expanded ? 'expanded' : 'subprocess'] : node.bounds;
    const record = createDiagramBpmnElement({ id, pageId: node.pageId, layerId: node.layerId, x: node.bounds.x, y: node.bounds.y, width: resized.width, height: resized.height, data: element, ...(node.parentId ? { parentId: node.parentId } : {}), ...(node.attachment ? { attachment: node.attachment } : {}) });
    const flows = this.store
      .getSnapshot()
      .connectors.filter((connector) => connector.source.kind === 'node' && connector.source.nodeId === id && readDiagramBpmnFlow(connector)?.kind === 'sequence')
      .map((connector) => ({ kind: 'replace' as const, collection: 'connectors' as const, record: { ...connector, ...createDiagramBpmnFlow({ id: connector.id, pageId: connector.pageId, layerId: connector.layerId, sourceId: id, targetId: (connector.target as { nodeId: string }).nodeId, data: readDiagramBpmnFlow(connector) as DiagramBpmnFlow, sourceKind: element.kind, extensions: connector.extensions }) } }));
    return commitDiagramNotationEdit(this.store, [{ kind: 'replace', collection: 'nodes', record: { ...node, ...record, extensions: { ...node.extensions, ...record.extensions } } }, ...flows]);
  }

  /** Connects two elements with a flow. */
  connect(input: { readonly sourceId: string; readonly targetId: string; readonly data: DiagramBpmnFlow; readonly id?: string }): DiagramNotationEditResult {
    const source = this.store.getRecord('nodes', input.sourceId);
    if (!source || !this.store.getRecord('nodes', input.targetId)) {
      return rejectDiagramNotationEdit('Both ends of a flow are nodes.');
    }
    const id = input.id ?? freeDiagramNotationId(taken(this.store.getSnapshot()), `${input.sourceId}-${input.targetId}`);
    const connector = createDiagramBpmnFlow({ id, pageId: source.pageId, layerId: source.layerId, sourceId: input.sourceId, targetId: input.targetId, data: input.data, sourceKind: readDiagramBpmnElement(source)?.kind });
    return commitDiagramNotationEdit(this.store, [{ kind: 'add', collection: 'connectors', record: connector }], [id]);
  }

  /** Changes a flow. */
  updateFlow(id: string, changes: Record<string, unknown>): DiagramNotationEditResult {
    const connector = this.store.getRecord('connectors', id);
    const data = connector ? readDiagramBpmnFlow(connector) : null;
    if (!connector || !data || connector.source.kind !== 'node' || connector.target.kind !== 'node') {
      return rejectDiagramNotationEdit(`${id} is not a BPMN flow.`);
    }
    const next: Record<string, unknown> = { ...data, ...changes, kind: data.kind };
    for (const key of Object.keys(next)) {
      if (next[key] === '' || next[key] === false || next[key] === undefined) {
        delete next[key];
      }
    }
    const source = this.store.getRecord('nodes', connector.source.nodeId);
    const record = createDiagramBpmnFlow({ id, pageId: connector.pageId, layerId: connector.layerId, sourceId: connector.source.nodeId, targetId: connector.target.nodeId, data: next as unknown as DiagramBpmnFlow, sourceKind: source ? readDiagramBpmnElement(source)?.kind : undefined, extensions: connector.extensions });
    return commitDiagramNotationEdit(this.store, [{ kind: 'replace', collection: 'connectors', record: { ...connector, ...record, sourceDecorator: record.sourceDecorator, targetDecorator: record.targetDecorator, strokeDash: record.strokeDash } as DiagramConnector }]);
  }
}

const option = (value: string) => ({ label: value === 'none' ? 'None' : value[0].toUpperCase() + value.slice(1).replace('-', ' '), value });

function elementFields(element: DiagramBpmnElement): DiagramNotationField[] {
  const name: DiagramNotationField = element.kind === 'annotation' ? { kind: 'text', key: 'text', label: 'Text', value: element.text, multiline: true } : { kind: 'text', key: 'name', label: 'Name', value: element.name };
  const loop: DiagramNotationField = { kind: 'select', key: 'loop', label: 'Loop', value: 'loop' in element ? (element.loop ?? '') : '', options: [{ label: 'None', value: '' }, ...LOOPS.map(option)] };
  switch (element.kind) {
    case 'task':
      return [name, { kind: 'select', key: 'task', label: 'Task type', value: element.task, options: TASKS.map(option) }, loop, { kind: 'toggle', key: 'compensation', label: 'Compensation', value: element.compensation ?? false }];
    case 'subprocess':
      return [name, { kind: 'toggle', key: 'expanded', label: 'Expanded', value: element.expanded ?? false }, { kind: 'toggle', key: 'event', label: 'Event subprocess', value: element.event ?? false }, { kind: 'toggle', key: 'transaction', label: 'Transaction', value: element.transaction ?? false }, loop];
    case 'call':
      return [name, { kind: 'text', key: 'calledElement', label: 'Called element', value: element.calledElement ?? '' }, loop];
    case 'event':
      return [
        name,
        { kind: 'select', key: 'definition', label: 'Trigger', value: element.definition, options: DEFINITIONS.map(option) },
        ...(element.position === 'intermediate' ? [{ kind: 'toggle' as const, key: 'throwing', label: 'Throwing', value: element.throwing ?? false }] : []),
        ...(element.position === 'boundary' || element.position === 'start' ? [{ kind: 'toggle' as const, key: 'interrupting', label: 'Interrupting', value: element.interrupting ?? true }] : []),
      ];
    case 'gateway':
      return [name, { kind: 'select', key: 'gateway', label: 'Gateway type', value: element.gateway, options: GATEWAYS.map(option) }];
    case 'data-object':
      return [name, { kind: 'toggle', key: 'collection', label: 'Collection', value: element.collection ?? false }, { kind: 'select', key: 'direction', label: 'Direction', value: element.direction ?? '', options: [{ label: 'None', value: '' }, option('input'), option('output')] }];
    default:
      return [name];
  }
}

const TITLES: Record<DiagramBpmnElement['kind'], string> = { task: 'Task', subprocess: 'Subprocess', call: 'Call activity', event: 'Event', gateway: 'Gateway', 'data-object': 'Data object', 'data-store': 'Data store', annotation: 'Text annotation', group: 'Group' };

/** BPMN for `tx-diagram-notation-inspector`. */
export function createDiagramBpmnNotation(): DiagramNotationDefinition {
  const module = createDiagramBpmnModule();
  const all = module.warnings as (model: DiagramModel) => readonly DiagramNotationIssue[];
  const warningsOf = (model: DiagramModel, id: string) => all(model).filter((issue) => issue.id === id).map((issue) => issue.message);
  return {
    id: DIAGRAM_BPMN_MODULE,
    module,
    warnings: all,
    form(model, id) {
      const node = model.nodes.find((candidate) => candidate.id === id);
      const element = node ? readDiagramBpmnElement(node) : null;
      if (element) {
        return { title: element.kind === 'event' ? `${option(element.position).label} event` : TITLES[element.kind], warnings: warningsOf(model, id), fields: elementFields(element) };
      }
      const connector = model.connectors.find((candidate) => candidate.id === id);
      const flow = connector ? readDiagramBpmnFlow(connector) : null;
      if (!flow) {
        return null;
      }
      const fields: DiagramNotationField[] =
        flow.kind === 'sequence'
          ? [
              { kind: 'text', key: 'name', label: 'Name', value: flow.name ?? '' },
              { kind: 'text', key: 'condition', label: 'Condition', value: flow.condition ?? '' },
              { kind: 'toggle', key: 'default', label: 'Default flow', value: flow.default ?? false },
            ]
          : flow.kind === 'message'
            ? [{ kind: 'text', key: 'name', label: 'Name', value: flow.name ?? '' }]
            : flow.kind === 'association'
              ? [{ kind: 'toggle', key: 'directed', label: 'Directed', value: flow.directed ?? false }]
              : [];
      return { title: flow.kind === 'sequence' ? 'Sequence flow' : flow.kind === 'message' ? 'Message flow' : flow.kind === 'association' ? 'Association' : 'Data association', warnings: warningsOf(model, id), fields };
    },
    change(store, id, path, value) {
      const editor = new DiagramBpmnEditor(store);
      return store.getRecord('connectors', id) ? editor.updateFlow(id, { [path[0]]: value }) : editor.update(id, { [path[0]]: value } as Partial<DiagramBpmnElement>);
    },
  };
}
