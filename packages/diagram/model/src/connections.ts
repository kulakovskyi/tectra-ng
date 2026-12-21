import type { DiagramCommand } from './commands';
import { type DiagramDiagnostic, diagnostic } from './diagnostics';
import type { DiagramAvailability, DiagramEditor } from './editor';
import { DIAGRAM_IDENTITY, type DiagramMatrix, diagramDistance, invertDiagramMatrix, transformDiagramPoint } from './geometry';
import type {
  DiagramBezierControls,
  DiagramConnector,
  DiagramConnectorType,
  DiagramDecorator,
  DiagramEndpoint,
  DiagramMidpointAdornment,
  DiagramNode,
  DiagramPoint,
  DiagramPort,
} from './model.types';
import { flattenDiagramPath } from './path';
import { type DiagramScene, type DiagramSceneConnector, routeDiagramConnector } from './scene';
import type { DiagramSceneCache } from './scene-cache';
import type { DiagramStore } from './store';

/** What happens to the connectors on a port that is full when a new end arrives. */
export type DiagramOccupiedPortPolicy = 'reject' | 'detach' | 'delete';

/** Request for the host to accept or refuse a connection edit. */
export interface DiagramConnectionRequest {
  /** Id to answer with `resolve`. */
  readonly id: string;
  /** Store revision the request was made at; any later commit makes it stale. */
  readonly revision: number;
  /** The edit waiting for an answer. */
  readonly command: DiagramConnectionCommand;
}

/** Runtime rules of connections; they are never saved. */
export interface DiagramConnectionOptions {
  /** Allows ends on a free point, off by default. */
  readonly allowDangling?: boolean;
  /** Allows a connector from a node to itself, on unless `false`. */
  readonly allowSelfLoops?: boolean;
  /** Allows directed cycles, on unless `false`. */
  readonly allowCycles?: boolean;
  /** Node types a source type may connect to; a missing type is free, an empty list allows no node target. */
  readonly nodeTypes?: ReadonlyMap<string, readonly string[]>;
  /** Most connector ends a node takes, through its body and its ports. */
  readonly nodeCapacities?: ReadonlyMap<string, number>;
  /** A full port rejects a new end (`reject`, default), frees its oldest end as a free point (`detach`) or deletes its oldest connector (`delete`). */
  readonly occupiedPort?: DiagramOccupiedPortPolicy;
  /** Holds every connection edit until the host answers with `resolve`. */
  readonly requireApproval?: boolean;
  /** Called with each request when `requireApproval` is on. */
  readonly onApprovalRequest?: (request: DiagramConnectionRequest) => void;
  /** Fields of new connectors, an arrow at the target by default. */
  readonly connectorDefaults?: Partial<Pick<DiagramConnector, 'sourceDecorator' | 'targetDecorator' | 'strokeDash' | 'lineCap' | 'data'>>;
}

/** A connection edit. Points of endpoints, waypoints and controls are local to the connector's parent (the page when it has none). */
export type DiagramConnectionCommand =
  | { readonly kind: 'create'; readonly connector: DiagramConnector }
  | { readonly kind: 'reconnect'; readonly id: string; readonly end: 'source' | 'target'; readonly endpoint: DiagramEndpoint }
  | { readonly kind: 'path'; readonly id: string; readonly type?: DiagramConnectorType; readonly waypoints?: readonly DiagramPoint[]; readonly controls?: DiagramBezierControls | null }
  | { readonly kind: 'decorate'; readonly id: string; readonly end: 'source' | 'target'; readonly decorator: DiagramDecorator | null }
  | { readonly kind: 'adorn'; readonly id: string; readonly adornment: DiagramMidpointAdornment | null }
  | { readonly kind: 'port'; readonly nodeId: string; readonly port: DiagramPort }
  | { readonly kind: 'port'; readonly nodeId: string; readonly portId: string; readonly port: null }
  | { readonly kind: 'composite'; readonly commands: readonly DiagramConnectionCommand[] };

/** Stage of the connection editor. */
export type DiagramConnectionStatus = 'idle' | 'preview' | 'pending-approval' | 'pending-store' | 'committed' | 'rejected' | 'cancelled' | 'stale';

/** A connection gesture in progress. */
export interface DiagramConnectionPreview {
  /** The edit the gesture would make now. */
  readonly command: DiagramConnectionCommand;
  /** The connector as it would be drawn. */
  readonly connector: DiagramSceneConnector;
  /** Whether finishing now would be accepted by the rules. */
  readonly valid: boolean;
  /** Why it would not. */
  readonly diagnostics: readonly DiagramDiagnostic[];
  /** Saved connector the preview stands in for, or `null` for a new one. */
  readonly replaces: string | null;
}

