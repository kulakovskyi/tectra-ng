import { diagramCompartmentLayout } from './compartments';
import {
  DIAGRAM_IDENTITY,
  type DiagramMatrix,
  boundsOfDiagramPoints,
  diagramDistance,
  inflateDiagramBounds,
  invertDiagramMatrix,
  multiplyDiagramMatrix,
  nodeDiagramMatrix,
  transformDiagramBounds,
  transformDiagramPoint,
  transformDiagramVector,
  unionDiagramBounds,
} from './geometry';
import type { DiagramBounds, DiagramConnector, DiagramConnectorType, DiagramEndpoint, DiagramModel, DiagramNode, DiagramPoint } from './model.types';
import { type DiagramPath, type DiagramPathSegment, diagramPathBounds, diagramPolylinePath, diagramRoundedPath } from './path';
import { DiagramSpatialIndex } from './spatial-index';
import { type DiagramConnectorRouting, type DiagramRoutingEnd, type DiagramRoutingOptions, type DiagramRoutingRequest, routeDiagramConnectors } from './routing';
import { type DiagramShape, diagramNodeShape, diagramPortDirection, diagramPortPosition, diagramShapePolygon, dockDiagramShape } from './shapes';

/** Why a record is not drawn. */
export type DiagramHiddenReason = 'layer' | 'collapse';

/** A port with its resolved positions. */
export interface DiagramScenePort {
  /** Port id. */
  readonly id: string;
  /** Node-local position (a measurement wins over the model). */
  readonly local: DiagramPoint;
  /** World position. */
  readonly world: DiagramPoint;
  /** Outward unit direction in world space. */
  readonly direction: DiagramPoint;
}

/** A node as drawn on the page. */
export interface DiagramSceneNode {
  /** Node id. */
  readonly id: string;
  /** The saved record. */
  readonly node: DiagramNode;
  /** Outline used to draw, pick and dock. */
  readonly shape: DiagramShape;
  /** Index of its layer in the page's layer order. */
  readonly layerIndex: number;
  /** Paint order on the page, smaller first. */
  readonly order: number;
  /** Number of ancestors. */
  readonly depth: number;
  /** Body box in node-local units; a container sized by its children may reach into negative coordinates. */
  readonly localBounds: DiagramBounds;
  /** Node-local to world transform. */
  readonly transform: DiagramMatrix;
  /** World box around the body. */
  readonly worldBounds: DiagramBounds;
  /** Where the size comes from. */
  readonly sizeSource: 'model' | 'measurement' | 'children';
  /** Ports with resolved positions. */
  readonly ports: readonly DiagramScenePort[];
  /** Why it is not drawn, or `null`. */
  readonly hidden: DiagramHiddenReason | null;
  /** The collapsed ancestor that hides it. */
  readonly collapsedBy: string | null;
  /** World polygon of the nearest clipping ancestor, or `null`. */
  readonly clip: readonly DiagramPoint[] | null;
  /** Ids of the direct children in model order. */
  readonly childIds: readonly string[];
}

/** A resolved connector end. */
export interface DiagramSceneEnd {
  /** World point of the end. */
  readonly point: DiagramPoint;
  /** Node the end attaches to (the visible collapsed owner when the node itself is hidden). */
  readonly nodeId?: string;
  /** Port of that node. */
  readonly portId?: string;
  /** Set when the end docks on a collapsed ancestor instead of its own node. */
  readonly proxied?: boolean;
}

/** A connector as drawn on the page. */
export interface DiagramSceneConnector {
  /** Connector id. */
  readonly id: string;
  /** The saved record. */
  readonly connector: DiagramConnector;
  /** Index of its layer in the page's layer order. */
  readonly layerIndex: number;
  /** Paint order among connectors, smaller first. */
  readonly order: number;
  /** Start end. */
  readonly source: DiagramSceneEnd;
  /** Finish end. */
  readonly target: DiagramSceneEnd;
  /** World path. */
  readonly path: DiagramPath;
  /** World box around the path. */
  readonly worldBounds: DiagramBounds;
  /** Why it is not drawn, or `null`. */
  readonly hidden: DiagramHiddenReason | null;
  /** How the path was routed; `null` for paths that are never routed (straight, polyline, explicit Bézier controls). */
  readonly routing: DiagramConnectorRouting | null;
  /** The bends of a path drawn with `cornerRadius`, before rounding; editing handles follow these. */
  readonly corners?: readonly DiagramPoint[];
}

