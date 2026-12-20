import { boundsOfDiagramPoints, inflateDiagramBounds, transformDiagramVector } from './geometry';
import type { DiagramBounds, DiagramConnectorType, DiagramPoint } from './model.types';
import { type DiagramPath, type DiagramPathSegment, diagramPolylinePath, flattenDiagramPath } from './path';

/** Side of a node a port leaves from, in the node's own orientation. */
export type DiagramPortSide = 'left' | 'right' | 'top' | 'bottom';

/** Shared bus of tree connectors: one stem from a parent, one bus across, one drop into each child. */
export interface DiagramBusOptions {
  /** Flow direction from parents to children, `down` by default. */
  readonly direction?: 'down' | 'up' | 'right' | 'left';
  /** Place of the bus in the gap, 0 at the parent and 1 at the children; 0.5 by default. */
  readonly alignment?: number;
  /** Only these connectors join buses; all eligible ones when omitted. */
  readonly connectorIds?: readonly string[];
}

/** Obstacle routing of orthogonal and automatic Bézier connectors. Numbers are world units and costs. */
export interface DiagramRoutingOptions {
  /** Routes around nodes, on unless `false`. */
  readonly enabled?: boolean;
  /** Draws provisional paths first and routes when `settleRouting` runs (the canvas does it after rendering). */
  readonly deferred?: boolean;
  /** Distance kept from nodes, 10. */
  readonly clearance?: number;
  /** Cost of one bend, 20. */
  readonly bendCost?: number;
  /** Cost of crossing another connector, 12. */
  readonly crossingCost?: number;
  /** Spacing of parallel runs that would overlap, 8; 0 turns it off. */
  readonly separation?: number;
  /** Radius of the hop where an orthogonal connector crosses a vertical run, 5; 0 turns it off. */
  readonly bridgeRadius?: number;
  /** Room searched around the ends and bends, 100. */
  readonly searchMargin?: number;
  /** Most nodes considered as obstacles of one connector, 160 (1–512). */
  readonly maxObstacles?: number;
  /** Most search states of one connector, 16,000 (1–100,000). */
  readonly maxStates?: number;
  /** Side each port leaves from, in node-local orientation. */
  readonly portSides?: ReadonlyMap<string, DiagramPortSide>;
  /** Shared buses for trees; off when omitted. */
  readonly bus?: DiagramBusOptions;
}

/** Why a route is not the best one. */
export type DiagramRoutingIssue = 'blocked' | 'budget' | 'bus-constraint' | 'provisional';

/** How the path of a connector was made. */
export interface DiagramConnectorRouting {
  /** `settled` (clear of nodes), `bus` (part of a shared bus), `fallback` (unrouted path), `provisional` (not routed yet) or `external` (from `routes`). */
  readonly status: 'settled' | 'bus' | 'fallback' | 'provisional' | 'external';
  /** Reasons for a fallback or a provisional path. */
  readonly issues: readonly DiagramRoutingIssue[];
}

/** One connector handed to the router. */
export interface DiagramRoutingRequest {
  /** Connector id. */
  readonly id: string;
  /** Path type to route: `orthogonal` or `bezier`. */
  readonly type: DiagramConnectorType;
  /** Unrouted world path, kept when routing fails. */
  readonly base: DiagramPath;
  /** Manual bends in world units; the route passes through them. */
  readonly waypoints: readonly DiagramPoint[];
  /** Whether the connector has explicit Bézier controls. */
  readonly explicitControls: boolean;
  /** Start end. */
  readonly source: DiagramRoutingEnd;
  /** Finish end. */
  readonly target: DiagramRoutingEnd;
  /** Node ids that are not obstacles of this connector (its ends, their ancestors and descendants). */
  readonly ignore: ReadonlySet<string>;
}