/** State of the connection editor. */
export interface DiagramConnectionSnapshot {
  /** Current stage. */
  readonly status: DiagramConnectionStatus;
  /** Why the last edit was refused. */
  readonly diagnostics: readonly DiagramDiagnostic[];
  /** Request waiting for the host, or `null`. */
  readonly request: DiagramConnectionRequest | null;
  /** Gesture in progress, or `null`. */
  readonly preview: DiagramConnectionPreview | null;
}

/** Outcome of a connection edit. */
export interface DiagramConnectionResult {
  /** `committed`, `pending-store` (a controlled store holds it), `pending-approval`, `rejected`, `cancelled`, `stale` or `noop`. */
  readonly status: 'committed' | 'pending-store' | 'pending-approval' | 'rejected' | 'cancelled' | 'stale' | 'noop';
  /** Why it was refused. */
  readonly diagnostics: readonly DiagramDiagnostic[];
  /** Request when approval is required. */
  readonly request: DiagramConnectionRequest | null;
  /** Ids of new connectors. */
  readonly createdIds: readonly string[];
}

/** Kind of a connector handle. */
export type DiagramConnectionHandleKind = 'source' | 'target' | 'waypoint' | 'insert' | 'segment' | 'control1' | 'control2';

/** A handle of a selected connector. */
export interface DiagramConnectionHandle {
  /** Logical id, stable while the path keeps its shape (`waypoint:1`). */
  readonly id: string;
  /** What it edits. */
  readonly kind: DiagramConnectionHandleKind;
  /** Waypoint index, insertion index or segment index. */
  readonly index: number;
  /** World point. */
  readonly point: DiagramPoint;
  /** Axis a segment handle moves along. */
  readonly axis?: 'x' | 'y';
  /** Control handles: the path end the tangent guide starts from. */
  readonly anchor?: DiagramPoint;
}

/** Start of a connection gesture. */
export type DiagramConnectionStart =
  | { readonly kind: 'create'; readonly source: DiagramEndpoint; readonly type?: DiagramConnectorType }
  | { readonly kind: 'reconnect'; readonly id: string; readonly end: 'source' | 'target' }
  | { readonly kind: 'handle'; readonly id: string; readonly handleId: string };

interface Planned {
  readonly commands: DiagramCommand[];
  readonly createdIds: string[];
}

type Plan = Planned | { readonly diagnostics: readonly DiagramDiagnostic[] };

const DEFAULTS: DiagramConnectionOptions['connectorDefaults'] = { targetDecorator: { kind: 'arrow', size: 8 } };

let counter = 0;

function rule(message: string, path = ''): DiagramDiagnostic {
  return diagnostic('connection-rule', path, message);
}

function rejected(diagnostics: readonly DiagramDiagnostic[]): DiagramConnectionResult {
  return { status: 'rejected', diagnostics, request: null, createdIds: [] };
}

function nearly(left: number, right: number): boolean {
  return Math.abs(left - right) < 1e-6;
}

function collinear(a: DiagramPoint, b: DiagramPoint, c: DiagramPoint): boolean {
  return (nearly(a.x, b.x) && nearly(b.x, c.x)) || (nearly(a.y, b.y) && nearly(b.y, c.y)) || (nearly(a.x, b.x) && nearly(a.y, b.y)) || (nearly(b.x, c.x) && nearly(b.y, c.y));
}

/**
 * Connection editing of a page: creation with rules and port checks, reconnection, path, marker, adornment and port
 * edits, gestures with a live preview, connector handles, and an optional approval lane where the host accepts or
 * refuses each edit. Every accepted edit is one undoable transaction.
 */
export class DiagramConnections {
  private options: DiagramConnectionOptions = {};
  private current: DiagramConnectionSnapshot = { status: 'idle', diagnostics: [], request: null, preview: null };
  private gesture: DiagramConnectionStart | null = null;
  private readonly listeners = new Set<(snapshot: DiagramConnectionSnapshot) => void>();
  private readonly stop: () => void;

  constructor(
    private readonly cache: DiagramSceneCache,
    private readonly editor: DiagramEditor,
  ) {
    this.stop = this.store.subscribeCommits(() => {
      if (this.current.request) {
        this.set({ status: 'stale', diagnostics: [rule('The diagram changed before the request was answered.')], request: null, preview: this.current.preview });
      }
    });
  }

  private get store(): DiagramStore {
    return this.cache.store;
  }

  private get scene(): DiagramScene {
    return this.cache.scene;
  }

  /** Replaces the rules; a request waiting for the host becomes stale. */
  configure(options: DiagramConnectionOptions): void {
    this.options = options;
    if (this.current.request) {
      this.set({ status: 'stale', diagnostics: [rule('The connection rules changed before the request was answered.')], request: null, preview: null });
    }
  }

  /** The rules in use. */
  get rules(): DiagramConnectionOptions {
    return this.options;
  }

  /** The current state. */
  getSnapshot(): DiagramConnectionSnapshot {
    return this.current;
  }