/** One page of a model, resolved for drawing, picking and export. */
export interface DiagramScene {
  /** Page id. */
  readonly pageId: string;
  /** Layer ids of the page in paint order. */
  readonly layerIds: readonly string[];
  /** Nodes of the page by id. */
  readonly nodes: ReadonlyMap<string, DiagramSceneNode>;
  /** Connectors of the page by id. */
  readonly connectors: ReadonlyMap<string, DiagramSceneConnector>;
  /** World box of everything visible, or `null` for an empty page. */
  readonly worldBounds: DiagramBounds | null;
}

/** Routing and path overrides of a scene that the application sets; never saved. */
export type DiagramSceneSettings = Pick<DiagramSceneOptions, 'routing' | 'routes' | 'connectorKinds'>;

/** Runtime sizes that override the model while drawing; they are never saved. */
export interface DiagramSceneOptions {
  /** Measured body sizes by node id. */
  readonly measurements?: ReadonlyMap<string, { readonly width: number; readonly height: number }>;
  /** Measured node-local port positions by port id. */
  readonly portMeasurements?: ReadonlyMap<string, DiagramPoint>;
  /** Transient bounds and rotation of nodes during a gesture, by node id. */
  readonly previews?: ReadonlyMap<string, { readonly bounds: DiagramBounds; readonly rotation: number }>;
  /** Obstacle routing; on by default, routes are provisional while previews are shown. */
  readonly routing?: DiagramRoutingOptions;
  /** Paths owned by the application, in world units, by connector id; they replace routing and manual edits. */
  readonly routes?: ReadonlyMap<string, DiagramPath>;
  /** Path types that override the saved ones while drawing, by connector id. */
  readonly connectorKinds?: ReadonlyMap<string, DiagramConnectorType>;
  /** Set once deferred routing has run for the current state. */
  readonly routingSettled?: boolean;
}

const BEZIER_HANDLE_MAX = 160;

interface Build {
  readonly model: DiagramModel;
  readonly pageId: string;
  readonly options: DiagramSceneOptions;
  readonly layerIndex: Map<string, number>;
  readonly layerVisible: Map<string, boolean>;
  readonly records: Map<string, DiagramNode>;
  readonly children: Map<string, string[]>;
  readonly nodes: Map<string, DiagramSceneNode>;
}

function prepare(model: DiagramModel, pageId: string, options: DiagramSceneOptions): Build {
  const layers = model.layers.filter((layer) => layer.pageId === pageId);
  const records = new Map<string, DiagramNode>();
  const children = new Map<string, string[]>();
  for (const node of model.nodes) {
    if (node.pageId !== pageId) {
      continue;
    }
    const preview = options.previews?.get(node.id);
    records.set(node.id, preview ? { ...node, bounds: preview.bounds, rotation: preview.rotation } : node);
    if (node.parentId) {
      children.set(node.parentId, [...(children.get(node.parentId) ?? []), node.id]);
    }
  }
  return {
    model,
    pageId,
    options,
    layerIndex: new Map(layers.map((layer, index) => [layer.id, index])),
    layerVisible: new Map(layers.map((layer) => [layer.id, layer.visible !== false])),
    records,
    children,
    nodes: new Map(),
  };
}

function ownSize(build: Build, node: DiagramNode): { width: number; height: number; source: 'model' | 'measurement' } {
  const measured = build.options.measurements?.get(node.id);
  return measured ? { width: measured.width, height: measured.height, source: 'measurement' } : { width: node.bounds.width, height: node.bounds.height, source: 'model' };
}

function localBox(build: Build, node: DiagramNode, cache: Map<string, DiagramBounds>): { box: DiagramBounds; source: DiagramSceneNode['sizeSource'] } {
  const size = ownSize(build, node);
  const own: DiagramBounds = { x: 0, y: 0, width: size.width, height: size.height };
  const container = node.container;
  const kids = build.children.get(node.id) ?? [];
  if (container?.sizing !== 'children' || container.collapsed || kids.length === 0) {
    cache.set(node.id, own);
    return { box: own, source: size.source };
  }
  const padding = container.padding ?? 12;
  const boxes: DiagramBounds[] = [];
  for (const id of kids) {
    const child = build.records.get(id) as DiagramNode;
    const childBox = cache.get(id) ?? localBox(build, child, cache).box;
    const placed = transformDiagramBounds(nodeDiagramMatrix(child.bounds, child.rotation), childBox);
    boxes.push({ x: placed.x - padding, y: placed.y - padding, width: placed.width + padding * 2, height: placed.height + padding * 2 });
  }
  const union = unionDiagramBounds([own, ...boxes]) as DiagramBounds;
  const box = {
    x: union.x,
    y: union.y,
    width: Math.max(union.width, container.minWidth ?? 0),
    height: Math.max(union.height, container.minHeight ?? 0),
  };
  cache.set(node.id, box);
  return { box, source: 'children' };
}