/** End of a routed connector. */
export interface DiagramRoutingEnd {
  /** World point of the end. */
  readonly point: DiagramPoint;
  /** Node the end attaches to. */
  readonly nodeId?: string;
  /** Port of that node. */
  readonly portId?: string;
  /** Outward unit direction of the port. */
  readonly direction?: DiagramPoint;
  /** World box of the node. */
  readonly bounds?: DiagramBounds;
  /** World centre of the node. */
  readonly centre?: DiagramPoint;
  /** Node-local to world transform, for `portSides`. */
  readonly transform?: { readonly a: number; readonly b: number; readonly c: number; readonly d: number; readonly e: number; readonly f: number };
}

/** A node the router keeps clear of. */
export interface DiagramRoutingObstacle {
  /** Node id. */
  readonly id: string;
  /** World box of the node. */
  readonly bounds: DiagramBounds;
}

/** A routed path. */
export interface DiagramRoutingResult {
  /** The world path to draw. */
  readonly path: DiagramPath;
  /** How it was made. */
  readonly routing: DiagramConnectorRouting;
}

const SIDES: Record<DiagramPortSide, DiagramPoint> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } };
const DIRECTIONS: readonly DiagramPoint[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];
const EPSILON = 1e-6;

interface Resolved {
  readonly clearance: number;
  readonly bendCost: number;
  readonly crossingCost: number;
  readonly separation: number;
  readonly bridgeRadius: number;
  readonly searchMargin: number;
  readonly maxObstacles: number;
  readonly maxStates: number;
}

interface Segment {
  readonly from: DiagramPoint;
  readonly to: DiagramPoint;
}

function resolve(options: DiagramRoutingOptions): Resolved {
  const number = (value: number | undefined, fallback: number) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback);
  return {
    clearance: number(options.clearance, 10),
    bendCost: number(options.bendCost, 20),
    crossingCost: number(options.crossingCost, 12),
    separation: number(options.separation, 8),
    bridgeRadius: number(options.bridgeRadius, 5),
    searchMargin: number(options.searchMargin, 100),
    maxObstacles: Math.min(512, Math.max(1, Math.floor(number(options.maxObstacles, 160)))),
    maxStates: Math.min(100_000, Math.max(1, Math.floor(number(options.maxStates, 16_000)))),
  };
}

function same(a: DiagramPoint, b: DiagramPoint): boolean {
  return Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON;
}

function simplify(points: readonly DiagramPoint[]): DiagramPoint[] {
  const out: DiagramPoint[] = [];
  for (const point of points) {
    if (out.length > 0 && same(out[out.length - 1], point)) {
      continue;
    }
    if (out.length >= 2) {
      const a = out[out.length - 2];
      const b = out[out.length - 1];
      const straight = (Math.abs(a.x - b.x) < EPSILON && Math.abs(b.x - point.x) < EPSILON) || (Math.abs(a.y - b.y) < EPSILON && Math.abs(b.y - point.y) < EPSILON);
      if (straight) {
        out[out.length - 1] = point;
        continue;
      }
    }
    out.push(point);
  }
  return out;
}

function crossesBox(from: DiagramPoint, to: DiagramPoint, box: DiagramBounds): boolean {
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  let t0 = 0;
  let t1 = 1;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const clip = (p: number, q: number) => {
    if (Math.abs(p) < EPSILON) {
      return q > EPSILON;
    }
    const r = q / p;
    if (p < 0) {
      if (r > t1) {
        return false;
      }
      t0 = Math.max(t0, r);
    } else {
      if (r < t0) {
        return false;
      }
      t1 = Math.min(t1, r);
    }
    return true;
  };
  if (!clip(-dx, from.x - box.x) || !clip(dx, right - from.x) || !clip(-dy, from.y - box.y) || !clip(dy, bottom - from.y)) {
    return false;
  }
  if (t1 - t0 <= EPSILON) {
    return false;
  }
  const mid = { x: from.x + dx * ((t0 + t1) / 2), y: from.y + dy * ((t0 + t1) / 2) };
  return mid.x > box.x + EPSILON && mid.x < right - EPSILON && mid.y > box.y + EPSILON && mid.y < bottom - EPSILON;
}

function inside(point: DiagramPoint, box: DiagramBounds): boolean {
  return point.x > box.x + EPSILON && point.x < box.x + box.width - EPSILON && point.y > box.y + EPSILON && point.y < box.y + box.height - EPSILON;
}

