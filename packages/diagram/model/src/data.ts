import type { DiagramCommand } from './commands';
import { type DiagramDiagnostic, diagnostic } from './diagnostics';
import { deepEqual, isPlainObject } from './json';
import type { DiagramBounds, DiagramConnector, DiagramJsonObject, DiagramJsonValue, DiagramNode } from './model.types';
import type { DiagramStore } from './store';

/** Limits of one data snapshot. */
export const DIAGRAM_DATA_LIMITS = {
  /** Most rows of nodes. */
  nodes: 1000,
  /** Most rows of edges. */
  edges: 4000,
  /** Deepest hierarchy. */
  depth: 32,
  /** Mutation keys kept for idempotency. */
  mutationKeys: 1000,
} as const;

/** An id of the application data: a non-empty string or a safe integer (1 and '1' differ). */
export type DiagramBusinessId = string | number;

/** Node fields a data binding owns: replaced from the template on every refresh. */
export type DiagramDataNodeField = 'type' | 'bounds' | 'rotation' | 'ports' | 'labels' | 'container';

/** Connector fields a data binding owns. */
export type DiagramDataEdgeField = 'type' | 'waypoints' | 'controls' | 'labels' | 'sourceDecorator' | 'targetDecorator';

/** What a node template returns: a node without its id, page, layer and parent. */
export type DiagramDataNodeTemplate = Partial<Omit<DiagramNode, 'id' | 'pageId' | 'layerId' | 'parentId' | 'extensions'>> & { readonly type: string };

/** What a connector template returns: a connector without its id, page, layer and ends. */
export type DiagramDataEdgeTemplate = Partial<Omit<DiagramConnector, 'id' | 'pageId' | 'layerId' | 'source' | 'target' | 'extensions' | 'parentId'>>;

/** How rows of the application become nodes and connectors. Callbacks must be pure and return plain JSON. */
export interface DiagramDataMapping<Row, Edge = Row> {
  /** Namespace of the binding: `[A-Za-z][A-Za-z0-9_-]{0,39}`; one binding per namespace and store. */
  readonly namespace: string;
  /** Page the records go to. */
  readonly pageId: string;
  /** Layer the records go to. */
  readonly layerId: string;
  /** Business id of a row. */
  id(row: Row): DiagramBusinessId;
  /** Node of a row. */
  node(row: Row, context: { readonly id: string; readonly businessId: DiagramBusinessId; readonly depth: number }): DiagramDataNodeTemplate;
  /** Parent of a row, by business id, or `null` for a root. */
  parentId?(row: Row): DiagramBusinessId | null | undefined;
  /** How parents show: as containers (`containment`, parent-local bounds) or as connectors from parent to child (`connectors`). */
  readonly hierarchy?: 'containment' | 'connectors';
  /** Connectors between rows. */
  readonly edges?: {
    /** Business id of an edge. */
    id(edge: Edge): DiagramBusinessId;
    /** Business id of the source row. */
    source(edge: Edge): DiagramBusinessId;
    /** Business id of the target row. */
    target(edge: Edge): DiagramBusinessId;
    /** Connector of an edge. */
    connector?(edge: Edge, context: { readonly id: string }): DiagramDataEdgeTemplate;
  };
  /** Template of hierarchy connectors (`hierarchy: 'connectors'`). */
  hierarchyConnector?(context: { readonly id: string }): DiagramDataEdgeTemplate;
  /** Node fields replaced on every refresh; others are set on creation and then keep local edits. */
  readonly nodeFields?: readonly DiagramDataNodeField[];
  /** Connector fields replaced on every refresh. */
  readonly edgeFields?: readonly DiagramDataEdgeField[];
}

/** A complete snapshot of the rows of a namespace. */
export interface DiagramDataSnapshot<Row, Edge = Row> {
  /** Every row that should show. */
  readonly nodes: readonly Row[];
  /** Every edge that should show. */
  readonly edges?: readonly Edge[];
}

/** Stage of a data controller. */
export type DiagramDataStatus = 'idle' | 'loading' | 'mutating' | 'committed' | 'noop' | 'pending' | 'error' | 'cancelled' | 'stale' | 'disposed';

/** State of a data controller. */
export interface DiagramDataState {
  /** Current stage. */
  readonly status: DiagramDataStatus;
  /** Id of the request the stage belongs to. */
  readonly requestId: number;
  /** Why it failed, or a short note. */
  readonly message: string | null;
  /** Problems of the last refresh. */
  readonly diagnostics: readonly DiagramDiagnostic[];
  /** Whether the last mutation was acknowledged by the writer. */
  readonly remoteAcknowledged: boolean;
}

