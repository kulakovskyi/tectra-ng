import { type DiagramBpmnElement, type DiagramBpmnEventDefinition, type DiagramBpmnFlow, type DiagramBpmnTaskType, createDiagramBpmnElement, createDiagramBpmnFlow, readDiagramBpmnElement, readDiagramBpmnFlow } from '@tectra-ng/diagram/bpmn';
import {
  type DiagramBounds,
  type DiagramConnectorInput,
  type DiagramModel,
  type DiagramModelInput,
  type DiagramNode,
  type DiagramNodeInput,
  type DiagramPoint,
  createDiagramScene,
  flattenDiagramPath,
  isDiagramId,
  layoutDiagramPool,
} from '@tectra-ng/diagram/model';
import { type DiagramXmlElement, type DiagramXmlLimits, DiagramXmlError, escapeDiagramXml, parseDiagramXml } from './xml';

/** BPMN 2.0 model namespace. */
export const DIAGRAM_BPMN_NS = 'http://www.omg.org/spec/BPMN/20100524/MODEL';
const BPMNDI = 'http://www.omg.org/spec/BPMN/20100524/DI';
const DC = 'http://www.omg.org/spec/DD/20100524/DC';
const DI = 'http://www.omg.org/spec/DD/20100524/DI';

/** A problem of a BPMN XML import or export. */
export interface DiagramBpmnXmlDiagnostic {
  /** `error` stops the import, `warning` does not. */
  readonly severity: 'error' | 'warning';
  /** Kind: `invalid-xml`, `not-bpmn`, `unsupported`, `missing-reference`, `no-layout` … */
  readonly code: string;
  /** What happened, in English. */
  readonly message: string;
  /** XML id it is about. */
  readonly id?: string;
}

/** An imported model and the XML id of every record. */
export interface DiagramBpmnXmlImport {
  /** The model, ready for `createDiagramStore` or a `replace-model` command. */
  readonly model: DiagramModelInput;
  /** XML id by model id. */
  readonly identities: ReadonlyMap<string, string>;
  /** Counts of what was read. */
  readonly counts: { readonly pools: number; readonly elements: number; readonly flows: number };
}

/** Result of reading BPMN XML. */
export type DiagramBpmnXmlResult = { readonly ok: true; readonly value: DiagramBpmnXmlImport; readonly diagnostics: readonly DiagramBpmnXmlDiagnostic[] } | { readonly ok: false; readonly diagnostics: readonly DiagramBpmnXmlDiagnostic[] };

/** Options of `writeDiagramBpmnXml`. */
export interface DiagramBpmnXmlOptions {
  /** Page to write, the first one by default. */
  readonly pageId?: string;
  /** Id of the definitions element, `definitions` by default. */
  readonly definitionsId?: string;
  /** Exporter name written into the document. */
  readonly exporter?: string;
}

const TASK_TAG: Record<DiagramBpmnTaskType, string> = { none: 'task', user: 'userTask', service: 'serviceTask', script: 'scriptTask', send: 'sendTask', receive: 'receiveTask', manual: 'manualTask', 'business-rule': 'businessRuleTask' };
const TAG_TASK = Object.fromEntries(Object.entries(TASK_TAG).map(([task, tag]) => [tag, task])) as Record<string, DiagramBpmnTaskType>;
const DEFINITION_TAG: Record<Exclude<DiagramBpmnEventDefinition, 'none' | 'multiple'>, string> = {
  message: 'messageEventDefinition',
  timer: 'timerEventDefinition',
  error: 'errorEventDefinition',
  signal: 'signalEventDefinition',
  escalation: 'escalationEventDefinition',
  conditional: 'conditionalEventDefinition',
  compensation: 'compensateEventDefinition',
  link: 'linkEventDefinition',
  terminate: 'terminateEventDefinition',
  cancel: 'cancelEventDefinition',
};
const TAG_DEFINITION = Object.fromEntries(Object.entries(DEFINITION_TAG).map(([definition, tag]) => [tag, definition])) as Record<string, DiagramBpmnEventDefinition>;
const GATEWAY_TAG = { exclusive: 'exclusiveGateway', inclusive: 'inclusiveGateway', parallel: 'parallelGateway', 'event-based': 'eventBasedGateway', complex: 'complexGateway' } as const;
const TAG_GATEWAY = Object.fromEntries(Object.entries(GATEWAY_TAG).map(([gateway, tag]) => [tag, gateway])) as Record<string, keyof typeof GATEWAY_TAG>;
const NCNAME = /^[A-Za-z_][\w.-]*$/;

