import type { DiagramPatch } from './commands';
import { containsDiagramPoint, inflateDiagramBounds, invertDiagramMatrix, transformDiagramPoint } from './geometry';
import type { DiagramBounds, DiagramModel, DiagramPoint } from './model.types';
import { distanceToDiagramPath, flattenDiagramPath } from './path';
import { type DiagramScene, type DiagramSceneConnector, type DiagramSceneOptions, type DiagramSceneSettings, createDiagramScene, updateDiagramScene } from './scene';
import { containsDiagramShape } from './shapes';
import { DiagramSpatialIndex } from './spatial-index';
import type { DiagramStore } from './store';

/** What a point on the page hits. */
export interface DiagramHit {
  /** A node body or a connector. */
  readonly kind: 'node' | 'connector';
  /** Its id. */
  readonly id: string;
}

/** Ids of visible records found in an area. */
export interface DiagramQueryResult {
  /** Node ids in paint order. */
  readonly nodes: readonly string[];
  /** Connector ids in paint order. */
  readonly connectors: readonly string[];
}

function inPolygon(polygon: readonly DiagramPoint[], point: DiagramPoint): boolean {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
    const a = polygon[index];
    const b = polygon[previous];
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function edges(bounds: DiagramBounds): [DiagramPoint, DiagramPoint][] {
  const a = { x: bounds.x, y: bounds.y };
  const b = { x: bounds.x + bounds.width, y: bounds.y };
  const c = { x: bounds.x + bounds.width, y: bounds.y + bounds.height };
  const d = { x: bounds.x, y: bounds.y + bounds.height };
  return [[a, b], [b, c], [c, d], [d, a]];
}

function side(a: DiagramPoint, b: DiagramPoint, c: DiagramPoint): number {
  return Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
}

function segmentsCross(a: DiagramPoint, b: DiagramPoint, c: DiagramPoint, d: DiagramPoint): boolean {
  return side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0;
}

function structural(patches: readonly DiagramPatch[], model: DiagramModel, before: DiagramModel): boolean {
  for (const patch of patches) {
    if (patch.kind !== 'record') {
      return true;
    }
    if (patch.collection === 'pages' || patch.collection === 'layers' || patch.before === null || patch.after === null) {
      return true;
    }
    const was = patch.before as { parentId?: string; pageId?: string; layerId?: string };
    const now = patch.after as { parentId?: string; pageId?: string; layerId?: string };
    if (was.parentId !== now.parentId || was.pageId !== now.pageId || was.layerId !== now.layerId) {
      return true;
    }
  }
  return model.nodes.length !== before.nodes.length;
}

/**
 * A scene of one page kept up to date with a store: commits that only change existing records are applied
 * incrementally, a spatial index answers area queries and picking, and runtime measurements can be set.
 */
export class DiagramSceneCache {
  private current: DiagramScene;
  private model: DiagramModel;
  private readonly nodeIndex = new DiagramSpatialIndex();
  private readonly connectorIndex = new DiagramSpatialIndex();
  private readonly listeners = new Set<(scene: DiagramScene) => void>();
  private readonly measurements = new Map<string, { width: number; height: number }>();
  private readonly portMeasurements = new Map<string, DiagramPoint>();
  private readonly previews = new Map<string, { bounds: DiagramBounds; rotation: number }>();
  private readonly stop: () => void;
  private closed = false;
  private settings: DiagramSceneSettings = {};
  private settled = false;

  constructor(
    /** The store the scene follows. */
    readonly store: DiagramStore,
    /** Page the scene shows. */
    readonly pageId: string,
    settings: DiagramSceneSettings = {},
  ) {
    this.settings = settings;
    this.model = store.getSnapshot();
    this.current = createDiagramScene(this.model, pageId, this.options());
    this.reindex(null);
    this.stop = store.subscribeCommits((commit) => this.apply(commit.model, commit.patches));
  }

  /** The current scene. */
  get scene(): DiagramScene {
    return this.current;
  }

  /** Visible nodes and connectors whose boxes overlap the area, in paint order. */
  query(bounds: DiagramBounds): DiagramQueryResult {
    const nodes = this.nodeIndex
      .search(bounds)
      .map((id) => this.current.nodes.get(id))
      .filter((node) => node && node.hidden === null)
      .sort((left, right) => (left?.order ?? 0) - (right?.order ?? 0))
      .map((node) => node?.id as string);
    const connectors = this.connectorIndex
      .search(bounds)
      .map((id) => this.current.connectors.get(id))
      .filter((connector) => connector && connector.hidden === null)
      .sort((left, right) => (left?.order ?? 0) - (right?.order ?? 0))
      .map((connector) => connector?.id as string);
    return { nodes, connectors };
  }

  /**
   * Visible records a selection rectangle touches: nodes whose box overlaps it and connectors whose path crosses it,
   * in paint order.
   */
  area(bounds: DiagramBounds): DiagramQueryResult {
    const found = this.query(bounds);
    const inside = (point: DiagramPoint) => containsDiagramPoint(bounds, point);
    const crosses = (from: DiagramPoint, to: DiagramPoint) =>
      inside(from) ||
      inside(to) ||
      edges(bounds).some(([a, b]) => segmentsCross(from, to, a, b));
    const connectors = found.connectors.filter((id) => {
      const points = flattenDiagramPath((this.current.connectors.get(id) as DiagramSceneConnector).path);
      return points.some((point, index) => index > 0 && crosses(points[index - 1], point));
    });
    return { nodes: found.nodes, connectors };
  }

  /**
   * The topmost visible node body or connector at a world point. Connectors within `tolerance` world units win over
   * the bodies of containers; frames are picked only on their border.
   */
  pick(point: DiagramPoint, tolerance = 4): DiagramHit | null {
    const area = inflateDiagramBounds({ x: point.x, y: point.y, width: 0, height: 0 }, tolerance);
    const found = this.query(area);
    const bodies = found.nodes.filter((id) => this.hitsNode(id, point, tolerance));
    const ordinary = bodies.filter((id) => !this.current.nodes.get(id)?.node.container);
    if (ordinary.length > 0) {
      return { kind: 'node', id: ordinary[ordinary.length - 1] };
    }
    const lines = found.connectors.filter((id) => distanceToDiagramPath((this.current.connectors.get(id) as DiagramSceneConnector).path, point) <= tolerance);
    if (lines.length > 0) {
      return { kind: 'connector', id: lines[lines.length - 1] };
    }
    return bodies.length > 0 ? { kind: 'node', id: bodies[bodies.length - 1] } : null;
  }

  /** Overrides the body size of a node while drawing (`null` removes it); never saved. */
  setMeasurement(nodeId: string, size: { width: number; height: number } | null): void {
    const previous = this.measurements.get(nodeId);
    if (size ? previous?.width === size.width && previous.height === size.height : !previous) {
      return;
    }
    if (size) {
      this.measurements.set(nodeId, size);
    } else {
      this.measurements.delete(nodeId);
    }
    this.refresh(new Set([nodeId]));
  }

  /** Overrides the node-local position of a port while drawing (`null` removes it); never saved. */
  setPortMeasurement(portId: string, nodeId: string, point: DiagramPoint | null): void {
    if (point) {
      this.portMeasurements.set(portId, point);
    } else {
      this.portMeasurements.delete(portId);
    }
    this.refresh(new Set([nodeId]));
  }

  /** Shows nodes at transient bounds and rotations during a gesture; nothing is written to the store. */
  setPreviews(previews: ReadonlyMap<string, { bounds: DiagramBounds; rotation: number }>): void {
    const changed = new Set([...this.previews.keys(), ...previews.keys()]);
    this.previews.clear();
    previews.forEach((value, id) => this.previews.set(id, value));
    if (changed.size > 0) {
      this.refresh(changed);
    }
  }

  /** Drops every preview (the gesture ended or was cancelled). */
  clearPreviews(): void {
    this.setPreviews(new Map());
  }

  /** Replaces the routing options, application-owned routes and path type overrides; the scene is resolved again. */
  setSceneSettings(settings: DiagramSceneSettings): void {
    this.settings = settings;
    this.settled = false;
    if (!this.closed) {
      this.current = createDiagramScene(this.model, this.pageId, this.options());
      this.reindex(null);
      this.emit();
    }
  }

  /** The routing options, routes and path type overrides in use. */
  get sceneSettings(): DiagramSceneSettings {
    return this.settings;
  }

  /** Whether deferred routing has provisional paths waiting for `settleRouting`. */
  get routingPending(): boolean {
    return !this.closed && !this.settled && !!this.settings.routing?.deferred && [...this.current.connectors.values()].some((connector) => connector.routing?.status === 'provisional');
  }

  /** Runs deferred routing for the current state; later changes make paths provisional again. */
  settleRouting(): void {
    if (!this.routingPending || this.previews.size > 0) {
      return;
    }
    this.settled = true;
    this.refresh(new Set());
  }

  /** Called with every new scene. Returns a function that unsubscribes. */
  subscribe(listener: (scene: DiagramScene) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Stops following the store. */
  dispose(): void {
    this.closed = true;
    this.stop();
    this.listeners.clear();
    this.nodeIndex.clear();
    this.connectorIndex.clear();
  }

  private options(): DiagramSceneOptions {
    return { ...this.settings, measurements: this.measurements, portMeasurements: this.portMeasurements, previews: this.previews, routingSettled: this.settled };
  }

  private hitsNode(id: string, point: DiagramPoint, tolerance: number): boolean {
    const node = this.current.nodes.get(id);
    const inverse = node ? invertDiagramMatrix(node.transform) : null;
    if (!node || !inverse) {
      return false;
    }
    if (node.clip && !inPolygon(node.clip, point)) {
      return false;
    }
    const local = transformDiagramPoint(inverse, point);
    const box = node.localBounds;
    const relative = { x: local.x - box.x, y: local.y - box.y };
    if (!node.node.frame) {
      return containsDiagramShape(node.shape, box.width, box.height, relative);
    }
    const outer = inflateDiagramBounds({ x: 0, y: 0, width: box.width, height: box.height }, tolerance);
    const inner = inflateDiagramBounds({ x: 0, y: 0, width: box.width, height: box.height }, -tolerance);
    return containsDiagramPoint(outer, relative) && !(inner.width > 0 && inner.height > 0 && containsDiagramPoint(inner, relative));
  }

  private apply(model: DiagramModel, patches: readonly DiagramPatch[]): void {
    const before = this.model;
    this.model = model;
    this.settled = false;
    if (structural(patches, model, before)) {
      this.current = createDiagramScene(model, this.pageId, this.options());
      this.reindex(null);
    } else {
      const ids = new Set(patches.map((patch) => (patch.kind === 'record' ? patch.id : '')));
      this.refresh(ids);
      return;
    }
    this.emit();
  }

  private refresh(ids: ReadonlySet<string>): void {
    if (this.closed) {
      return;
    }
    const previous = this.current;
    this.current = updateDiagramScene(previous, this.model, ids, this.options());
    const changed = new Set<string>();
    for (const [id, node] of this.current.nodes) {
      if (previous.nodes.get(id) !== node) {
        changed.add(id);
      }
    }
    for (const [id, connector] of this.current.connectors) {
      if (previous.connectors.get(id) !== connector) {
        changed.add(id);
      }
    }
    this.reindex(changed);
    this.emit();
  }

  private reindex(changed: ReadonlySet<string> | null): void {
    if (!changed) {
      this.nodeIndex.clear();
      this.connectorIndex.clear();
    }
    for (const [id, node] of this.current.nodes) {
      if (!changed || changed.has(id)) {
        this.nodeIndex.set(id, node.worldBounds);
      }
    }
    for (const [id, connector] of this.current.connectors) {
      if (!changed || changed.has(id)) {
        this.connectorIndex.set(id, connector.worldBounds);
      }
    }
  }

  private emit(): void {
    for (const listener of [...this.listeners]) {
      listener(this.current);
    }
  }
}