function pathClear(points: readonly DiagramPoint[], boxes: readonly DiagramBounds[]): boolean {
  for (let index = 1; index < points.length; index += 1) {
    if (boxes.some((box) => crossesBox(points[index - 1], points[index], box))) {
      return false;
    }
  }
  return true;
}

function exitDirection(end: DiagramRoutingEnd, other: DiagramPoint, sides: ReadonlyMap<string, DiagramPortSide> | undefined): DiagramPoint {
  const side = end.portId ? sides?.get(end.portId) : undefined;
  if (side && end.transform) {
    const vector = transformDiagramVector(end.transform, SIDES[side]);
    return Math.abs(vector.x) >= Math.abs(vector.y) ? { x: Math.sign(vector.x) || 1, y: 0 } : { x: 0, y: Math.sign(vector.y) || 1 };
  }
  if (end.direction && (end.direction.x !== 0 || end.direction.y !== 0)) {
    return Math.abs(end.direction.x) >= Math.abs(end.direction.y) ? { x: Math.sign(end.direction.x), y: 0 } : { x: 0, y: Math.sign(end.direction.y) };
  }
  const box = end.bounds;
  if (box) {
    const distances = [
      { d: Math.abs(end.point.x - box.x), v: { x: -1, y: 0 } },
      { d: Math.abs(end.point.x - (box.x + box.width)), v: { x: 1, y: 0 } },
      { d: Math.abs(end.point.y - box.y), v: { x: 0, y: -1 } },
      { d: Math.abs(end.point.y - (box.y + box.height)), v: { x: 0, y: 1 } },
    ].sort((left, right) => left.d - right.d);
    return distances[0].v;
  }
  const dx = other.x - end.point.x;
  const dy = other.y - end.point.y;
  return Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx) || 1, y: 0 } : { x: 0, y: Math.sign(dy) || 1 };
}

function sideAnchor(end: DiagramRoutingEnd, direction: DiagramPoint): DiagramPoint {
  const box = end.bounds;
  if (end.portId || !box) {
    return end.point;
  }
  const centre = end.centre ?? { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  if (direction.x !== 0) {
    return { x: direction.x > 0 ? box.x + box.width : box.x, y: centre.y };
  }
  return { x: centre.x, y: direction.y > 0 ? box.y + box.height : box.y };
}

class Heap {
  private readonly items: { key: number; priority: number }[] = [];

  get size(): number {
    return this.items.length;
  }

  push(key: number, priority: number): void {
    const items = this.items;
    items.push({ key, priority });
    let index = items.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (items[parent].priority <= items[index].priority) {
        break;
      }
      [items[parent], items[index]] = [items[index], items[parent]];
      index = parent;
    }
  }

  pop(): number {
    const items = this.items;
    const top = items[0];
    const last = items.pop() as { key: number; priority: number };
    if (items.length > 0) {
      items[0] = last;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < items.length && items[left].priority < items[smallest].priority) {
          smallest = left;
        }
        if (right < items.length && items[right].priority < items[smallest].priority) {
          smallest = right;
        }
        if (smallest === index) {
          break;
        }
        [items[smallest], items[index]] = [items[index], items[smallest]];
        index = smallest;
      }
    }
    return top.key;
  }
}

interface Search {
  readonly points: DiagramPoint[] | null;
  readonly states: number;
}