function placeNode(
  build: Build,
  node: DiagramNode,
  parent: DiagramSceneNode | null,
  boxes: Map<string, DiagramBounds>,
): DiagramSceneNode {
  const { box, source } = localBox(build, node, boxes);
  const transform = multiplyDiagramMatrix(parent?.transform ?? DIAGRAM_IDENTITY, nodeDiagramMatrix(node.bounds, node.rotation));
  const shape = diagramNodeShape(node.type, node.extensions);
  const layerHidden = build.layerVisible.get(node.layerId) === false;
  const collapsedBy = parent ? (parent.collapsedBy ?? (parent.node.container?.collapsed && parent.hidden === null ? parent.id : null)) : null;
  const hidden: DiagramHiddenReason | null = collapsedBy ? 'collapse' : layerHidden || parent?.hidden === 'layer' ? 'layer' : null;
  const clipOwner = parent?.node.container?.clip ? parent : null;
  const clip = clipOwner ? diagramShapePolygon(clipOwner.shape, clipOwner.localBounds.width, clipOwner.localBounds.height, clipOwner.localBounds.x, clipOwner.localBounds.y).map((point) => transformDiagramPoint(clipOwner.transform, point)) : (parent?.clip ?? null);
  const rowPorts = node.compartments ? diagramCompartmentLayout({ compartments: node.compartments, bounds: { ...node.bounds, width: box.width } }).ports : null;
  const ports = node.ports.map((port) => {
    const row = rowPorts?.get(port.id);
    const local = build.options.portMeasurements?.get(port.id) ?? (row ? { x: box.x + row.x, y: box.y + row.y } : diagramPortPosition(port, box.width, box.height));
    const direction = transformDiagramVector(transform, diagramPortDirection(local, box.width, box.height));
    const length = Math.hypot(direction.x, direction.y) || 1;
    return { id: port.id, local, world: transformDiagramPoint(transform, local), direction: { x: direction.x / length, y: direction.y / length } };
  });
  return {
    id: node.id,
    node,
    shape,
    layerIndex: build.layerIndex.get(node.layerId) ?? 0,
    order: 0,
    depth: parent ? parent.depth + 1 : 0,
    localBounds: box,
    transform,
    worldBounds: transformDiagramBounds(transform, box),
    sizeSource: source,
    ports,
    hidden,
    collapsedBy,
    clip,
    childIds: build.children.get(node.id) ?? [],
  };
}

function placeTree(build: Build, id: string, parent: DiagramSceneNode | null, boxes: Map<string, DiagramBounds>, visit: (node: DiagramSceneNode) => void): void {
  const node = placeNode(build, build.records.get(id) as DiagramNode, parent, boxes);
  build.nodes.set(id, node);
  visit(node);
  for (const child of node.childIds) {
    placeTree(build, child, node, boxes, visit);
  }
}

function dock(node: DiagramSceneNode, toward: DiagramPoint): DiagramPoint {
  const inverse = invertDiagramMatrix(node.transform);
  if (!inverse) {
    return transformDiagramPoint(node.transform, { x: node.localBounds.width / 2, y: node.localBounds.height / 2 });
  }
  const local = transformDiagramPoint(inverse, toward);
  const box = node.localBounds;
  const point = dockDiagramShape(node.shape, box.width, box.height, { x: local.x - box.x, y: local.y - box.y });
  return transformDiagramPoint(node.transform, { x: point.x + box.x, y: point.y + box.y });
}

interface SideDock {
  readonly point: DiagramPoint;
  readonly normal: DiagramPoint;
}