  /** Calls the listener on every state change; returns the unsubscribe function. */
  subscribe(listener: (snapshot: DiagramConnectionSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Stops listening to the store. */
  dispose(): void {
    this.stop();
    this.listeners.clear();
  }

  /** Builds a new connector record between two ends (points in world units) with a generated id. */
  create(source: DiagramEndpoint, target: DiagramEndpoint, type: DiagramConnectorType = 'polyline', id?: string): DiagramConnector {
    const model = this.store.getSnapshot();
    const owner = this.ownerNode(source) ?? this.ownerNode(target);
    const parentId = this.commonParent(source, target);
    const frame = this.inverseFrame(parentId);
    const local = (endpoint: DiagramEndpoint): DiagramEndpoint => (endpoint.kind === 'point' ? { kind: 'point', point: transformDiagramPoint(frame, endpoint.point) } : endpoint);
    const taken = new Set(model.connectors.map((connector) => connector.id));
    let next = id;
    if (!next) {
      const base = source.kind === 'node' && target.kind === 'node' ? `${source.nodeId}-${target.nodeId}` : 'connector';
      next = base;
      for (let suffix = 2; taken.has(next); suffix += 1) {
        next = `${base}-${suffix}`;
      }
    }
    const page = model.pages.find((candidate) => candidate.id === this.scene.pageId);
    const layerId = owner?.layerId ?? this.scene.layerIds.find((layer) => !model.layers.find((candidate) => candidate.id === layer)?.locked) ?? this.scene.layerIds[0];
    return {
      id: next,
      type,
      pageId: page?.id ?? this.scene.pageId,
      layerId,
      ...(parentId ? { parentId } : {}),
      source: local(source),
      target: local(target),
      waypoints: [],
      labels: [],
      ...(this.options.connectorDefaults ?? DEFAULTS),
    };
  }

  /** Whether an edit would be accepted by the rules and permissions now. */
  availability(command: DiagramConnectionCommand): DiagramAvailability {
    const plan = this.plan(command);
    return 'diagnostics' in plan ? { available: false, diagnostics: plan.diagnostics } : { available: true, diagnostics: [] };
  }

  /** Runs an edit: commits it, or asks the host first when approval is required. */
  execute(command: DiagramConnectionCommand): DiagramConnectionResult {
    const plan = this.plan(command);
    if ('diagnostics' in plan) {
      this.set({ status: 'rejected', diagnostics: plan.diagnostics, request: null, preview: null });
      return rejected(plan.diagnostics);
    }
    if (plan.commands.length === 0) {
      this.set({ status: 'idle', diagnostics: [], request: null, preview: null });
      return { status: 'noop', diagnostics: [], request: null, createdIds: [] };
    }
    if (this.options.requireApproval) {
      counter += 1;
      const request: DiagramConnectionRequest = { id: `tx-diagram-connection-${counter}`, revision: this.store.revision, command };
      this.set({ status: 'pending-approval', diagnostics: [], request, preview: this.current.preview });
      this.options.onApprovalRequest?.(request);
      return { status: 'pending-approval', diagnostics: [], request, createdIds: [] };
    }
    return this.commit(plan);
  }

  /** Answers a request: an accepted edit is checked again and committed, an old or unknown id is stale. */
  resolve(requestId: string, accepted: boolean): DiagramConnectionResult {
    const request = this.current.request;
    if (!request || request.id !== requestId || request.revision !== this.store.revision) {
      return { status: 'stale', diagnostics: [rule('The request is no longer current.')], request: null, createdIds: [] };
    }
    if (!accepted) {
      this.set({ status: 'rejected', diagnostics: [diagnostic('proposal-rejected', '', 'The host refused the connection.')], request: null, preview: null });
      return rejected(this.current.diagnostics);
    }
    const plan = this.plan(request.command);
    if ('diagnostics' in plan) {
      this.set({ status: 'rejected', diagnostics: plan.diagnostics, request: null, preview: null });
      return rejected(plan.diagnostics);
    }
    return this.commit(plan);
  }

  /** Starts a gesture; nothing is saved until `finish`. */
  begin(start: DiagramConnectionStart): boolean {
    if (start.kind === 'create') {
      const blocked = this.endpointProblems(start.source, 'source');
      if (blocked.length > 0) {
        this.set({ status: 'rejected', diagnostics: blocked, request: null, preview: null });
        return false;
      }
    } else {
      const connector = this.store.getRecord('connectors', start.id);
      const problem = connector ? this.editor.blocked(start.id, start.kind === 'reconnect' ? 'connect' : 'move') : rule('The connector does not exist.');
      if (problem) {
        this.set({ status: 'rejected', diagnostics: [problem], request: null, preview: null });
        return false;
      }
      if (start.kind === 'handle' && !this.handles(start.id).some((handle) => handle.id === start.handleId)) {
        this.set({ status: 'rejected', diagnostics: [rule('The handle does not exist.')], request: null, preview: null });
        return false;
      }
    }
    this.gesture = start;
    this.set({ status: 'preview', diagnostics: [], request: this.current.request, preview: null });
    return true;
  }

  /** The gesture in progress, or `null`. */
  get active(): DiagramConnectionStart | null {
    return this.gesture;
  }

  /** Moves the free end of the gesture: a node, a port or a world point; handle gestures take a world point and an optional snap distance. */
  update(at: DiagramEndpoint, snap = 0): DiagramConnectionPreview | null {
    const gesture = this.gesture;
    if (!gesture) {
      return null;
    }
    const command = this.gestureCommand(gesture, at, snap);
    if (!command) {
      return this.current.preview;
    }
    const record = this.applied(command);
    const plan = this.plan(command);
    const preview: DiagramConnectionPreview = {
      command,
      connector: routeDiagramConnector(this.scene, record),
      valid: !('diagnostics' in plan),
      diagnostics: 'diagnostics' in plan ? plan.diagnostics : [],
      replaces: command.kind === 'create' ? null : record.id,
    };
    this.set({ status: 'preview', diagnostics: preview.diagnostics, request: this.current.request, preview });
    return preview;
  }

  /** Ends the gesture: a valid preview is executed, an invalid one is refused, none is cancelled. */
  finish(at?: DiagramEndpoint, snap = 0): DiagramConnectionResult {
    if (at) {
      this.update(at, snap);
    }
    const preview = this.current.preview;
    this.gesture = null;
    if (!preview) {
      this.set({ status: 'cancelled', diagnostics: [], request: this.current.request, preview: null });
      return { status: 'cancelled', diagnostics: [], request: null, createdIds: [] };
    }
    if (!preview.valid) {
      this.set({ status: 'rejected', diagnostics: preview.diagnostics, request: null, preview: null });
      return rejected(preview.diagnostics);
    }
    const result = this.execute(preview.command);
    if (result.status !== 'pending-approval') {
      this.set({ ...this.current, preview: null });
    }
    return result;
  }

  /** Drops the gesture and any request waiting for the host. */
  cancel(): void {
    const busy = this.gesture || this.current.preview || this.current.request;
    this.gesture = null;
    if (busy) {
      this.set({ status: 'cancelled', diagnostics: [], request: null, preview: null });
    }
  }

  /** The handles of a connector: its ends, bends, insertion points, orthogonal segments or Bézier controls. */
  handles(id: string): DiagramConnectionHandle[] {
    const entry = this.scene.connectors.get(id);
    if (!entry || entry.hidden) {
      return [];
    }
    const { connector } = entry;
    const handles: DiagramConnectionHandle[] = [
      { id: 'source', kind: 'source', index: 0, point: entry.source.point },
      { id: 'target', kind: 'target', index: 0, point: entry.target.point },
    ];
    if (entry.routing?.status === 'external') {
      return handles;
    }
    const frame = this.frame(connector.parentId);
    const bends = connector.waypoints.map((point) => transformDiagramPoint(frame, point));
    if (connector.type === 'polyline' || (connector.type === 'bezier' && bends.length > 0)) {
      bends.forEach((point, index) => handles.push({ id: `waypoint:${index}`, kind: 'waypoint', index, point }));
      const points = [entry.source.point, ...bends, entry.target.point];
      for (let index = 0; index < points.length - 1; index += 1) {
        const from = points[index];
        const to = points[index + 1];
        if (diagramDistance(from, to) >= 24) {
          handles.push({ id: `insert:${index}`, kind: 'insert', index, point: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 } });
        }
      }
    } else if (connector.type === 'orthogonal') {
      const points = entry.corners ?? flattenDiagramPath(entry.path);
      for (let index = 1; index < points.length - 2; index += 1) {
        const from = points[index];
        const to = points[index + 1];
        const horizontal = nearly(from.y, to.y);
        handles.push({ id: `segment:${index}`, kind: 'segment', index, axis: horizontal ? 'y' : 'x', point: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 } });
      }
    } else if (connector.type === 'bezier' && entry.path.segments.length === 1 && entry.path.segments[0].kind === 'cubic') {
      const segment = entry.path.segments[0];
      handles.push(
        { id: 'control1', kind: 'control1', index: 0, point: segment.control1, anchor: segment.from },
        { id: 'control2', kind: 'control2', index: 0, point: segment.control2, anchor: segment.to },
      );
    }
    return handles;
  }