function search(start: DiagramPoint, startDirection: DiagramPoint | null, goal: DiagramPoint, goalDirection: DiagramPoint | null, boxes: readonly DiagramBounds[], occupied: readonly Segment[], settings: Resolved, budget: number): Search {
  const region = inflateDiagramBounds(
    {
      x: Math.min(start.x, goal.x),
      y: Math.min(start.y, goal.y),
      width: Math.abs(goal.x - start.x),
      height: Math.abs(goal.y - start.y),
    },
    settings.searchMargin,
  );
  const xs = new Set<number>([start.x, goal.x, region.x, region.x + region.width]);
  const ys = new Set<number>([start.y, goal.y, region.y, region.y + region.height]);
  for (const box of boxes) {
    for (const x of [box.x, box.x + box.width]) {
      if (x >= region.x && x <= region.x + region.width) {
        xs.add(x);
      }
    }
    for (const y of [box.y, box.y + box.height]) {
      if (y >= region.y && y <= region.y + region.height) {
        ys.add(y);
      }
    }
  }
  const gx = [...xs].sort((a, b) => a - b);
  const gy = [...ys].sort((a, b) => a - b);
  const sx = gx.indexOf(start.x);
  const sy = gy.indexOf(start.y);
  const tx = gx.indexOf(goal.x);
  const ty = gy.indexOf(goal.y);
  if (boxes.some((box) => inside(start, box) || inside(goal, box))) {
    return { points: null, states: 0 };
  }
  const local = occupied.filter((segment) => {
    const x1 = Math.min(segment.from.x, segment.to.x);
    const x2 = Math.max(segment.from.x, segment.to.x);
    const y1 = Math.min(segment.from.y, segment.to.y);
    const y2 = Math.max(segment.from.y, segment.to.y);
    return x2 >= region.x && x1 <= region.x + region.width && y2 >= region.y && y1 <= region.y + region.height;
  });
  const nearBoxes = boxes.filter((box) => box.x <= region.x + region.width && box.x + box.width >= region.x && box.y <= region.y + region.height && box.y + box.height >= region.y);
  const key = (x: number, y: number, d: number) => (x * gy.length + y) * 5 + d;
  const g = new Map<number, number>();
  const from = new Map<number, number>();
  const heap = new Heap();
  const startD = startDirection ? DIRECTIONS.findIndex((dir) => dir.x === startDirection.x && dir.y === startDirection.y) : 4;
  const startKey = key(sx, sy, startD);
  g.set(startKey, 0);
  heap.push(startKey, 0);
  let states = 0;
  const blocked = (a: DiagramPoint, b: DiagramPoint) => {
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    return nearBoxes.some((box) => inside(mid, box));
  };
  const crossings = (a: DiagramPoint, b: DiagramPoint) => {
    let count = 0;
    const horizontal = Math.abs(a.y - b.y) < EPSILON;
    for (const segment of local) {
      const other = Math.abs(segment.from.y - segment.to.y) < EPSILON;
      if (horizontal === other) {
        continue;
      }
      const h = horizontal ? { y: a.y, x1: Math.min(a.x, b.x), x2: Math.max(a.x, b.x) } : { y: segment.from.y, x1: Math.min(segment.from.x, segment.to.x), x2: Math.max(segment.from.x, segment.to.x) };
      const v = horizontal ? { x: segment.from.x, y1: Math.min(segment.from.y, segment.to.y), y2: Math.max(segment.from.y, segment.to.y) } : { x: a.x, y1: Math.min(a.y, b.y), y2: Math.max(a.y, b.y) };
      if (v.x > h.x1 + EPSILON && v.x < h.x2 - EPSILON && h.y > v.y1 + EPSILON && h.y < v.y2 - EPSILON) {
        count += 1;
      }
    }
    return count;
  };
  const goalD = goalDirection ? DIRECTIONS.findIndex((dir) => dir.x === goalDirection.x && dir.y === goalDirection.y) : -1;
  while (heap.size > 0) {
    const current = heap.pop();
    states += 1;
    if (states > budget) {
      return { points: null, states };
    }
    const d = current % 5;
    const cell = (current - d) / 5;
    const yi = cell % gy.length;
    const xi = (cell - yi) / gy.length;
    const cost = g.get(current) as number;
    if (xi === tx && yi === ty) {
      const points: DiagramPoint[] = [];
      let walk: number | undefined = current;
      while (walk !== undefined) {
        const wd = walk % 5;
        const wc = (walk - wd) / 5;
        const wy = wc % gy.length;
        points.push({ x: gx[(wc - wy) / gy.length], y: gy[wy] });
        walk = from.get(walk);
      }
      return { points: points.reverse(), states };
    }
    for (let nd = 0; nd < 4; nd += 1) {
      const dir = DIRECTIONS[nd];
      if (d < 4 && dir.x === -DIRECTIONS[d].x && dir.y === -DIRECTIONS[d].y) {
        continue;
      }
      const nx = xi + dir.x;
      const ny = yi + dir.y;
      if (nx < 0 || ny < 0 || nx >= gx.length || ny >= gy.length) {
        continue;
      }
      const a = { x: gx[xi], y: gy[yi] };
      const b = { x: gx[nx], y: gy[ny] };
      if (blocked(a, b)) {
        continue;
      }
      let step = Math.abs(b.x - a.x) + Math.abs(b.y - a.y) + crossings(a, b) * settings.crossingCost;
      if (d < 4 && d !== nd) {
        step += settings.bendCost;
      }
      if (nx === tx && ny === ty && goalD >= 0 && nd !== goalD) {
        step += settings.bendCost;
      }
      const next = key(nx, ny, nd);
      const total = cost + step;
      if (total < (g.get(next) ?? Infinity)) {
        g.set(next, total);
        from.set(next, current);
        heap.push(next, total + Math.abs(gx[tx] - b.x) + Math.abs(gy[ty] - b.y));
      }
    }
  }
  return { points: null, states };
}