function sideDock(node: DiagramSceneNode, toward: DiagramPoint): SideDock | null {
  const inverse = invertDiagramMatrix(node.transform);
  if (!inverse) {
    return null;
  }
  const box = node.localBounds;
  const local = transformDiagramPoint(inverse, toward);
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const gapX = Math.max(box.x - local.x, local.x - box.x - box.width, 0);
  const gapY = Math.max(box.y - local.y, local.y - box.y - box.height, 0);
  const horizontal = gapX === gapY ? Math.abs(local.x - middle.x) * box.height >= Math.abs(local.y - middle.y) * box.width : gapX > gapY;
  const bar = Math.max(box.width, box.height) >= 4 * Math.min(box.width, box.height);
  const clamp = (value: number, from: number, size: number) => (bar ? Math.min(Math.max(value, from), from + size) : from + size / 2);
  const point = horizontal ? { x: local.x < middle.x ? box.x : box.x + box.width, y: clamp(local.y, box.y, box.height) } : { x: clamp(local.x, box.x, box.width), y: local.y < middle.y ? box.y : box.y + box.height };
  const normal = horizontal ? { x: local.x < middle.x ? -1 : 1, y: 0 } : { x: 0, y: local.y < middle.y ? -1 : 1 };
  const world = transformDiagramPoint(node.transform, point);
  const origin = transformDiagramPoint(node.transform, { x: 0, y: 0 });
  const axis = transformDiagramPoint(node.transform, normal);
  const vector = { x: axis.x - origin.x, y: axis.y - origin.y };
  return { point: world, normal: Math.abs(vector.x) >= Math.abs(vector.y) ? { x: Math.sign(vector.x), y: 0 } : { x: 0, y: Math.sign(vector.y) } };
}

function centre(node: DiagramSceneNode): DiagramPoint {
  const box = node.localBounds;
  return transformDiagramPoint(node.transform, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
}

interface ResolvedEnd {
  readonly owner: DiagramSceneNode | null;
  readonly port: DiagramScenePort | null;
  readonly anchor: DiagramPoint;
  readonly proxied: boolean;
  readonly missing: boolean;
}

function resolve(endpoint: DiagramEndpoint, nodes: ReadonlyMap<string, DiagramSceneNode>, frame: DiagramMatrix): ResolvedEnd {
  if (endpoint.kind === 'point') {
    return { owner: null, port: null, anchor: transformDiagramPoint(frame, endpoint.point), proxied: false, missing: false };
  }
  const node = nodes.get(endpoint.nodeId);
  if (!node) {
    return { owner: null, port: null, anchor: { x: 0, y: 0 }, proxied: false, missing: true };
  }
  if (node.hidden === 'collapse' && node.collapsedBy) {
    const owner = nodes.get(node.collapsedBy) as DiagramSceneNode;
    return { owner, port: null, anchor: centre(owner), proxied: true, missing: false };
  }
  const port = endpoint.portId ? (node.ports.find((candidate) => candidate.id === endpoint.portId) ?? null) : null;
  return { owner: node, port, anchor: port ? port.world : centre(node), proxied: false, missing: false };
}

function endPoint(end: ResolvedEnd, toward: DiagramPoint): DiagramPoint {
  if (end.port || !end.owner) {
    return end.anchor;
  }
  return dock(end.owner, toward);
}

function axisDirection(from: DiagramPoint, to: DiagramPoint): DiagramPoint {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return { x: dx >= 0 ? 1 : -1, y: 0 };
  }
  return { x: 0, y: dy >= 0 ? 1 : -1 };
}

const STUB = 16;

function axis(vector: DiagramPoint): DiagramPoint {
  return Math.abs(vector.x) >= Math.abs(vector.y) ? { x: Math.sign(vector.x) || 1, y: 0 } : { x: 0, y: Math.sign(vector.y) || 1 };
}

function detour(from: DiagramPoint, to: DiagramPoint, exit: DiagramPoint, arrival: DiagramPoint): DiagramPoint[] | null {
  if (exit.x !== arrival.x || exit.y !== arrival.y) {
    return null;
  }
  const along = exit.x !== 0 ? 'x' : 'y';
  const across = along === 'x' ? 'y' : 'x';
  const sign = exit[along];
  if ((to[along] - from[along]) * sign >= 2 * STUB) {
    return null;
  }
  const out = from[along] + sign * STUB;
  const back = to[along] - sign * STUB;
  const middle = Math.abs(to[across] - from[across]) < 2 * STUB ? Math.max(from[across], to[across]) + 2 * STUB : (from[across] + to[across]) / 2;
  const point = (a: number, b: number): DiagramPoint => (along === 'x' ? { x: a, y: b } : { x: b, y: a });
  return [from, point(out, from[across]), point(out, middle), point(back, middle), point(back, to[across]), to];
}