  /** The edit that moves a handle to a world point; a snap distance aligns segments with nearby anchors. */
  handleCommand(id: string, handleId: string, point: DiagramPoint, snap = 0): DiagramConnectionCommand | null {
    const entry = this.scene.connectors.get(id);
    const handle = this.handles(id).find((candidate) => candidate.id === handleId);
    if (!entry || !handle) {
      return null;
    }
    const { connector } = entry;
    const inverse = this.inverseFrame(connector.parentId);
    const local = transformDiagramPoint(inverse, point);
    switch (handle.kind) {
      case 'source':
      case 'target':
        return { kind: 'reconnect', id, end: handle.kind, endpoint: { kind: 'point', point: local } };
      case 'waypoint':
        return { kind: 'path', id, waypoints: connector.waypoints.map((current, index) => (index === handle.index ? local : current)) };
      case 'insert':
        return { kind: 'path', id, waypoints: [...connector.waypoints.slice(0, handle.index), local, ...connector.waypoints.slice(handle.index)] };
      case 'segment':
        return this.segmentCommand(entry, handle, point, snap);
      default: {
        const segment = entry.path.segments[0] as Extract<DiagramSceneConnector['path']['segments'][number], { kind: 'cubic' }>;
        const control1 = handle.kind === 'control1' ? local : transformDiagramPoint(inverse, segment.control1);
        const control2 = handle.kind === 'control2' ? local : transformDiagramPoint(inverse, segment.control2);
        return { kind: 'path', id, type: 'bezier', waypoints: [], controls: { control1, control2 } };
      }
    }
  }