function segmentsOf(points: readonly DiagramPoint[]): Segment[] {
  const segments: Segment[] = [];
  for (let index = 1; index < points.length; index += 1) {
    segments.push({ from: points[index - 1], to: points[index] });
  }
  return segments;
}

function roundedPath(points: readonly DiagramPoint[], radius: number): DiagramPath {
  if (points.length < 3) {
    return diagramPolylinePath(points);
  }
  const segments: DiagramPathSegment[] = [];
  let cursor = points[0];
  for (let index = 1; index < points.length - 1; index += 1) {
    const corner = points[index];
    const before = points[index - 1];
    const after = points[index + 1];
    const inLength = Math.hypot(corner.x - before.x, corner.y - before.y);
    const outLength = Math.hypot(after.x - corner.x, after.y - corner.y);
    const r = Math.min(radius, inLength / 2, outLength / 2);
    const enter = { x: corner.x - ((corner.x - before.x) / (inLength || 1)) * r, y: corner.y - ((corner.y - before.y) / (inLength || 1)) * r };
    const leave = { x: corner.x + ((after.x - corner.x) / (outLength || 1)) * r, y: corner.y + ((after.y - corner.y) / (outLength || 1)) * r };
    if (!same(cursor, enter)) {
      segments.push({ kind: 'line', from: cursor, to: enter });
    }
    const k = 0.5523;
    segments.push({
      kind: 'cubic',
      from: enter,
      control1: { x: enter.x + (corner.x - enter.x) * k, y: enter.y + (corner.y - enter.y) * k },
      control2: { x: leave.x + (corner.x - leave.x) * k, y: leave.y + (corner.y - leave.y) * k },
      to: leave,
    });
    cursor = leave;
  }
  segments.push({ kind: 'line', from: cursor, to: points[points.length - 1] });
  return { segments };
}

function bridged(points: readonly DiagramPoint[], crossings: readonly Segment[], radius: number): DiagramPath {
  const segments: DiagramPathSegment[] = [];
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    if (Math.abs(from.y - to.y) > EPSILON) {
      segments.push({ kind: 'line', from, to });
      continue;
    }
    const sign = to.x >= from.x ? 1 : -1;
    const low = Math.min(from.x, to.x);
    const high = Math.max(from.x, to.x);
    const hops = crossings
      .filter((segment) => Math.abs(segment.from.x - segment.to.x) < EPSILON)
      .filter((segment) => {
        const y1 = Math.min(segment.from.y, segment.to.y);
        const y2 = Math.max(segment.from.y, segment.to.y);
        return segment.from.x > low + radius * 2 && segment.from.x < high - radius * 2 && from.y > y1 + radius && from.y < y2 - radius;
      })
      .map((segment) => segment.from.x)
      .sort((a, b) => (a - b) * sign);
    let cursor = from;
    for (const x of hops) {
      const enter = { x: x - radius * sign, y: from.y };
      if ((enter.x - cursor.x) * sign < -EPSILON) {
        continue;
      }
      const leave = { x: x + radius * sign, y: from.y };
      segments.push({ kind: 'line', from: cursor, to: enter });
      segments.push({ kind: 'cubic', from: enter, control1: { x: enter.x, y: from.y - radius * 1.33 }, control2: { x: leave.x, y: from.y - radius * 1.33 }, to: leave });
      cursor = leave;
    }
    segments.push({ kind: 'line', from: cursor, to });
  }
  return { segments };
}