function orthogonalPoints(points: readonly DiagramPoint[], firstDirection: DiagramPoint, lastDirection?: DiagramPoint): DiagramPoint[] {
  const result: DiagramPoint[] = [points[0]];
  let horizontal = firstDirection.x !== 0;
  if (points.length === 2 && lastDirection) {
    const around = detour(points[0], points[1], axis(firstDirection), axis(lastDirection));
    if (around) {
      return around;
    }
  }
  if (points.length === 2 && lastDirection && horizontal !== (lastDirection.x !== 0)) {
    const [from, to] = points;
    const corner = horizontal ? { x: to.x, y: from.y } : { x: from.x, y: to.y };
    const ahead = horizontal ? (corner.x - from.x) * firstDirection.x > 0 && (to.y - corner.y) * lastDirection.y > 0 : (corner.y - from.y) * firstDirection.y > 0 && (to.x - corner.x) * lastDirection.x > 0;
    if (ahead) {
      return [from, corner, to];
    }
  }
  for (let index = 1; index < points.length; index += 1) {
    const from = result[result.length - 1];
    const to = points[index];
    const aligned = Math.abs(from.x - to.x) < 1e-9 || Math.abs(from.y - to.y) < 1e-9;
    if (!aligned) {
      if (points.length === 2) {
        if (horizontal) {
          const middle = (from.x + to.x) / 2;
          result.push({ x: middle, y: from.y }, { x: middle, y: to.y });
        } else {
          const middle = (from.y + to.y) / 2;
          result.push({ x: from.x, y: middle }, { x: to.x, y: middle });
        }
      } else {
        result.push(horizontal ? { x: to.x, y: from.y } : { x: from.x, y: to.y });
        horizontal = !horizontal;
      }
    } else {
      horizontal = Math.abs(from.y - to.y) < 1e-9;
    }
    result.push(to);
  }
  return result;
}

function bezierPath(points: readonly DiagramPoint[], start: DiagramPoint, finish: DiagramPoint): DiagramPath {
  const segments: DiagramPathSegment[] = [];
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    const handle = Math.min(diagramDistance(from, to) * 0.5, BEZIER_HANDLE_MAX);
    const out = index === 1 ? start : axisDirection(from, to);
    const into = index === points.length - 1 ? finish : axisDirection(to, from);
    segments.push({
      kind: 'cubic',
      from,
      control1: { x: from.x + out.x * handle, y: from.y + out.y * handle },
      control2: { x: to.x + into.x * handle, y: to.y + into.y * handle },
      to,
    });
  }
  return { segments };
}

function routeConnector(
  connector: DiagramConnector,
  nodes: ReadonlyMap<string, DiagramSceneNode>,
  layerIndex: number,
  layerHidden: boolean,
  order: number,
  kind: DiagramConnectorType = connector.type,
): DiagramSceneConnector {
  const parent = connector.parentId ? nodes.get(connector.parentId) : undefined;
  const frame = parent?.transform ?? DIAGRAM_IDENTITY;
  const source = resolve(connector.source, nodes, frame);
  const target = resolve(connector.target, nodes, frame);
  const waypoints = kind === 'straight' ? [] : connector.waypoints.map((point) => transformDiagramPoint(frame, point));
  const sides = kind === 'orthogonal';
  const sourceSide = sides && !source.port && source.owner && !source.proxied ? sideDock(source.owner, waypoints[0] ?? target.anchor) : null;
  const targetSide = sides && !target.port && target.owner && !target.proxied ? sideDock(target.owner, waypoints[waypoints.length - 1] ?? source.anchor) : null;
  const start = sourceSide?.point ?? endPoint(source, waypoints[0] ?? target.anchor);
  const finish = targetSide?.point ?? endPoint(target, waypoints[waypoints.length - 1] ?? source.anchor);
  const points = [start, ...waypoints, finish];
  let path: DiagramPath;
  switch (kind) {
    case 'orthogonal': {
      const facing = target.port?.direction ?? targetSide?.normal;
      const arrival = facing ? { x: -facing.x, y: -facing.y } : undefined;
      path = diagramPolylinePath(orthogonalPoints(points, source.port?.direction ?? sourceSide?.normal ?? axisDirection(start, points[1]), arrival));
      break;
    }
    case 'bezier':
      if (connector.controls) {
        path = {
          segments: [
            {
              kind: 'cubic',
              from: start,
              control1: transformDiagramPoint(frame, connector.controls.control1),
              control2: transformDiagramPoint(frame, connector.controls.control2),
              to: finish,
            },
          ],
        };
      } else {
        path = bezierPath(points, source.port?.direction ?? axisDirection(start, points[1]), target.port?.direction ?? axisDirection(finish, points[points.length - 2]));
      }
      break;
    default:
      path = diagramPolylinePath(points);
  }
  const shape = rounded(path, connector.cornerRadius);
  const collapsedInside = source.proxied && target.proxied && source.owner === target.owner;
  const endHidden = [source, target].some((end) => end.missing || end.owner?.hidden === 'layer');
  const hidden: DiagramHiddenReason | null = layerHidden || endHidden || parent?.hidden === 'layer' ? 'layer' : collapsedInside || parent?.hidden === 'collapse' ? 'collapse' : null;
  const sceneEnd = (end: ResolvedEnd, point: DiagramPoint): DiagramSceneEnd => ({
    point,
    ...(end.owner ? { nodeId: end.owner.id } : {}),
    ...(end.port ? { portId: end.port.id } : {}),
    ...(end.proxied ? { proxied: true } : {}),
  });
  return {
    id: connector.id,
    connector,
    layerIndex,
    order,
    source: sceneEnd(source, start),
    target: sceneEnd(target, finish),
    path: shape.path,
    worldBounds: diagramPathBounds(shape.path),
    hidden,
    routing: null,
    ...(shape.corners ? { corners: shape.corners } : {}),
  };
}