  /** The edit that removes a bend, or `null` for a handle that cannot be removed. */
  removeHandleCommand(id: string, handleId: string): DiagramConnectionCommand | null {
    const connector = this.store.getRecord('connectors', id);
    const handle = this.handles(id).find((candidate) => candidate.id === handleId);
    if (!connector || handle?.kind !== 'waypoint') {
      return null;
    }
    return { kind: 'path', id, waypoints: connector.waypoints.filter((_, index) => index !== handle.index) };
  }

  /** The edit that changes the path type: polyline and orthogonal keep their bends, straight and Bézier drop bends and controls. */
  convertCommand(id: string, type: DiagramConnectorType): DiagramConnectionCommand | null {
    const connector = this.store.getRecord('connectors', id);
    if (!connector || connector.type === type) {
      return null;
    }
    const keeps = (type === 'polyline' || type === 'orthogonal') && (connector.type === 'polyline' || connector.type === 'orthogonal');
    return { kind: 'path', id, type, waypoints: keeps ? connector.waypoints : [], controls: null };
  }

  /** The edit that clears bends and Bézier controls, keeping the ends and the type. */
  resetCommand(id: string): DiagramConnectionCommand | null {
    const connector = this.store.getRecord('connectors', id);
    if (!connector || (connector.waypoints.length === 0 && !connector.controls)) {
      return null;
    }
    return { kind: 'path', id, waypoints: [], controls: null };
  }

  /** The end under a world point: the nearest port within `radius`, else the topmost node body, else the free point. */
  endpointAt(point: DiagramPoint, radius: number, options: { readonly ports?: boolean } = {}): DiagramEndpoint {
    if (options.ports !== false && radius > 0) {
      let best: { nodeId: string; portId: string; distance: number } | null = null;
      for (const id of this.cache.query({ x: point.x - radius, y: point.y - radius, width: radius * 2, height: radius * 2 }).nodes) {
        const node = this.scene.nodes.get(id) as NonNullable<ReturnType<DiagramScene['nodes']['get']>>;
        for (const port of node.ports) {
          const distance = diagramDistance(port.world, point);
          if (distance <= radius && (!best || distance < best.distance)) {
            best = { nodeId: id, portId: port.id, distance };
          }
        }
      }
      if (best) {
        return { kind: 'node', nodeId: best.nodeId, portId: best.portId };
      }
    }
    const hit = this.cache.pick(point, 0);
    if (hit?.kind === 'node' && !this.scene.nodes.get(hit.id)?.node.frame) {
      return { kind: 'node', nodeId: hit.id };
    }
    return { kind: 'point', point };
  }

  private set(snapshot: DiagramConnectionSnapshot): void {
    this.current = snapshot;
    for (const listener of [...this.listeners]) {
      listener(snapshot);
    }
  }

  private commit(plan: Planned): DiagramConnectionResult {
    const result = this.editor.commit(plan);
    const status = result.status === 'committed' ? 'committed' : result.status === 'pending' ? 'pending-store' : result.status === 'noop' ? 'noop' : 'rejected';
    this.set({ status: status === 'noop' ? 'idle' : status, diagnostics: result.diagnostics, request: null, preview: null });
    return { status, diagnostics: result.diagnostics, request: null, createdIds: result.createdIds };
  }

  private frame(parentId: string | undefined): DiagramMatrix {
    return (parentId ? this.scene.nodes.get(parentId)?.transform : undefined) ?? DIAGRAM_IDENTITY;
  }

  private inverseFrame(parentId: string | undefined): DiagramMatrix {
    return invertDiagramMatrix(this.frame(parentId)) ?? DIAGRAM_IDENTITY;
  }

  private ownerNode(endpoint: DiagramEndpoint): DiagramNode | undefined {
    return endpoint.kind === 'node' ? this.store.getRecord('nodes', endpoint.nodeId) : undefined;
  }