function separate(points: DiagramPoint[], taken: readonly Segment[], boxes: readonly DiagramBounds[], spacing: number): DiagramPoint[] {
  if (spacing <= 0 || points.length < 6) {
    return points;
  }
  const result = points.map((point) => ({ ...point }));
  for (let index = 2; index < result.length - 3; index += 1) {
    const a = result[index];
    const b = result[index + 1];
    const horizontal = Math.abs(a.y - b.y) < EPSILON;
    const overlaps = (value: number) =>
      taken.some((segment) => {
        const other = Math.abs(segment.from.y - segment.to.y) < EPSILON;
        if (other !== horizontal) {
          return false;
        }
        const line = horizontal ? segment.from.y : segment.from.x;
        if (Math.abs(line - value) > EPSILON) {
          return false;
        }
        const [l1, l2] = horizontal ? [Math.min(segment.from.x, segment.to.x), Math.max(segment.from.x, segment.to.x)] : [Math.min(segment.from.y, segment.to.y), Math.max(segment.from.y, segment.to.y)];
        const [m1, m2] = horizontal ? [Math.min(a.x, b.x), Math.max(a.x, b.x)] : [Math.min(a.y, b.y), Math.max(a.y, b.y)];
        return Math.min(l2, m2) - Math.max(l1, m1) > EPSILON;
      });
    const base = horizontal ? a.y : a.x;
    if (!overlaps(base)) {
      continue;
    }
    for (let step = 1; step <= 4; step += 1) {
      const candidates = [base + spacing * step, base - spacing * step];
      const value = candidates.find((candidate) => {
        if (overlaps(candidate)) {
          return false;
        }
        const moved = horizontal ? [{ x: a.x, y: candidate }, { x: b.x, y: candidate }] : [{ x: candidate, y: a.y }, { x: candidate, y: b.y }];
        const check = [result[index - 1], moved[0], moved[1], result[index + 2]];
        return pathClear(check, boxes);
      });
      if (value !== undefined) {
        if (horizontal) {
          a.y = value;
          b.y = value;
        } else {
          a.x = value;
          b.x = value;
        }
        break;
      }
    }
  }
  return result;
}