function routingEnd(build: Build, end: DiagramSceneEnd): DiagramRoutingEnd {
  const owner = end.nodeId ? build.nodes.get(end.nodeId) : undefined;
  if (!owner) {
    return { point: end.point };
  }
  const port = end.portId ? owner.ports.find((candidate) => candidate.id === end.portId) : undefined;
  return {
    point: end.point,
    nodeId: owner.id,
    ...(port ? { portId: port.id, direction: port.direction } : {}),
    bounds: owner.worldBounds,
    centre: centre(owner),
    transform: owner.transform,
  };
}

function related(build: Build, nodeId: string | undefined, into: Set<string>): void {
  if (!nodeId) {
    return;
  }
  let current: string | undefined = nodeId;
  while (current && !into.has(current)) {
    into.add(current);
    current = build.nodes.get(current)?.node.parentId;
  }
  const stack = [...(build.nodes.get(nodeId)?.childIds ?? [])];
  while (stack.length > 0) {
    const id = stack.pop() as string;
    into.add(id);
    stack.push(...(build.nodes.get(id)?.childIds ?? []));
  }
}

const ROUTED_BASE = new WeakMap<DiagramSceneConnector, string>();

function overlaps(a: DiagramBounds, b: DiagramBounds): boolean {
  return a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height;
}

function rounded(path: DiagramPath, radius: number | undefined): { path: DiagramPath; corners?: readonly DiagramPoint[] } {
  if (!radius || path.segments.length < 2 || path.segments.some((segment) => segment.kind !== 'line')) {
    return { path };
  }
  const corners = [path.segments[0].from, ...path.segments.map((segment) => segment.to)];
  return { path: diagramRoundedPath(corners, radius), corners };
}

function withPath(entry: DiagramSceneConnector, path: DiagramPath, routing: DiagramConnectorRouting): DiagramSceneConnector {
  const first = path.segments[0];
  const last = path.segments[path.segments.length - 1];
  const ends = first && last ? { source: { ...entry.source, point: first.from }, target: { ...entry.target, point: last.to } } : {};
  const shape = rounded(path, entry.connector.cornerRadius);
  return { ...entry, ...ends, path: shape.path, corners: shape.corners, worldBounds: diagramPathBounds(shape.path), routing };
}