  private ancestors(nodeId: string): string[] {
    const chain: string[] = [];
    let current = this.store.getRecord('nodes', nodeId)?.parentId;
    while (current) {
      chain.push(current);
      current = this.store.getRecord('nodes', current)?.parentId;
    }
    return chain;
  }

  private commonParent(source: DiagramEndpoint, target: DiagramEndpoint): string | undefined {
    if (source.kind !== 'node' || target.kind !== 'node') {
      return undefined;
    }
    const other = new Set(this.ancestors(target.nodeId));
    const layerId = this.store.getRecord('nodes', source.nodeId)?.layerId;
    return this.ancestors(source.nodeId).find((id) => other.has(id) && this.store.getRecord('nodes', id)?.layerId === layerId);
  }

  private gestureCommand(gesture: DiagramConnectionStart, at: DiagramEndpoint, snap: number): DiagramConnectionCommand | null {
    if (gesture.kind === 'create') {
      return { kind: 'create', connector: this.create(gesture.source, at, gesture.type) };
    }
    if (gesture.kind === 'reconnect') {
      const connector = this.store.getRecord('connectors', gesture.id) as DiagramConnector;
      const endpoint: DiagramEndpoint = at.kind === 'point' ? { kind: 'point', point: transformDiagramPoint(this.inverseFrame(connector.parentId), at.point) } : at;
      return { kind: 'reconnect', id: gesture.id, end: gesture.end, endpoint };
    }
    return at.kind === 'point' ? this.handleCommand(gesture.id, gesture.handleId, at.point, snap) : null;
  }

  private applied(command: DiagramConnectionCommand): DiagramConnector {
    if (command.kind === 'create') {
      return command.connector;
    }
    const connector = this.store.getRecord('connectors', (command as { id: string }).id) as DiagramConnector;
    if (command.kind === 'reconnect') {
      return { ...connector, [command.end]: command.endpoint };
    }
    const path = command as Extract<DiagramConnectionCommand, { kind: 'path' }>;
    const next: { -readonly [K in keyof DiagramConnector]?: DiagramConnector[K] } = { ...connector, type: path.type ?? connector.type, waypoints: path.waypoints ?? connector.waypoints };
    if (path.controls === null) {
      delete next.controls;
    } else if (path.controls) {
      next.controls = path.controls;
    }
    return next as DiagramConnector;
  }

  private segmentCommand(entry: DiagramSceneConnector, handle: DiagramConnectionHandle, point: DiagramPoint, snap: number): DiagramConnectionCommand {
    const points = (entry.corners ?? flattenDiagramPath(entry.path)).map((current) => ({ ...current }));
    const axis = handle.axis as 'x' | 'y';
    let value = point[axis];
    if (snap > 0) {
      let best = snap;
      points.forEach((candidate, index) => {
        if (index !== handle.index && index !== handle.index + 1 && Math.abs(candidate[axis] - value) <= best) {
          best = Math.abs(candidate[axis] - value);
          value = candidate[axis];
        }
      });
    }
    points[handle.index][axis] = value;
    points[handle.index + 1][axis] = value;
    const interior = points.slice(1, -1);
    const cleaned: DiagramPoint[] = [];
    interior.forEach((current, index) => {
      const before = cleaned[cleaned.length - 1] ?? points[0];
      const after = index === interior.length - 1 ? points[points.length - 1] : interior[index + 1];
      if (!collinear(before, current, after)) {
        cleaned.push(current);
      }
    });
    const inverse = this.inverseFrame(entry.connector.parentId);
    return { kind: 'path', id: entry.id, waypoints: cleaned.map((current) => transformDiagramPoint(inverse, current)) };
  }

  private endpointProblems(endpoint: DiagramEndpoint, end: 'source' | 'target'): DiagramDiagnostic[] {
    if (endpoint.kind === 'point') {
      return this.options.allowDangling ? [] : [rule('A connector end must attach to a node.', `/${end}`)];
    }
    const node = this.store.getRecord('nodes', endpoint.nodeId);
    if (!node || node.pageId !== this.scene.pageId) {
      return [rule('The node is not on this page.', `/${end}`)];
    }
    if (node.frame) {
      return [rule('Frames take no connections.', `/${end}`)];
    }
    const blocked = this.editor.blocked(node.id, 'connect');
    if (blocked) {
      return [blocked];
    }
    if (!endpoint.portId) {
      return [];
    }
    const port = node.ports.find((candidate) => candidate.id === endpoint.portId);
    if (!port) {
      return [rule('The port does not exist.', `/${end}`)];
    }
    if ((end === 'source' && port.direction === 'input') || (end === 'target' && port.direction === 'output')) {
      return [rule(end === 'source' ? 'An input port cannot start a connector.' : 'An output port cannot end a connector.', `/${end}`)];
    }
    return [];
  }

  private ends(nodeId: string, portId: string | undefined, skip: string | null): DiagramConnector[] {
    return this.store.getSnapshot().connectors.filter((connector) => {
      if (connector.id === skip) {
        return false;
      }
      return [connector.source, connector.target].some((end) => end.kind === 'node' && end.nodeId === nodeId && (portId === undefined || end.portId === portId));
    });
  }