function busRoutes(requests: readonly DiagramRoutingRequest[], options: DiagramBusOptions, clearance: number): { routes: Map<string, DiagramPoint[]>; failed: Set<string> } {
  const routes = new Map<string, DiagramPoint[]>();
  const failed = new Set<string>();
  const allowed = options.connectorIds ? new Set(options.connectorIds) : null;
  const members = requests.filter((request) => request.type === 'orthogonal' && (!allowed || allowed.has(request.id)) && request.source.nodeId && request.target.nodeId && request.waypoints.length === 0);
  const parents = new Map<string, string>();
  for (const request of members) {
    const child = request.target.nodeId as string;
    if (parents.has(child) && parents.get(child) !== request.source.nodeId) {
      members.forEach((member) => failed.add(member.id));
      return { routes, failed };
    }
    parents.set(child, request.source.nodeId as string);
  }
  for (const start of parents.keys()) {
    const seen = new Set<string>([start]);
    let current = parents.get(start);
    while (current) {
      if (seen.has(current)) {
        members.forEach((member) => failed.add(member.id));
        return { routes, failed };
      }
      seen.add(current);
      current = parents.get(current);
    }
  }
  const direction = options.direction ?? 'down';
  const alignment = Math.min(1, Math.max(0, options.alignment ?? 0.5));
  const vertical = direction === 'down' || direction === 'up';
  const sign = direction === 'down' || direction === 'right' ? 1 : -1;
  const groups = new Map<string, DiagramRoutingRequest[]>();
  for (const request of members) {
    const list = groups.get(request.source.nodeId as string) ?? [];
    list.push(request);
    groups.set(request.source.nodeId as string, list);
  }
  for (const group of groups.values()) {
    if (group.length < 2) {
      continue;
    }
    const parent = group[0].source.bounds as DiagramBounds;
    const main = (box: DiagramBounds, far: boolean) => {
      const near = vertical ? (sign > 0 ? box.y + box.height : box.y) : sign > 0 ? box.x + box.width : box.x;
      const away = vertical ? (sign > 0 ? box.y : box.y + box.height) : sign > 0 ? box.x : box.x + box.width;
      return far ? away : near;
    };
    const cross = (box: DiagramBounds) => (vertical ? box.x + box.width / 2 : box.y + box.height / 2);
    const from = main(parent, false);
    const nearest = Math.min(...group.map((request) => sign * main(request.target.bounds as DiagramBounds, true))) * sign;
    if ((nearest - from) * sign < 2) {
      group.forEach((request) => failed.add(request.id));
      continue;
    }
    const inset = Math.min(clearance, Math.abs(nearest - from) / 2) * sign;
    const bus = from + inset + (nearest - inset - (from + inset)) * alignment;
    const stem = cross(parent);
    for (const request of group) {
      const child = request.target.bounds as DiagramBounds;
      const drop = cross(child);
      const end = main(child, true);
      const pick = (along: number, across: number) => (vertical ? { x: across, y: along } : { x: along, y: across });
      routes.set(request.id, simplify([pick(from, stem), pick(bus, stem), pick(bus, drop), pick(end, drop)]));
    }
  }
  return { routes, failed };
}

/**
 * Routes orthogonal and automatic Bézier connectors around obstacles: bounded A* on a sparse grid, rounded corridors
 * for Bézier, separation of overlapping parallel runs, bridges at crossings and shared buses for trees. Connectors
 * whose path is already clear keep it; a failed search keeps the unrouted path and reports why.
 */