function applyRouting(build: Build, connectors: Map<string, DiagramSceneConnector>, previous?: DiagramScene, touched?: ReadonlySet<string>): void {
  const options = build.options;
  for (const [id, path] of options.routes ?? []) {
    const entry = connectors.get(id);
    if (entry) {
      connectors.set(id, withPath(entry, path, { status: 'external', issues: [] }));
    }
  }
  const routing = options.routing ?? {};
  if (routing.enabled === false && !routing.bus) {
    return;
  }
  const provisional = (!!routing.deferred && !options.routingSettled) || (options.previews?.size ?? 0) > 0;
  const margin = (routing.searchMargin ?? 100) + (routing.clearance ?? 10) * 2;
  const dirty: DiagramBounds[] = [];
  if (previous && touched) {
    for (const id of touched) {
      const before = previous.nodes.get(id)?.worldBounds;
      const after = build.nodes.get(id)?.worldBounds;
      if (before) {
        dirty.push(before);
      }
      if (after) {
        dirty.push(after);
      }
    }
  }
  const requests: DiagramRoutingRequest[] = [];
  const fixed: DiagramPath[] = [];
  const bases = new Map<string, string>();
  for (const entry of connectors.values()) {
    if (entry.hidden) {
      continue;
    }
    const kind = options.connectorKinds?.get(entry.id) ?? entry.connector.type;
    const eligible = entry.routing === null && (kind === 'orthogonal' || (kind === 'bezier' && !entry.connector.controls));
    if (!eligible) {
      fixed.push(entry.path);
      continue;
    }
    const base = JSON.stringify(entry.path);
    const before = previous && touched && !routing.bus ? previous.connectors.get(entry.id) : undefined;
    if (
      before &&
      before.connector === entry.connector &&
      ROUTED_BASE.get(before) === base &&
      (before.routing?.status === 'provisional') === provisional &&
      !dirty.some((box) => overlaps(box, inflateDiagramBounds(unionDiagramBounds([before.worldBounds, entry.worldBounds]) as DiagramBounds, margin)))
    ) {
      connectors.set(entry.id, before);
      fixed.push(before.path);
      continue;
    }
    bases.set(entry.id, base);
    const frame = (entry.connector.parentId ? build.nodes.get(entry.connector.parentId)?.transform : undefined) ?? DIAGRAM_IDENTITY;
    const ignore = new Set<string>();
    related(build, entry.source.nodeId, ignore);
    related(build, entry.target.nodeId, ignore);
    requests.push({
      id: entry.id,
      type: kind,
      base: entry.corners ? diagramPolylinePath(entry.corners) : entry.path,
      waypoints: entry.connector.waypoints.map((point) => transformDiagramPoint(frame, point)),
      explicitControls: false,
      source: routingEnd(build, entry.source),
      target: routingEnd(build, entry.target),
      ignore,
    });
  }
  if (requests.length === 0) {
    return;
  }
  const index = new DiagramSpatialIndex();
  if (!provisional) {
    for (const node of build.nodes.values()) {
      if (node.hidden === null && !node.node.frame) {
        index.set(node.id, node.worldBounds);
      }
    }
  }
  const obstaclesIn = (bounds: DiagramBounds) => index.search(bounds).map((id) => ({ id, bounds: (build.nodes.get(id) as DiagramSceneNode).worldBounds }));
  const results = routeDiagramConnectors(requests, obstaclesIn, fixed, routing, provisional);
  for (const [id, result] of results) {
    const entry = connectors.get(id) as DiagramSceneConnector;
    const before = previous?.connectors.get(id);
    if (before && before.connector === entry.connector && before.routing?.status === result.routing.status && JSON.stringify(before.corners ? diagramPolylinePath(before.corners) : before.path) === JSON.stringify(result.path)) {
      connectors.set(id, before);
    } else {
      const routed = withPath(entry, result.path, result.routing);
      ROUTED_BASE.set(routed, bases.get(id) as string);
      connectors.set(id, routed);
    }
  }
}

function finish(build: Build, connectors: Map<string, DiagramSceneConnector>, previous?: DiagramScene, touched?: ReadonlySet<string>): DiagramScene {
  applyRouting(build, connectors, previous, touched);
  const visible = [...build.nodes.values()].filter((node) => node.hidden === null).map((node) => node.worldBounds);
  const lines = [...connectors.values()].filter((connector) => connector.hidden === null).map((connector) => connector.worldBounds);
  return {
    pageId: build.pageId,
    layerIds: [...build.layerIndex.keys()],
    nodes: build.nodes,
    connectors,
    worldBounds: unionDiagramBounds([...visible, ...lines]),
  };
}

function connectorsOf(build: Build, previous?: DiagramScene, keep?: (connector: DiagramConnector) => boolean): Map<string, DiagramSceneConnector> {
  const connectors = new Map<string, DiagramSceneConnector>();
  let order = 0;
  for (const connector of build.model.connectors) {
    if (connector.pageId !== build.pageId) {
      continue;
    }
    const kept = previous && keep?.(connector) ? previous.connectors.get(connector.id) : undefined;
    const layerHidden = build.layerVisible.get(connector.layerId) === false;
    const kind = build.options.connectorKinds?.get(connector.id);
    const fresh = () => routeConnector(connector, build.nodes, build.layerIndex.get(connector.layerId) ?? 0, layerHidden, order, kind);
    connectors.set(connector.id, kept && kept.connector === connector && kept.routing === null ? kept : fresh());
    order += 1;
  }
  return connectors;
}

/** Resolves one page of a model: node boxes and transforms, visibility, clipping, ports and connector paths. */
export function createDiagramScene(model: DiagramModel, pageId: string, options: DiagramSceneOptions = {}): DiagramScene {
  const build = prepare(model, pageId, options);
  const boxes = new Map<string, DiagramBounds>();
  const placed: DiagramSceneNode[] = [];
  for (const node of build.records.values()) {
    if (!node.parentId || !build.records.has(node.parentId)) {
      placeTree(build, node.id, null, boxes, (entry) => placed.push(entry));
    }
  }
  placed
    .map((node, index) => ({ node, index }))
    .sort((left, right) => left.node.layerIndex - right.node.layerIndex || left.index - right.index)
    .forEach(({ node }, order) => build.nodes.set(node.id, { ...node, order }));
  return finish(build, connectorsOf(build));
}