  private countEnds(nodeId: string, portId: string | undefined, skip: string | null): number {
    return this.ends(nodeId, portId, skip).reduce(
      (sum, connector) => sum + [connector.source, connector.target].filter((end) => end.kind === 'node' && end.nodeId === nodeId && (portId === undefined || end.portId === portId)).length,
      0,
    );
  }

  private reaches(from: string, to: string, skip: string | null): boolean {
    const seen = new Set<string>([from]);
    const queue = [from];
    while (queue.length > 0) {
      const current = queue.shift() as string;
      if (current === to) {
        return true;
      }
      for (const connector of this.store.getOutgoing(current)) {
        if (connector.id !== skip && connector.target.kind === 'node' && !seen.has(connector.target.nodeId)) {
          seen.add(connector.target.nodeId);
          queue.push(connector.target.nodeId);
        }
      }
    }
    return false;
  }

  private checkConnector(connector: DiagramConnector, skip: string | null): Plan {
    const problems = [...this.endpointProblems(connector.source, 'source'), ...this.endpointProblems(connector.target, 'target')];
    if (problems.length > 0) {
      return { diagnostics: problems };
    }
    const { source, target } = connector;
    if (source.kind === 'node' && target.kind === 'node') {
      const from = this.store.getRecord('nodes', source.nodeId) as DiagramNode;
      const to = this.store.getRecord('nodes', target.nodeId) as DiagramNode;
      if (from.id === to.id && this.options.allowSelfLoops === false) {
        return { diagnostics: [rule('A node cannot connect to itself.')] };
      }
      const allowed = this.options.nodeTypes?.get(from.type);
      if (allowed && !allowed.includes(to.type)) {
        return { diagnostics: [rule(`A ${from.type} node cannot connect to a ${to.type} node.`)] };
      }
      if (from.id !== to.id && this.options.allowCycles === false && this.reaches(to.id, from.id, skip)) {
        return { diagnostics: [rule('The connection would close a cycle.')] };
      }
      const fromPort = source.portId ? from.ports.find((port) => port.id === source.portId) : undefined;
      const toPort = target.portId ? to.ports.find((port) => port.id === target.portId) : undefined;
      if (fromPort?.connectionType && toPort?.connectionType && fromPort.connectionType !== toPort.connectionType) {
        return { diagnostics: [rule('The ports carry different connection types.')] };
      }
    }
    const extra: DiagramCommand[] = [];
    const seen = new Set<string>();
    for (const end of [source, target]) {
      if (end.kind !== 'node' || seen.has(`${end.nodeId}/${end.portId ?? ''}`)) {
        continue;
      }
      seen.add(`${end.nodeId}/${end.portId ?? ''}`);
      const arriving = [source, target].filter((other) => other.kind === 'node' && other.nodeId === end.nodeId && other.portId === end.portId).length;
      const nodeArriving = [source, target].filter((other) => other.kind === 'node' && other.nodeId === end.nodeId).length;
      const node = this.store.getRecord('nodes', end.nodeId) as DiagramNode;
      const nodeCapacity = this.options.nodeCapacities?.get(node.id);
      if (nodeCapacity !== undefined && this.countEnds(node.id, undefined, skip) + nodeArriving > nodeCapacity) {
        return { diagnostics: [rule('The node takes no more connections.')] };
      }
      const port = end.portId ? node.ports.find((candidate) => candidate.id === end.portId) : undefined;
      if (port?.capacity === undefined) {
        continue;
      }
      let over = this.countEnds(node.id, port.id, skip) + arriving - port.capacity;
      if (over <= 0) {
        continue;
      }
      const policy = this.options.occupiedPort ?? 'reject';
      if (policy === 'reject' || arriving > port.capacity) {
        return { diagnostics: [rule('The port is full.')] };
      }
      for (const occupant of this.ends(node.id, port.id, skip)) {
        if (over <= 0) {
          break;
        }
        if (policy === 'delete') {
          extra.push({ kind: 'remove', collection: 'connectors', id: occupant.id });
          over -= [occupant.source, occupant.target].filter((other) => other.kind === 'node' && other.nodeId === node.id && other.portId === port.id).length;
          continue;
        }
        const changes: { source?: DiagramEndpoint; target?: DiagramEndpoint } = {};
        const placed = this.scene.connectors.get(occupant.id);
        const inverse = this.inverseFrame(occupant.parentId);
        for (const side of ['source', 'target'] as const) {
          const current = occupant[side];
          if (current.kind === 'node' && current.nodeId === node.id && current.portId === port.id) {
            const world = placed?.[side].point ?? { x: 0, y: 0 };
            changes[side] = { kind: 'point', point: transformDiagramPoint(inverse, world) };
            over -= 1;
          }
        }
        extra.push({ kind: 'update', collection: 'connectors', id: occupant.id, changes });
      }
    }
    return { commands: extra, createdIds: [] };
  }