/** What a loader or a writer gets. */
export interface DiagramDataRequest {
  /** Id of the request; a newer request supersedes it. */
  readonly requestId: number;
  /** Store revision when it started. */
  readonly revision: number;
  /** Tells the provider the request was cancelled. */
  readonly signal: { readonly aborted: boolean };
}

/** A change sent to the application service. */
export interface DiagramDataMutation {
  /** Idempotency key: the same key and payload return the first answer, a different payload fails. */
  readonly id: string;
  /** What to do. */
  readonly kind: 'create' | 'update' | 'remove';
  /** Plain JSON data. */
  readonly payload: DiagramJsonValue;
}

/** The binding identity saved on bound records in `extensions.txData`. */
export interface DiagramDataIdentity {
  /** Namespace of the binding. */
  readonly namespace: string;
  /** `node`, `edge` or `hierarchy`. */
  readonly kind: 'node' | 'edge' | 'hierarchy';
  /** Business id. */
  readonly id: DiagramBusinessId;
}

const NAMESPACE = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;

function validBusinessId(value: unknown): value is DiagramBusinessId {
  return (typeof value === 'string' && value.length > 0 && value.length <= 1024) || (typeof value === 'number' && Number.isSafeInteger(value));
}

function fnv(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** The binding identity of a record, or `null`. */
export function diagramDataIdentity(record: Pick<DiagramNode, 'extensions'> | Pick<DiagramConnector, 'extensions'>): DiagramDataIdentity | null {
  const value = record.extensions?.['txData'];
  if (!isPlainObject(value) || typeof value['namespace'] !== 'string' || !validBusinessId(value['id']) || !['node', 'edge', 'hierarchy'].includes(value['kind'] as string)) {
    return null;
  }
  return { namespace: value['namespace'], kind: value['kind'] as DiagramDataIdentity['kind'], id: value['id'] };
}

function plain(value: unknown): DiagramJsonValue {
  return JSON.parse(JSON.stringify(value ?? null)) as DiagramJsonValue;
}

/**
 * Binds application rows to a diagram: every refresh is the complete snapshot of a namespace and runs as one undoable
 * transaction (or none when nothing changed). Owned fields follow the rows, the rest keeps local edits. A loader runs
 * latest-wins, a writer sends changes with idempotency keys and never edits the canvas itself.
 */
export class DiagramDataController<Row, Edge = Row> {
  private current: DiagramDataState = { status: 'idle', requestId: 0, message: null, diagnostics: [], remoteAcknowledged: false };
  private readonly listeners = new Set<(state: DiagramDataState) => void>();
  private request = 0;
  private active: { requestId: number; aborted: boolean } | null = null;
  private lastLoader: ((request: DiagramDataRequest) => Promise<DiagramDataSnapshot<Row, Edge>>) | null = null;
  private readonly mutations = new Map<string, { payload: string; promise: Promise<DiagramDataState> }>();
  private disposed = false;
  private counter = 0;

  constructor(
    private readonly store: DiagramStore,
    private readonly mapping: DiagramDataMapping<Row, Edge>,
  ) {
    if (!NAMESPACE.test(mapping.namespace)) {
      throw new Error('A data namespace matches [A-Za-z][A-Za-z0-9_-]{0,39}.');
    }
  }

  /** The current state. */
  get state(): DiagramDataState {
    return this.current;
  }

  /** Called on every state change; returns the unsubscribe function. */
  subscribe(listener: (state: DiagramDataState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** The record id of a business id. */
  recordId(businessId: DiagramBusinessId, kind: 'node' | 'edge' | 'hierarchy' = 'node'): string {
    const prefix = `${this.mapping.namespace}.${kind === 'node' ? 'n' : kind === 'edge' ? 'e' : 'h'}.${typeof businessId === 'number' ? 'i' : 's'}`;
    const text = String(businessId);
    const safe = text.replace(/[^A-Za-z0-9._-]/g, (char) => `:${char.charCodeAt(0).toString(16)}`);
    const id = `${prefix}${safe}`;
    return id.length <= 128 ? id : `${prefix}${safe.slice(0, 100)}:${fnv(text)}`;
  }

  /** Applies a complete snapshot of the namespace. */
  refresh(snapshot: DiagramDataSnapshot<Row, Edge>): DiagramDataState {
    if (this.disposed) {
      return this.set({ status: 'disposed', message: 'The controller is disposed.' });
    }
    if (this.store.pendingProposal) {
      return this.set({ status: 'error', message: 'A proposal is waiting for the host.' });
    }
    const plan = this.plan(snapshot);
    if ('diagnostics' in plan) {
      return this.set({ status: 'error', message: plan.diagnostics[0]?.message ?? null, diagnostics: plan.diagnostics });
    }
    if (plan.commands.length === 0) {
      return this.set({ status: 'noop', message: null, diagnostics: [] });
    }
    this.counter += 1;
    const result = this.store.transact({ id: `tx-diagram-data-${this.mapping.namespace}-${this.counter}-${Date.now().toString(36)}`, origin: { kind: 'import' }, commands: plan.commands });
    if (result.status === 'committed' || result.status === 'pending') {
      return this.set({ status: result.status, message: null, diagnostics: [] });
    }
    return this.set({ status: 'error', message: result.diagnostics[0]?.message ?? result.status, diagnostics: result.diagnostics });
  }

  /** Loads a snapshot through the loader; a newer load or a change of the model makes an older answer stale. */
  load(loader: (request: DiagramDataRequest) => Promise<DiagramDataSnapshot<Row, Edge>>): Promise<DiagramDataState> {
    this.lastLoader = loader;
    if (this.active) {
      this.active.aborted = true;
    }
    this.request += 1;
    const token = { requestId: this.request, aborted: false };
    this.active = token;
    const revision = this.store.revision;
    this.set({ status: 'loading', message: null, requestId: token.requestId });
    return loader({ requestId: token.requestId, revision, signal: token }).then(
      (snapshot) => {
        if (token.aborted || this.active !== token) {
          return this.current;
        }
        this.active = null;
        if (this.store.revision !== revision) {
          return this.set({ status: 'stale', message: 'The diagram changed while loading.', requestId: token.requestId });
        }
        return this.refresh(snapshot);
      },
      (error: unknown) => {
        if (token.aborted || this.active !== token) {
          return this.current;
        }
        this.active = null;
        return this.set({ status: 'error', message: error instanceof Error ? error.message : String(error), requestId: token.requestId });
      },
    );
  }

  /** Runs the last loader again. */
  retryLoad(): Promise<DiagramDataState> {
    return this.lastLoader ? this.load(this.lastLoader) : Promise.resolve(this.set({ status: 'error', message: 'Nothing to retry.' }));
  }

  /** Sends a change through the writer; the same key with the same payload returns the first answer. */
  mutate(mutation: DiagramDataMutation, writer: (mutation: DiagramDataMutation, request: DiagramDataRequest) => Promise<unknown>): Promise<DiagramDataState> {
    const payload = JSON.stringify(mutation.payload);
    const known = this.mutations.get(mutation.id);
    if (known) {
      return known.payload === payload ? known.promise : Promise.resolve(this.set({ status: 'error', message: 'The key was used with another payload.', remoteAcknowledged: false }));
    }
    this.request += 1;
    const token = { requestId: this.request, aborted: false };
    this.set({ status: 'mutating', message: null, requestId: token.requestId, remoteAcknowledged: false });
    const promise = writer({ ...mutation, payload: plain(mutation.payload) }, { requestId: token.requestId, revision: this.store.revision, signal: token }).then(
      () => this.set({ status: 'idle', message: null, requestId: token.requestId, remoteAcknowledged: true }),
      (error: unknown) => this.set({ status: 'error', message: error instanceof Error ? error.message : String(error), requestId: token.requestId, remoteAcknowledged: false }),
    );
    this.mutations.set(mutation.id, { payload, promise });
    if (this.mutations.size > DIAGRAM_DATA_LIMITS.mutationKeys) {
      this.mutations.delete(this.mutations.keys().next().value as string);
    }
    return promise;
  }

  /** Stops waiting for the loader; its answer is ignored. */
  cancel(): void {
    if (this.active) {
      this.active.aborted = true;
      this.active = null;
      this.set({ status: 'cancelled', message: null });
    }
  }

  /** Stops the controller. */
  dispose(): void {
    this.cancel();
    this.disposed = true;
    this.set({ status: 'disposed', message: null });
    this.listeners.clear();
  }

  private set(changes: Partial<DiagramDataState>): DiagramDataState {
    this.current = { ...this.current, ...changes };
    for (const listener of [...this.listeners]) {
      listener(this.current);
    }
    return this.current;
  }

  private plan(snapshot: DiagramDataSnapshot<Row, Edge>): { commands: DiagramCommand[] } | { diagnostics: DiagramDiagnostic[] } {
    const mapping = this.mapping;
    const fail = (message: string, path = ''): { diagnostics: DiagramDiagnostic[] } => ({ diagnostics: [diagnostic('invalid-reference', path, message)] });
    const rows = snapshot.nodes;
    const edges = snapshot.edges ?? [];
    if (rows.length > DIAGRAM_DATA_LIMITS.nodes || edges.length > DIAGRAM_DATA_LIMITS.edges) {
      return { diagnostics: [diagnostic('resource-limit', '', 'The snapshot has too many rows.')] };
    }
    const model = this.store.getSnapshot();
    if (!model.layers.some((layer) => layer.id === mapping.layerId && layer.pageId === mapping.pageId)) {
      return fail('The page or layer of the binding does not exist.');
    }
    const byBusiness = new Map<string, { row: Row; businessId: DiagramBusinessId; id: string }>();
    const keyOf = (value: DiagramBusinessId) => `${typeof value}:${value}`;
    for (const [index, row] of rows.entries()) {
      const businessId = mapping.id(row);
      if (!validBusinessId(businessId)) {
        return fail('A row has no valid id.', `/nodes/${index}`);
      }
      if (byBusiness.has(keyOf(businessId))) {
        return { diagnostics: [diagnostic('duplicate-id', `/nodes/${index}`, 'Two rows share an id.')] };
      }
      byBusiness.set(keyOf(businessId), { row, businessId, id: this.recordId(businessId) });
    }
    const parentOf = new Map<string, string>();
    for (const [index, row] of rows.entries()) {
      const parent = mapping.parentId?.(row);
      if (parent === undefined || parent === null) {
        continue;
      }
      const entry = byBusiness.get(keyOf(parent));
      if (!entry) {
        return fail('A parent row is missing.', `/nodes/${index}`);
      }
      parentOf.set(this.recordId(mapping.id(row)), entry.id);
    }
    const depthOf = (id: string): number => {
      let depth = 0;
      let current = parentOf.get(id);
      const seen = new Set([id]);
      while (current) {
        if (seen.has(current)) {
          return Infinity;
        }
        seen.add(current);
        depth += 1;
        current = parentOf.get(current);
      }
      return depth;
    };
    const containment = (mapping.hierarchy ?? 'containment') === 'containment';
    const owned = new Map(model.nodes.filter((node) => diagramDataIdentity(node)?.namespace === mapping.namespace).map((node) => [node.id, node]));
    const ownedConnectors = new Map(model.connectors.filter((connector) => diagramDataIdentity(connector)?.namespace === mapping.namespace).map((connector) => [connector.id, connector]));
    const taken = new Set([...model.nodes.map((node) => node.id), ...model.connectors.map((connector) => connector.id)]);
    const commands: DiagramCommand[] = [];
    const ordered = [...byBusiness.values()].map((entry) => ({ ...entry, depth: depthOf(entry.id) }));
    if (ordered.some((entry) => entry.depth === Infinity)) {
      return fail('The hierarchy has a cycle.');
    }
    if (ordered.some((entry) => entry.depth > DIAGRAM_DATA_LIMITS.depth)) {
      return { diagnostics: [diagnostic('resource-limit', '', 'The hierarchy is too deep.')] };
    }
    ordered.sort((left, right) => left.depth - right.depth);
    const fields = new Set(mapping.nodeFields ?? []);
    let placed = 0;
    for (const entry of ordered) {
      const template = mapping.node(entry.row, { id: entry.id, businessId: entry.businessId, depth: entry.depth });
      const data: DiagramJsonObject = { ...((template.data as DiagramJsonObject | undefined) ?? {}), [mapping.namespace]: plain(entry.row) };
      const parentId = containment ? parentOf.get(entry.id) : undefined;
      const existing = owned.get(entry.id);
      if (!existing && taken.has(entry.id)) {
        return { diagnostics: [diagnostic('duplicate-id', '', 'A record outside the binding uses a bound id.')] };
      }
      if (!existing) {
        const bounds: DiagramBounds = template.bounds ?? { x: (placed % 6) * 200, y: Math.floor(placed / 6) * 120, width: 160, height: 72 };
        placed += 1;
        commands.push({
          kind: 'add',
          collection: 'nodes',
          record: {
            ports: [],
            labels: [],
            rotation: 0,
            ...plain(template) as object,
            id: entry.id,
            type: template.type,
            pageId: mapping.pageId,
            layerId: mapping.layerId,
            ...(parentId ? { parentId } : {}),
            bounds,
            data,
            extensions: { txData: { namespace: mapping.namespace, kind: 'node', id: entry.businessId } },
          } as DiagramNode,
        });
        continue;
      }
      if (existing.pageId !== mapping.pageId || existing.layerId !== mapping.layerId) {
        return fail('A bound record was moved out of its page or layer.');
      }
      const changes: Record<string, unknown> = {};
      if (!deepEqual(existing.data, data)) {
        changes['data'] = data;
      }
      if ((existing.parentId ?? undefined) !== parentId) {
        changes['parentId'] = parentId;
      }
      for (const field of fields) {
        const next = plain((template as Record<string, unknown>)[field] ?? null);
        const value = next === null ? undefined : next;
        if (value === undefined && field === 'bounds') {
          continue;
        }
        if (!deepEqual((existing as unknown as Record<string, unknown>)[field], value)) {
          changes[field] = value ?? (field === 'ports' || field === 'labels' ? [] : field === 'rotation' ? 0 : value);
        }
      }
      if (Object.keys(changes).length > 0) {
        commands.push({ kind: 'update', collection: 'nodes', id: entry.id, changes });
      }
    }
    const wanted = new Set(ordered.map((entry) => entry.id));
    const desiredConnectors = new Map<string, DiagramConnector>();
    const edgeFields = new Set(mapping.edgeFields ?? []);
    const connectorRecord = (id: string, kind: 'edge' | 'hierarchy', businessId: DiagramBusinessId, source: string, target: string, template: DiagramDataEdgeTemplate): DiagramConnector =>
      ({
        type: 'orthogonal',
        waypoints: [],
        labels: [],
        ...(plain(template) as object),
        id,
        pageId: mapping.pageId,
        layerId: mapping.layerId,
        source: { kind: 'node', nodeId: source },
        target: { kind: 'node', nodeId: target },
        extensions: { txData: { namespace: mapping.namespace, kind, id: businessId } },
      }) as DiagramConnector;
    if (!containment) {
      for (const [child, parent] of parentOf) {
        const businessId = ordered.find((entry) => entry.id === child)?.businessId as DiagramBusinessId;
        const id = this.recordId(businessId, 'hierarchy');
        desiredConnectors.set(id, connectorRecord(id, 'hierarchy', businessId, parent, child, mapping.hierarchyConnector?.({ id }) ?? {}));
      }
    }
    if (mapping.edges) {
      const edgeIds = new Set<string>();
      for (const [index, edge] of edges.entries()) {
        const businessId = mapping.edges.id(edge);
        const source = byBusiness.get(keyOf(mapping.edges.source(edge)));
        const target = byBusiness.get(keyOf(mapping.edges.target(edge)));
        if (!validBusinessId(businessId) || !source || !target) {
          return fail('An edge has no valid id or an end is missing.', `/edges/${index}`);
        }
        const id = this.recordId(businessId, 'edge');
        if (edgeIds.has(id)) {
          return { diagnostics: [diagnostic('duplicate-id', `/edges/${index}`, 'Two edges share an id.')] };
        }
        edgeIds.add(id);
        desiredConnectors.set(id, connectorRecord(id, 'edge', businessId, source.id, target.id, mapping.edges.connector?.(edge, { id }) ?? {}));
      }
    }
    for (const [id, connector] of desiredConnectors) {
      const existing = ownedConnectors.get(id);
      if (!existing) {
        if (taken.has(id)) {
          return { diagnostics: [diagnostic('duplicate-id', '', 'A record outside the binding uses a bound id.')] };
        }
        commands.push({ kind: 'add', collection: 'connectors', record: connector });
        continue;
      }
      const changes: Record<string, unknown> = {};
      if (!deepEqual(existing.source, connector.source)) {
        changes['source'] = connector.source;
      }
      if (!deepEqual(existing.target, connector.target)) {
        changes['target'] = connector.target;
      }
      for (const field of edgeFields) {
        const value = (connector as unknown as Record<string, unknown>)[field];
        if (!deepEqual((existing as unknown as Record<string, unknown>)[field], value)) {
          changes[field] = value;
        }
      }
      if (Object.keys(changes).length > 0) {
        commands.push({ kind: 'update', collection: 'connectors', id, changes });
      }
    }
    for (const id of ownedConnectors.keys()) {
      if (!desiredConnectors.has(id)) {
        commands.push({ kind: 'remove', collection: 'connectors', id });
      }
    }
    const removed = [...owned.keys()].filter((id) => !wanted.has(id));
    const removedSet = new Set(removed);
    const blocker = model.connectors.find(
      (connector) => !ownedConnectors.has(connector.id) && [connector.source, connector.target].some((end) => end.kind === 'node' && removedSet.has(end.nodeId)),
    );
    if (blocker || model.nodes.some((node) => !removedSet.has(node.id) && !owned.has(node.id) && node.parentId && removedSet.has(node.parentId))) {
      return fail('A removed row is still used by a record outside the binding.');
    }
    for (const id of removed.reverse()) {
      commands.push({ kind: 'remove', collection: 'nodes', id });
    }
    return { commands };
  }
}