/**
 * Updates a scene after some nodes and connectors changed (no node added, removed, reordered or moved to another
 * parent): only those nodes, their subtrees, their ancestors and the connectors around them are resolved again.
 */
export function updateDiagramScene(
  previous: DiagramScene,
  model: DiagramModel,
  changedIds: ReadonlySet<string>,
  options: DiagramSceneOptions = {},
): DiagramScene {
  const build = prepare(model, previous.pageId, options);
  const affected = new Set<string>();
  const ancestors = new Set<string>();
  for (const id of changedIds) {
    if (!build.records.has(id)) {
      continue;
    }
    const subtree = [id];
    while (subtree.length > 0) {
      const next = subtree.pop() as string;
      affected.add(next);
      subtree.push(...(build.children.get(next) ?? []));
    }
    let parentId = build.records.get(id)?.parentId;
    while (parentId && build.records.has(parentId)) {
      ancestors.add(parentId);
      parentId = build.records.get(parentId)?.parentId;
    }
  }
  for (const id of affected) {
    ancestors.delete(id);
  }
  const boxes = new Map<string, DiagramBounds>();
  for (const [id, node] of previous.nodes) {
    const record = build.records.get(id);
    if (record && !affected.has(id)) {
      build.nodes.set(id, record === node.node ? node : { ...node, node: record });
      boxes.set(id, node.localBounds);
    }
  }
  const parentOf = (id: string) => {
    const parentId = build.records.get(id)?.parentId;
    return parentId ? (build.nodes.get(parentId) ?? null) : null;
  };
  for (const id of [...affected].filter((candidate) => !affected.has(build.records.get(candidate)?.parentId ?? ''))) {
    placeTree(build, id, parentOf(id), boxes, () => undefined);
  }
  const ordered = [...ancestors].sort((left, right) => (previous.nodes.get(right)?.depth ?? 0) - (previous.nodes.get(left)?.depth ?? 0));
  for (const id of ordered) {
    const before = previous.nodes.get(id) as DiagramSceneNode;
    boxes.delete(id);
    const entry = placeNode(build, build.records.get(id) as DiagramNode, parentOf(id), boxes);
    build.nodes.set(id, entry);
    const resized = entry.localBounds.x !== before.localBounds.x || entry.localBounds.y !== before.localBounds.y || entry.localBounds.width !== before.localBounds.width || entry.localBounds.height !== before.localBounds.height;
    if (resized && entry.node.container?.clip) {
      for (const child of entry.childIds) {
        placeTree(build, child, entry, boxes, (node) => affected.add(node.id));
      }
    }
  }
  for (const id of [...affected, ...ancestors]) {
    const entry = build.nodes.get(id) as DiagramSceneNode;
    build.nodes.set(id, { ...entry, order: previous.nodes.get(id)?.order ?? entry.order });
  }
  const touched = new Set([...affected, ...ancestors]);
  const keep = (connector: DiagramConnector) =>
    !changedIds.has(connector.id) &&
    !touched.has(connector.parentId ?? '') &&
    !(connector.source.kind === 'node' && touched.has(connector.source.nodeId)) &&
    !(connector.target.kind === 'node' && touched.has(connector.target.nodeId));
  return finish(build, connectorsOf(build, previous, keep), previous, new Set([...touched, ...changedIds]));
}

/** Resolves a connector record that may not be saved (a preview) against a scene. */
export function routeDiagramConnector(scene: DiagramScene, connector: DiagramConnector): DiagramSceneConnector {
  const layerIndex = Math.max(0, scene.layerIds.indexOf(connector.layerId));
  return routeConnector(connector, scene.nodes, layerIndex, false, scene.connectors.get(connector.id)?.order ?? scene.connectors.size);
}

/** The world box of the given nodes and connectors, or of everything visible — what fitting the view frames. */
export function diagramSceneExtent(scene: DiagramScene, ids?: readonly string[]): DiagramBounds | null {
  if (!ids) {
    return scene.worldBounds;
  }
  const boxes = ids.map((id) => scene.nodes.get(id)?.worldBounds ?? scene.connectors.get(id)?.worldBounds).filter((box): box is DiagramBounds => !!box);
  return boxes.length > 0 ? boundsOfDiagramPoints(boxes.flatMap((box) => [{ x: box.x, y: box.y }, { x: box.x + box.width, y: box.y + box.height }])) : null;
}