  private plan(command: DiagramConnectionCommand): Plan {
    switch (command.kind) {
      case 'create': {
        if (this.store.getRecord('connectors', command.connector.id)) {
          return { diagnostics: [diagnostic('duplicate-id', '/connector/id', 'A connector with this id exists.')] };
        }
        const checked = this.checkConnector(command.connector, null);
        if ('diagnostics' in checked) {
          return checked;
        }
        return { commands: [...checked.commands, { kind: 'add', collection: 'connectors', record: command.connector }], createdIds: [command.connector.id] };
      }
      case 'reconnect': {
        const connector = this.store.getRecord('connectors', command.id);
        if (!connector) {
          return { diagnostics: [diagnostic('invalid-reference', '/id', 'The connector does not exist.')] };
        }
        const blocked = this.editor.blocked(command.id, 'connect');
        if (blocked) {
          return { diagnostics: [blocked] };
        }
        const next = { ...connector, [command.end]: command.endpoint };
        const checked = this.checkConnector(next, connector.id);
        if ('diagnostics' in checked) {
          return checked;
        }
        return { commands: [...checked.commands, { kind: 'update', collection: 'connectors', id: command.id, changes: { [command.end]: command.endpoint } }], createdIds: [] };
      }
      case 'path': {
        const connector = this.store.getRecord('connectors', command.id);
        if (!connector) {
          return { diagnostics: [diagnostic('invalid-reference', '/id', 'The connector does not exist.')] };
        }
        const blocked = this.editor.blocked(command.id, 'move');
        if (blocked) {
          return { diagnostics: [blocked] };
        }
        if (this.scene.connectors.get(command.id)?.routing?.status === 'external') {
          return { diagnostics: [rule('The application owns the route of this connector.')] };
        }
        const next = this.applied(command);
        if (next.controls && (next.type !== 'bezier' || next.waypoints.length > 0)) {
          return { diagnostics: [rule('Explicit controls need a Bézier connector without bends.')] };
        }
        const same = next.type === connector.type && JSON.stringify(next.waypoints) === JSON.stringify(connector.waypoints) && JSON.stringify(next.controls) === JSON.stringify(connector.controls);
        return {
          commands: same ? [] : [{ kind: 'update', collection: 'connectors', id: command.id, changes: { type: next.type, waypoints: next.waypoints, controls: next.controls } }],
          createdIds: [],
        };
      }
      case 'decorate':
      case 'adorn': {
        if (!this.store.getRecord('connectors', command.id)) {
          return { diagnostics: [diagnostic('invalid-reference', '/id', 'The connector does not exist.')] };
        }
        const blocked = this.editor.blocked(command.id, 'content');
        if (blocked) {
          return { diagnostics: [blocked] };
        }
        const changes =
          command.kind === 'adorn' ? { midpointAdornment: command.adornment ?? undefined } : { [command.end === 'source' ? 'sourceDecorator' : 'targetDecorator']: command.decorator ?? undefined };
        return { commands: [{ kind: 'update', collection: 'connectors', id: command.id, changes }], createdIds: [] };
      }
      case 'port':
        return this.planPort(command);
      default: {
        const commands: DiagramCommand[] = [];
        const createdIds: string[] = [];
        for (const part of command.commands) {
          const planned = this.plan(part);
          if ('diagnostics' in planned) {
            return planned;
          }
          commands.push(...planned.commands);
          createdIds.push(...planned.createdIds);
        }
        return { commands, createdIds };
      }
    }
  }

  private planPort(command: Extract<DiagramConnectionCommand, { kind: 'port' }>): Plan {
    const node = this.store.getRecord('nodes', command.nodeId);
    if (!node) {
      return { diagnostics: [diagnostic('invalid-reference', '/nodeId', 'The node does not exist.')] };
    }
    const blocked = this.editor.blocked(node.id, 'ports');
    if (blocked) {
      return { diagnostics: [blocked] };
    }
    if (command.port === null) {
      const { portId } = command;
      if (!node.ports.some((port) => port.id === portId)) {
        return { diagnostics: [diagnostic('invalid-reference', '/portId', 'The port does not exist.')] };
      }
      if (this.ends(node.id, portId, null).length > 0) {
        return { diagnostics: [rule('Connectors still use the port.')] };
      }
      return { commands: [{ kind: 'update', collection: 'nodes', id: node.id, changes: { ports: node.ports.filter((port) => port.id !== portId) } }], createdIds: [] };
    }
    const port = command.port;
    const exists = node.ports.some((candidate) => candidate.id === port.id);
    const ports = exists ? node.ports.map((candidate) => (candidate.id === port.id ? port : candidate)) : [...node.ports, port];
    return { commands: [{ kind: 'update', collection: 'nodes', id: node.id, changes: { ports } }], createdIds: [] };
  }
}