export function routeDiagramConnectors(
  requests: readonly DiagramRoutingRequest[],
  obstaclesIn: (bounds: DiagramBounds) => readonly DiagramRoutingObstacle[],
  fixed: readonly DiagramPath[],
  options: DiagramRoutingOptions,
  provisional: boolean,
): Map<string, DiagramRoutingResult> {
  const results = new Map<string, DiagramRoutingResult>();
  if (provisional) {
    for (const request of requests) {
      results.set(request.id, { path: request.base, routing: { status: 'provisional', issues: ['provisional'] } });
    }
    return results;
  }
  const settings = resolve(options);
  const occupied: Segment[] = fixed.flatMap((path) => segmentsOf(flattenDiagramPath(path)));
  const routedOrthogonal: { id: string; points: DiagramPoint[] }[] = [];
  const bus = options.bus ? busRoutes(requests, options.bus, settings.clearance) : { routes: new Map<string, DiagramPoint[]>(), failed: new Set<string>() };
  for (const request of requests) {
    const busPoints = bus.routes.get(request.id);
    if (busPoints) {
      routedOrthogonal.push({ id: request.id, points: busPoints });
      results.set(request.id, { path: diagramPolylinePath(busPoints), routing: { status: 'bus', issues: [] } });
      occupied.push(...segmentsOf(busPoints));
      continue;
    }
    const busIssue: DiagramRoutingIssue[] = bus.failed.has(request.id) ? ['bus-constraint'] : [];
    const basePoints = flattenDiagramPath(request.base);
    if (options.enabled === false) {
      occupied.push(...segmentsOf(basePoints));
      results.set(request.id, { path: request.base, routing: { status: busIssue.length ? 'fallback' : 'settled', issues: busIssue } });
      continue;
    }
    const centre = { x: (basePoints[0].x + basePoints[basePoints.length - 1].x) / 2, y: (basePoints[0].y + basePoints[basePoints.length - 1].y) / 2 };
    const area = inflateDiagramBounds(boundsOfDiagramPoints([...basePoints, ...request.waypoints]), settings.searchMargin + settings.clearance);
    const near = obstaclesIn(area)
      .filter((obstacle) => !request.ignore.has(obstacle.id))
      .map((obstacle) => ({ box: inflateDiagramBounds(obstacle.bounds, settings.clearance), distance: Math.hypot(obstacle.bounds.x + obstacle.bounds.width / 2 - centre.x, obstacle.bounds.y + obstacle.bounds.height / 2 - centre.y) }))
      .sort((left, right) => left.distance - right.distance)
      .slice(0, settings.maxObstacles)
      .map((entry) => entry.box);
    if (pathClear(basePoints, near) && busIssue.length === 0) {
      if (request.type === 'orthogonal') {
        routedOrthogonal.push({ id: request.id, points: simplify(basePoints) });
      }
      occupied.push(...segmentsOf(basePoints));
      results.set(request.id, { path: request.base, routing: { status: 'settled', issues: [] } });
      continue;
    }
    const sourceDirection = exitDirection(request.source, request.target.point, options.portSides);
    const targetDirection = exitDirection(request.target, request.source.point, options.portSides);
    const start = sideAnchor(request.source, sourceDirection);
    const finish = sideAnchor(request.target, targetDirection);
    const stub = (point: DiagramPoint, direction: DiagramPoint) => ({ x: point.x + direction.x * settings.clearance, y: point.y + direction.y * settings.clearance });
    const anchors = [stub(start, sourceDirection), ...request.waypoints, stub(finish, targetDirection)];
    const points: DiagramPoint[] = [start];
    let budget = settings.maxStates;
    let issue: DiagramRoutingIssue | null = null;
    let heading: DiagramPoint | null = sourceDirection;
    for (let index = 1; index < anchors.length; index += 1) {
      const last = index === anchors.length - 1;
      const found = search(anchors[index - 1], heading, anchors[index], last ? { x: -targetDirection.x, y: -targetDirection.y } : null, near, occupied, settings, budget);
      budget -= found.states;
      if (!found.points) {
        issue = budget <= 0 ? 'budget' : 'blocked';
        break;
      }
      points.push(...(index === 1 ? found.points : found.points.slice(1)));
      const tail = found.points.slice(-2);
      heading = tail.length === 2 ? { x: Math.sign(tail[1].x - tail[0].x), y: Math.sign(tail[1].y - tail[0].y) } : heading;
    }
    if (issue) {
      if (request.type === 'orthogonal') {
        routedOrthogonal.push({ id: request.id, points: simplify(basePoints) });
      }
      occupied.push(...segmentsOf(basePoints));
      results.set(request.id, { path: request.base, routing: { status: 'fallback', issues: [...busIssue, issue] } });
      continue;
    }
    points.push(finish);
    const separated = separate(simplify(points), occupied, near, settings.separation);
    occupied.push(...segmentsOf(separated));
    if (request.type === 'orthogonal') {
      routedOrthogonal.push({ id: request.id, points: separated });
      results.set(request.id, { path: diagramPolylinePath(separated), routing: { status: busIssue.length ? 'fallback' : 'settled', issues: busIssue } });
    } else {
      results.set(request.id, { path: roundedPath(separated, Math.max(settings.clearance, 12)), routing: { status: 'settled', issues: [] } });
    }
  }
  if (settings.bridgeRadius > 0) {
    const before: Segment[] = fixed.flatMap((path) => segmentsOf(flattenDiagramPath(path)));
    for (const entry of routedOrthogonal) {
      const result = results.get(entry.id) as DiagramRoutingResult;
      const path = bridged(entry.points, before, settings.bridgeRadius);
      if (path.segments.some((segment) => segment.kind === 'cubic')) {
        results.set(entry.id, { ...result, path });
      }
      before.push(...segmentsOf(entry.points));
    }
  }
  return results;
}