function n(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function attrs(values: Record<string, string | undefined | false>): string {
  return Object.entries(values)
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    .map(([key, value]) => ` ${key}="${escapeDiagramXml(value)}"`)
    .join('');
}

/** Writes the BPMN records of a page as BPMN 2.0 XML with diagram interchange: pools as participants with lanes, every element, flow, data association, annotation and group, shapes and edge waypoints. */
export function writeDiagramBpmnXml(model: DiagramModel, options: DiagramBpmnXmlOptions = {}): { readonly xml: string; readonly identities: ReadonlyMap<string, string>; readonly diagnostics: readonly DiagramBpmnXmlDiagnostic[] } {
  const pageId = options.pageId ?? model.pages[0].id;
  const scene = createDiagramScene(model, pageId);
  const diagnostics: DiagramBpmnXmlDiagnostic[] = [];
  const identities = new Map<string, string>();
  const used = new Set<string>();
  const xmlId = (id: string) => {
    const known = identities.get(id);
    if (known) {
      return known;
    }
    let candidate = NCNAME.test(id) ? id : `_${id.replace(/[^\w.-]/g, '_')}`;
    while (used.has(candidate)) {
      candidate = `${candidate}_`;
    }
    used.add(candidate);
    identities.set(id, candidate);
    return candidate;
  };
  const nodes = model.nodes.filter((node) => node.pageId === pageId);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const pools = nodes.filter((node) => node.pool);
  const poolOf = (id: string): DiagramNode | null => {
    let node = byId.get(id);
    while (node) {
      if (node.pool) {
        return node;
      }
      node = node.parentId ? byId.get(node.parentId) : undefined;
    }
    return null;
  };
  const elements = nodes.map((node) => ({ node, data: readDiagramBpmnElement(node) })).filter((entry): entry is { node: DiagramNode; data: DiagramBpmnElement } => !!entry.data);
  const connectors = model.connectors.filter((connector) => connector.pageId === pageId).map((connector) => ({ connector, flow: readDiagramBpmnFlow(connector) })).filter((entry): entry is { connector: (typeof model.connectors)[number]; flow: DiagramBpmnFlow } => !!entry.flow);
  const endOf = (end: (typeof model.connectors)[number]['source']) => (end.kind === 'node' ? end.nodeId : null);
  const defaults = new Map<string, string>();
  for (const { connector, flow } of connectors) {
    const source = endOf(connector.source);
    if (flow.kind === 'sequence' && flow.default && source) {
      defaults.set(source, xmlId(connector.id));
    }
  }
  const categories: string[] = [];
  const write = (node: DiagramNode, data: DiagramBpmnElement, inner: (owner: string) => string): string => {
    const id = xmlId(node.id);
    const name = 'name' in data ? data.name || undefined : undefined;
    const loop = 'loop' in data && data.loop ? (data.loop === 'standard' ? '<bpmn:standardLoopCharacteristics/>' : `<bpmn:multiInstanceLoopCharacteristics${data.loop === 'sequential' ? ' isSequential="true"' : ''}/>`) : '';
    const compensation = 'compensation' in data && data.compensation ? 'true' : undefined;
    const outputs = connectors
      .filter(({ connector, flow }) => flow.kind === 'data-association' && endOf(connector.source) === node.id)
      .map(({ connector }) => `<bpmn:dataOutputAssociation${attrs({ id: xmlId(connector.id) })}><bpmn:targetRef>${xmlId(endOf(connector.target) as string)}</bpmn:targetRef></bpmn:dataOutputAssociation>`)
      .join('');
    const inputs = connectors
      .filter(({ connector, flow }) => flow.kind === 'data-association' && endOf(connector.target) === node.id)
      .map(({ connector }) => `<bpmn:dataInputAssociation${attrs({ id: xmlId(connector.id) })}><bpmn:sourceRef>${xmlId(endOf(connector.source) as string)}</bpmn:sourceRef></bpmn:dataInputAssociation>`)
      .join('');
    switch (data.kind) {
      case 'task':
        return `<bpmn:${TASK_TAG[data.task]}${attrs({ id, name, isForCompensation: compensation, default: defaults.get(node.id) })}>${loop}${inputs}${outputs}</bpmn:${TASK_TAG[data.task]}>`;
      case 'subprocess': {
        const tag = data.transaction ? 'transaction' : 'subProcess';
        return `<bpmn:${tag}${attrs({ id, name, triggeredByEvent: data.event ? 'true' : undefined, isForCompensation: compensation, default: defaults.get(node.id) })}>${loop}${inputs}${outputs}${inner(node.id)}</bpmn:${tag}>`;
      }
      case 'call':
        return `<bpmn:callActivity${attrs({ id, name, calledElement: data.calledElement, default: defaults.get(node.id) })}>${loop}${inputs}${outputs}</bpmn:callActivity>`;
      case 'event': {
        const tag = data.position === 'start' ? 'startEvent' : data.position === 'end' ? 'endEvent' : data.position === 'boundary' ? 'boundaryEvent' : data.throwing ? 'intermediateThrowEvent' : 'intermediateCatchEvent';
        const definitions = data.definition === 'none' ? [] : data.definition === 'multiple' ? ['messageEventDefinition', 'signalEventDefinition'] : [DEFINITION_TAG[data.definition]];
        const extra =
          data.position === 'boundary'
            ? { attachedToRef: node.attachment ? xmlId(node.attachment.nodeId) : undefined, cancelActivity: data.interrupting === false ? 'false' : undefined }
            : data.position === 'start'
              ? { isInterrupting: data.interrupting === false ? 'false' : undefined }
              : {};
        return `<bpmn:${tag}${attrs({ id, name, ...extra })}>${inputs}${outputs}${definitions.map((definition) => `<bpmn:${definition}/>`).join('')}</bpmn:${tag}>`;
      }
      case 'gateway':
        return `<bpmn:${GATEWAY_TAG[data.gateway]}${attrs({ id, name, default: defaults.get(node.id) })}/>`;
      case 'data-object':
        return `<bpmn:dataObject${attrs({ id: `${id}_object`, isCollection: data.collection ? 'true' : undefined })}/><bpmn:dataObjectReference${attrs({ id, name, dataObjectRef: `${id}_object` })}/>`;
      case 'data-store':
        return `<bpmn:dataStoreReference${attrs({ id, name })}/>`;
      case 'annotation':
        return `<bpmn:textAnnotation${attrs({ id })}><bpmn:text>${escapeDiagramXml(data.text)}</bpmn:text></bpmn:textAnnotation>`;
      default:
        categories.push(`<bpmn:categoryValue${attrs({ id: `${id}_value`, value: data.name })}/>`);
        return `<bpmn:group${attrs({ id, categoryValueRef: `${id}_value` })}/>`;
    }
  };
  const elementParent = (node: DiagramNode): string | null => {
    let current = node.attachment ? byId.get(node.attachment.nodeId) : node;
    current = current?.parentId ? byId.get(current.parentId) : undefined;
    while (current) {
      if (readDiagramBpmnElement(current)) {
        return current.id;
      }
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return null;
  };
  const flowXml = (container: string | null, pool: DiagramNode | null): string =>
    connectors
      .filter(({ connector, flow }) => {
        const source = byId.get(endOf(connector.source) ?? '');
        return (flow.kind === 'sequence' || flow.kind === 'association') && !!source && elementParent(source) === container && poolOf(source.id) === pool;
      })
      .map(({ connector, flow }) => {
        const common = { id: xmlId(connector.id), sourceRef: xmlId(endOf(connector.source) ?? ''), targetRef: xmlId(endOf(connector.target) ?? '') };
        if (flow.kind === 'sequence') {
          return `<bpmn:sequenceFlow${attrs({ ...common, name: flow.name })}>${flow.condition ? `<bpmn:conditionExpression xsi:type="bpmn:tFormalExpression">${escapeDiagramXml(flow.condition)}</bpmn:conditionExpression>` : ''}</bpmn:sequenceFlow>`;
        }
        return `<bpmn:association${attrs({ ...common, associationDirection: (flow as { directed?: boolean }).directed ? 'One' : 'None' })}/>`;
      })
      .join('');
  const children = (container: string | null, pool: DiagramNode | null): string =>
    elements
      .filter(({ node }) => poolOf(node.id) === pool && elementParent(node) === container)
      .map(({ node, data }) => write(node, data, (owner) => children(owner, pool) + flowXml(owner, pool)))
      .join('');
  const processes: string[] = [];
  const participants: string[] = [];
  for (const pool of pools) {
    const processId = xmlId(`${pool.id}-process`);
    participants.push(`<bpmn:participant${attrs({ id: xmlId(pool.id), name: pool.labels[0]?.text || undefined, processRef: processId })}/>`);
    const lanes = (pool.pool?.lanes ?? []).map((lane) => {
      const refs = elements.filter(({ node }) => node.parentId === lane.id).map(({ node }) => `<bpmn:flowNodeRef>${xmlId(node.id)}</bpmn:flowNodeRef>`).join('');
      return `<bpmn:lane${attrs({ id: xmlId(lane.id), name: lane.name || undefined })}>${refs}</bpmn:lane>`;
    });
    processes.push(`<bpmn:process${attrs({ id: processId, isExecutable: 'false' })}><bpmn:laneSet${attrs({ id: xmlId(`${pool.id}-lanes`) })}>${lanes.join('')}</bpmn:laneSet>${children(null, pool)}${flowXml(null, pool)}</bpmn:process>`);
  }
  if (elements.some(({ node }) => !poolOf(node.id)) || pools.length === 0) {
    processes.push(`<bpmn:process${attrs({ id: xmlId('process'), isExecutable: 'false' })}>${children(null, null)}${flowXml(null, null)}</bpmn:process>`);
  }
  const messages = connectors
    .filter(({ flow }) => flow.kind === 'message')
    .map(({ connector, flow }) => `<bpmn:messageFlow${attrs({ id: xmlId(connector.id), name: (flow as { name?: string }).name, sourceRef: xmlId(endOf(connector.source) ?? ''), targetRef: xmlId(endOf(connector.target) ?? '') })}/>`)
    .join('');
  const collaboration = pools.length > 0 ? `<bpmn:collaboration${attrs({ id: xmlId('collaboration') })}>${participants.join('')}${messages}</bpmn:collaboration>` : '';
  const planeTarget = pools.length > 0 ? xmlId('collaboration') : xmlId('process');
  const shapes: string[] = [];
  for (const node of nodes) {
    const element = readDiagramBpmnElement(node);
    if (!element && !node.pool && !node.laneOf) {
      continue;
    }
    const box = (scene.nodes.get(node.id) as { worldBounds: DiagramBounds }).worldBounds;
    const extra = node.pool || node.laneOf ? ' isHorizontal="true"' : element?.kind === 'subprocess' ? ` isExpanded="${element.expanded ? 'true' : 'false'}"` : '';
    shapes.push(`<bpmndi:BPMNShape${attrs({ id: `${xmlId(node.id)}_di`, bpmnElement: xmlId(node.id) })}${extra}><dc:Bounds x="${n(box.x)}" y="${n(box.y)}" width="${n(box.width)}" height="${n(box.height)}"/></bpmndi:BPMNShape>`);
  }
  for (const { connector } of connectors) {
    const points = flattenDiagramPath((scene.connectors.get(connector.id) as { path: Parameters<typeof flattenDiagramPath>[0] }).path);
    shapes.push(`<bpmndi:BPMNEdge${attrs({ id: `${xmlId(connector.id)}_di`, bpmnElement: xmlId(connector.id) })}>${points.map((point) => `<di:waypoint x="${n(point.x)}" y="${n(point.y)}"/>`).join('')}</bpmndi:BPMNEdge>`);
  }
  if (connectors.some(({ flow }) => flow.kind === 'message') && pools.length < 2) {
    diagnostics.push({ severity: 'warning', code: 'message-without-pools', message: 'Message flows are written without two pools.' });
  }
  const category = categories.length > 0 ? `<bpmn:category${attrs({ id: xmlId('categories') })}>${categories.join('')}</bpmn:category>` : '';
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="${DIAGRAM_BPMN_NS}" xmlns:bpmndi="${BPMNDI}" xmlns:dc="${DC}" xmlns:di="${DI}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"${attrs({ id: options.definitionsId ?? 'definitions', targetNamespace: 'http://bpmn.io/schema/bpmn', exporter: options.exporter ?? 'tectra-ng diagram', exporterVersion: '1' })}>${category}${collaboration}${processes.join('')}<bpmndi:BPMNDiagram id="diagram"><bpmndi:BPMNPlane id="plane" bpmnElement="${planeTarget}">${shapes.join('')}</bpmndi:BPMNPlane></bpmndi:BPMNDiagram></bpmn:definitions>
`;
  return { xml, identities, diagnostics };
}

function child(element: DiagramXmlElement, name: string, ns = DIAGRAM_BPMN_NS): DiagramXmlElement | undefined {
  return element.children.find((entry) => entry.ns === ns && entry.name === name);
}

function all(element: DiagramXmlElement, name: string, ns = DIAGRAM_BPMN_NS): DiagramXmlElement[] {
  return element.children.filter((entry) => entry.ns === ns && entry.name === name);
}

/** Reads BPMN 2.0 XML into a model of BPMN records: pools and lanes, elements with their glyphs, flows, positions from diagram interchange (elements without one are lined up with a warning). The XML is parsed by a strict reader without DTD or entities. */
export function readDiagramBpmnXml(text: string, limits: DiagramXmlLimits = {}): DiagramBpmnXmlResult {
  let root: DiagramXmlElement;
  try {
    root = parseDiagramXml(text, limits);
  } catch (error) {
    return { ok: false, diagnostics: [{ severity: 'error', code: 'invalid-xml', message: error instanceof DiagramXmlError ? error.message : 'The document is not XML.' }] };
  }
  if (root.ns !== DIAGRAM_BPMN_NS || root.name !== 'definitions') {
    return { ok: false, diagnostics: [{ severity: 'error', code: 'not-bpmn', message: 'The document is not BPMN 2.0: its root is not bpmn:definitions.' }] };
  }
  const diagnostics: DiagramBpmnXmlDiagnostic[] = [];
  const shapes = new Map<string, { bounds: DiagramBounds; expanded?: boolean }>();
  const edges = new Map<string, DiagramPoint[]>();
  for (const diagram of all(root, 'BPMNDiagram', BPMNDI)) {
    for (const plane of all(diagram, 'BPMNPlane', BPMNDI)) {
      for (const entry of plane.children) {
        const ref = entry.attributes['bpmnElement'];
        if (entry.name === 'BPMNShape' && ref) {
          const bounds = child(entry, 'Bounds', DC);
          if (bounds) {
            shapes.set(ref, { bounds: { x: Number(bounds.attributes['x']), y: Number(bounds.attributes['y']), width: Number(bounds.attributes['width']), height: Number(bounds.attributes['height']) }, ...(entry.attributes['isExpanded'] ? { expanded: entry.attributes['isExpanded'] === 'true' } : {}) });
          }
        } else if (entry.name === 'BPMNEdge' && ref) {
          edges.set(ref, all(entry, 'waypoint', DI).map((point) => ({ x: Number(point.attributes['x']), y: Number(point.attributes['y']) })));
        }
      }
    }
  }
  const usedIds = new Set<string>();
  const identities = new Map<string, string>();
  const modelId = (xml: string): string => {
    let candidate = xml.replace(/^[^A-Za-z0-9]+/, '').replace(/[^A-Za-z0-9._:-]/g, '-').slice(0, 100) || 'element';
    if (!isDiagramId(candidate)) {
      candidate = `x${candidate}`;
    }
    while (usedIds.has(candidate)) {
      candidate = `${candidate}-2`;
    }
    usedIds.add(candidate);
    identities.set(candidate, xml);
    return candidate;
  };
  const ids = new Map<string, string>();
  const idOf = (xml: string) => {
    const known = ids.get(xml);
    if (known) {
      return known;
    }
    const value = modelId(xml);
    ids.set(xml, value);
    return value;
  };
  const nodes: DiagramNodeInput[] = [];
  const connectors: DiagramConnectorInput[] = [];
  const absolute = new Map<string, DiagramBounds>();
  const kinds = new Map<string, string>();
  const groupNames = new Map<string, string>();
  for (const category of all(root, 'category')) {
    for (const value of all(category, 'categoryValue')) {
      groupNames.set(value.attributes['id'] ?? '', value.attributes['value'] ?? '');
    }
  }
  let fallback = 0;
  const place = (xml: string, size: { width: number; height: number }): DiagramBounds => {
    const shape = shapes.get(xml);
    if (shape && [shape.bounds.x, shape.bounds.y, shape.bounds.width, shape.bounds.height].every(Number.isFinite)) {
      return shape.bounds;
    }
    diagnostics.push({ severity: 'warning', code: 'no-layout', message: `${xml} has no diagram interchange shape; it was lined up.`, id: xml });
    fallback += 1;
    return { x: fallback * 160, y: -200, ...size };
  };
  const poolFor = new Map<string, { id: string; lanes: Map<string, string> }>();
  let pools = 0;
  const collaboration = child(root, 'collaboration');
  const processes = all(root, 'process');
  for (const participant of collaboration ? all(collaboration, 'participant') : []) {
    const ref = participant.attributes['processRef'];
    const process = processes.find((candidate) => candidate.attributes['id'] === ref);
    const xml = participant.attributes['id'] ?? `participant-${pools}`;
    const id = idOf(xml);
    const box = place(xml, { width: 600, height: 200 });
    const laneElements = process ? all(child(process, 'laneSet') ?? { ns: '', name: '', attributes: {}, children: [], text: '' }, 'lane') : [];
    const lanes = (laneElements.length > 0 ? laneElements : [{ ns: DIAGRAM_BPMN_NS, name: 'lane', attributes: { id: `${xml}_lane`, name: '' }, children: [], text: '' }]).map((lane) => {
      const laneXml = lane.attributes['id'] ?? `${xml}_lane`;
      const shape = shapes.get(laneXml);
      return { xml: laneXml, id: idOf(laneXml), name: lane.attributes['name'] ?? '', size: Math.max(32, shape?.bounds.height ?? box.height / Math.max(1, laneElements.length)), refs: all(lane, 'flowNodeRef').map((ref) => ref.text) };
    });
    const total = lanes.reduce((sum, lane) => sum + lane.size, 0);
    const pool = { orientation: 'horizontal' as const, length: Math.max(40, box.width - 32 - 80), lanes: lanes.map((lane) => ({ id: lane.id, name: lane.name, size: lane.size })) };
    nodes.push({ id, type: 'pool', bounds: { x: box.x, y: box.y, width: box.width, height: total }, container: { sizing: 'fixed' }, labels: participant.attributes['name'] ? [{ id: `${id}.label`, text: participant.attributes['name'], position: { x: 0, y: 0 } }] : [], pool });
    const layout = layoutDiagramPool(pool);
    const laneMap = new Map<string, string>();
    layout.lanes.forEach((laneBox, index) => {
      const lane = lanes[index];
      nodes.push({ id: lane.id, type: 'lane', parentId: id, laneOf: id, bounds: laneBox.bounds, container: { sizing: 'fixed', clip: true } });
      absolute.set(lane.id, { x: box.x + laneBox.bounds.x, y: box.y + laneBox.bounds.y, width: laneBox.bounds.width, height: laneBox.bounds.height });
      lane.refs.forEach((ref) => laneMap.set(ref, lane.id));
    });
    if (ref) {
      poolFor.set(ref, { id, lanes: laneMap });
    }
    pools += 1;
  }
  let elementCount = 0;
  let flowCount = 0;
  const deferredBoundaries: { xml: DiagramXmlElement; data: DiagramBpmnElement }[] = [];
  const dataAssociations: { id: string; source: string; target: string }[] = [];
  const readContainer = (container: DiagramXmlElement, parent: { id: string; laneOf?: Map<string, string>; defaultParent?: string }) => {
    for (const entry of container.children) {
      if (entry.ns !== DIAGRAM_BPMN_NS) {
        continue;
      }
      const xml = entry.attributes['id'];
      const name = entry.attributes['name'] ?? '';
      const loopElement = child(entry, 'standardLoopCharacteristics') ? 'standard' : child(entry, 'multiInstanceLoopCharacteristics') ? (child(entry, 'multiInstanceLoopCharacteristics')?.attributes['isSequential'] === 'true' ? 'sequential' : 'parallel') : undefined;
      const loop = loopElement ? { loop: loopElement as 'standard' | 'parallel' | 'sequential' } : {};
      const compensation = entry.attributes['isForCompensation'] === 'true' ? { compensation: true } : {};
      let data: DiagramBpmnElement | null = null;
      if (entry.name in TAG_TASK) {
        data = { kind: 'task', task: TAG_TASK[entry.name], name, ...loop, ...compensation };
      } else if (entry.name === 'subProcess' || entry.name === 'transaction' || entry.name === 'adHocSubProcess') {
        data = { kind: 'subprocess', name, ...(shapes.get(xml ?? '')?.expanded ? { expanded: true } : {}), ...(entry.attributes['triggeredByEvent'] === 'true' ? { event: true } : {}), ...(entry.name === 'transaction' ? { transaction: true } : {}), ...loop, ...compensation };
      } else if (entry.name === 'callActivity') {
        data = { kind: 'call', name, ...(entry.attributes['calledElement'] ? { calledElement: entry.attributes['calledElement'] } : {}), ...loop };
      } else if (/Event$/.test(entry.name)) {
        const definitions = entry.children.filter((item) => item.name in TAG_DEFINITION).map((item) => TAG_DEFINITION[item.name]);
        const definition: DiagramBpmnEventDefinition = definitions.length > 1 ? 'multiple' : (definitions[0] ?? 'none');
        const position = entry.name === 'startEvent' ? 'start' : entry.name === 'endEvent' ? 'end' : entry.name === 'boundaryEvent' ? 'boundary' : 'intermediate';
        data = { kind: 'event', name, position, definition, ...(entry.name === 'intermediateThrowEvent' ? { throwing: true } : {}), ...(entry.attributes['cancelActivity'] === 'false' || entry.attributes['isInterrupting'] === 'false' ? { interrupting: false } : {}) };
        if (position === 'boundary') {
          deferredBoundaries.push({ xml: entry, data });
          elementCount += 1;
          continue;
        }
      } else if (entry.name in TAG_GATEWAY) {
        data = { kind: 'gateway', gateway: TAG_GATEWAY[entry.name], name };
      } else if (entry.name === 'dataObjectReference') {
        const object = all(container, 'dataObject').find((candidate) => candidate.attributes['id'] === entry.attributes['dataObjectRef']);
        data = { kind: 'data-object', name, ...(object?.attributes['isCollection'] === 'true' ? { collection: true } : {}) };
      } else if (entry.name === 'dataStoreReference') {
        data = { kind: 'data-store', name };
      } else if (entry.name === 'textAnnotation') {
        data = { kind: 'annotation', text: child(entry, 'text')?.text ?? '' };
      } else if (entry.name === 'group') {
        data = { kind: 'group', name: groupNames.get(entry.attributes['categoryValueRef'] ?? '') ?? '' };
      } else if (!['sequenceFlow', 'association', 'laneSet', 'dataObject', 'documentation', 'extensionElements', 'ioSpecification', 'property'].includes(entry.name)) {
        diagnostics.push({ severity: 'warning', code: 'unsupported', message: `${entry.name} is not supported and was left out.`, ...(xml ? { id: xml } : {}) });
        continue;
      } else {
        continue;
      }
      if (!xml) {
        diagnostics.push({ severity: 'warning', code: 'unsupported', message: `A ${entry.name} without an id was left out.` });
        continue;
      }
      const id = idOf(xml);
      const sizes = createDiagramBpmnElement({ id: 'probe', pageId: 'p', layerId: 'l', x: 0, y: 0, data }).bounds;
      const box = place(xml, sizes);
      const owner = data.kind === 'group' ? undefined : (parent.laneOf?.get(xml) ?? parent.defaultParent ?? (parent.id || undefined));
      const origin = owner ? absolute.get(owner) : undefined;
      absolute.set(id, box);
      kinds.set(id, data.kind);
      const record = createDiagramBpmnElement({ id, pageId: 'page', layerId: 'layer', x: box.x - (origin?.x ?? 0), y: box.y - (origin?.y ?? 0), width: box.width, height: box.height, data, ...(owner ? { parentId: owner } : {}) });
      nodes.push(record as DiagramNodeInput);
      elementCount += 1;
      for (const association of [...all(entry, 'dataInputAssociation'), ...all(entry, 'dataOutputAssociation')]) {
        const input = association.name === 'dataInputAssociation';
        const ref = (input ? child(association, 'sourceRef') : child(association, 'targetRef'))?.text;
        if (ref) {
          dataAssociations.push({ id: association.attributes['id'] ?? `${xml}_data`, source: input ? ref : xml, target: input ? xml : ref });
        }
      }
      if (data.kind === 'subprocess' && data.expanded) {
        readContainer(entry, { id });
      } else if (data.kind === 'subprocess' && entry.children.some((item) => /Task$|Event$|Gateway$|^task$|subProcess|callActivity/.test(item.name))) {
        diagnostics.push({ severity: 'warning', code: 'collapsed-content', message: `The content of the collapsed subprocess ${xml} was left out.`, id: xml });
      }
    }
  };
  for (const process of processes) {
    const pool = poolFor.get(process.attributes['id'] ?? '');
    const firstLane = pool ? nodes.find((node) => node.laneOf === pool.id)?.id : undefined;
    readContainer(process, pool ? { id: '', laneOf: pool.lanes, ...(firstLane ? { defaultParent: firstLane } : {}) } : { id: '' });
  }
  for (const { xml, data } of deferredBoundaries) {
    const ref = xml.attributes['attachedToRef'] ?? '';
    const host = ids.get(ref);
    const hostBox = host ? absolute.get(host) : undefined;
    if (!host || !hostBox) {
      diagnostics.push({ severity: 'warning', code: 'missing-reference', message: `The boundary event ${xml.attributes['id']} is attached to ${ref}, which was not read.`, id: xml.attributes['id'] });
      continue;
    }
    const id = idOf(xml.attributes['id'] ?? 'boundary');
    const box = place(xml.attributes['id'] ?? '', { width: 36, height: 36 });
    const center = { x: box.x + box.width / 2 - hostBox.x, y: box.y + box.height / 2 - hostBox.y };
    const distances = { top: Math.abs(center.y), bottom: Math.abs(center.y - hostBox.height), left: Math.abs(center.x), right: Math.abs(center.x - hostBox.width) };
    const side = (Object.keys(distances) as (keyof typeof distances)[]).sort((left, right) => distances[left] - distances[right])[0];
    const offset = Math.min(1, Math.max(0, side === 'top' || side === 'bottom' ? center.x / hostBox.width : center.y / hostBox.height));
    nodes.push(createDiagramBpmnElement({ id, pageId: 'page', layerId: 'layer', x: center.x - 18, y: center.y - 18, data, parentId: host, attachment: { nodeId: host, side, offset } }) as DiagramNodeInput);
    kinds.set(id, 'event');
  }
  const flow = (xmlIdValue: string, source: string, target: string, data: DiagramBpmnFlow) => {
    const from = ids.get(source);
    const to = ids.get(target);
    if (!from || !to) {
      diagnostics.push({ severity: 'warning', code: 'missing-reference', message: `The flow ${xmlIdValue} joins elements that were not read.`, id: xmlIdValue });
      return;
    }
    const id = idOf(xmlIdValue);
    const record = createDiagramBpmnFlow({ id, pageId: 'page', layerId: 'layer', sourceId: from, targetId: to, data, sourceKind: kinds.get(from) });
    const points = edges.get(xmlIdValue);
    connectors.push({ ...(record as DiagramConnectorInput), ...(points && points.length > 2 ? { type: 'polyline' as const, waypoints: points.slice(1, -1) } : {}) });
    flowCount += 1;
  };
  const defaults = new Set<string>();
  for (const entry of [...processes, ...processes.flatMap((process) => process.children)]) {
    if (entry.attributes['default']) {
      defaults.add(entry.attributes['default']);
    }
  }
  const visit = (container: DiagramXmlElement) => {
    for (const entry of container.children) {
      if (entry.name === 'sequenceFlow') {
        const condition = child(entry, 'conditionExpression')?.text;
        flow(entry.attributes['id'] ?? 'flow', entry.attributes['sourceRef'] ?? '', entry.attributes['targetRef'] ?? '', { kind: 'sequence', ...(entry.attributes['name'] ? { name: entry.attributes['name'] } : {}), ...(condition ? { condition } : {}), ...(defaults.has(entry.attributes['id'] ?? '') ? { default: true } : {}) });
      } else if (entry.name === 'association') {
        flow(entry.attributes['id'] ?? 'association', entry.attributes['sourceRef'] ?? '', entry.attributes['targetRef'] ?? '', { kind: 'association', ...(entry.attributes['associationDirection'] === 'One' ? { directed: true } : {}) });
      } else if (entry.name === 'subProcess' || entry.name === 'transaction' || entry.name === 'adHocSubProcess') {
        entry.children.filter((item) => item.attributes['default']).forEach((item) => defaults.add(item.attributes['default']));
        visit(entry);
      }
    }
  };
  processes.forEach(visit);
  for (const association of dataAssociations) {
    flow(association.id, association.source, association.target, { kind: 'data-association' });
  }
  for (const message of collaboration ? all(collaboration, 'messageFlow') : []) {
    flow(message.attributes['id'] ?? 'message', message.attributes['sourceRef'] ?? '', message.attributes['targetRef'] ?? '', { kind: 'message', ...(message.attributes['name'] ? { name: message.attributes['name'] } : {}) });
  }
  const model: DiagramModelInput = { pages: [{ id: 'page', name: root.attributes['name'] ?? 'Process' }], layers: [{ id: 'layer', pageId: 'page', name: 'Layer 1' }], nodes, connectors };
  return { ok: true, value: { model, identities, counts: { pools, elements: elementCount, flows: flowCount } }, diagnostics };
}
