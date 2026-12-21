import { boundsOfDiagramPoints, diagramDistance } from './geometry';
import type { DiagramBounds, DiagramPoint } from './model.types';

/** One piece of a connector path in world units. */
export type DiagramPathSegment =
  | { readonly kind: 'line'; readonly from: DiagramPoint; readonly to: DiagramPoint }
  | { readonly kind: 'cubic'; readonly from: DiagramPoint; readonly control1: DiagramPoint; readonly control2: DiagramPoint; readonly to: DiagramPoint };

/** A continuous path of segments. */
export interface DiagramPath {
  /** Segments in order; each starts where the previous one ends. */
  readonly segments: readonly DiagramPathSegment[];
}

/** A point on a path with the unit direction of travel there. */
export interface DiagramPathLocation {
  /** The point. */
  readonly point: DiagramPoint;
  /** Unit tangent, pointing from source to target. */
  readonly tangent: DiagramPoint;
}

const CUBIC_STEPS = 24;

function cubicPoint(segment: Extract<DiagramPathSegment, { kind: 'cubic' }>, t: number): DiagramPoint {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * segment.from.x + b * segment.control1.x + c * segment.control2.x + d * segment.to.x,
    y: a * segment.from.y + b * segment.control1.y + c * segment.control2.y + d * segment.to.y,
  };
}

/** The point at `t` (0–1) of a segment. */
export function evaluateDiagramSegment(segment: DiagramPathSegment, t: number): DiagramPoint {
  if (segment.kind === 'cubic') {
    return cubicPoint(segment, t);
  }
  return { x: segment.from.x + (segment.to.x - segment.from.x) * t, y: segment.from.y + (segment.to.y - segment.from.y) * t };
}

/** Straight pieces that follow the path closely: lines as they are, cubic spans split into 24 steps. */
export function flattenDiagramPath(path: DiagramPath): DiagramPoint[] {
  const points: DiagramPoint[] = [];
  for (const segment of path.segments) {
    if (points.length === 0) {
      points.push(segment.from);
    }
    if (segment.kind === 'line') {
      points.push(segment.to);
    } else {
      for (let step = 1; step <= CUBIC_STEPS; step += 1) {
        points.push(cubicPoint(segment, step / CUBIC_STEPS));
      }
    }
  }
  return points;
}

/** Length of the path. */
export function diagramPathLength(path: DiagramPath): number {
  const points = flattenDiagramPath(path);
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    length += diagramDistance(points[index - 1], points[index]);
  }
  return length;
}

function unit(from: DiagramPoint, to: DiagramPoint): DiagramPoint | null {
  const length = diagramDistance(from, to);
  return length > 1e-9 ? { x: (to.x - from.x) / length, y: (to.y - from.y) / length } : null;
}

/**
 * The point at a share of the path length (0–1) with its tangent. A path of zero length gives its start and a
 * horizontal tangent.
 */
export function locateDiagramPath(path: DiagramPath, fraction: number): DiagramPathLocation {
  const points = flattenDiagramPath(path);
  if (points.length === 0) {
    return { point: { x: 0, y: 0 }, tangent: { x: 1, y: 0 } };
  }
  const total = diagramPathLength(path);
  const target = Math.min(1, Math.max(0, fraction)) * total;
  let walked = 0;
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    const length = diagramDistance(from, to);
    if (length > 1e-9 && walked + length >= target) {
      const t = (target - walked) / length;
      return { point: { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }, tangent: unit(from, to) as DiagramPoint };
    }
    walked += length;
  }
  return { point: points[points.length - 1], tangent: endTangent(points) ?? { x: 1, y: 0 } };
}

function endTangent(points: readonly DiagramPoint[]): DiagramPoint | null {
  for (let index = points.length - 1; index > 0; index -= 1) {
    const direction = unit(points[index - 1], points[index]);
    if (direction) {
      return direction;
    }
  }
  return null;
}

/** The unit direction leaving the path at its start (`source`) or its end (`target`), skipping zero-length pieces — where an end marker points. */
export function diagramPathEndTangent(path: DiagramPath, end: 'source' | 'target'): DiagramPoint {
  const points = flattenDiagramPath(path);
  const ordered = end === 'target' ? points : [...points].reverse();
  const tangent = endTangent(ordered);
  return tangent ?? { x: end === 'target' ? 1 : -1, y: 0 };
}

/** The box around the path (cubic spans included with their curve, not their control points). */
export function diagramPathBounds(path: DiagramPath): DiagramBounds {
  return boundsOfDiagramPoints(flattenDiagramPath(path));
}

/** Shortest distance from a point to a straight piece. */
export function distanceToDiagramSegment(point: DiagramPoint, from: DiagramPoint, to: DiagramPoint): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared < 1e-18) {
    return diagramDistance(point, from);
  }
  const t = Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared));
  return diagramDistance(point, { x: from.x + dx * t, y: from.y + dy * t });
}

/** Shortest distance from a point to the path. */
export function distanceToDiagramPath(path: DiagramPath, point: DiagramPoint): number {
  const points = flattenDiagramPath(path);
  let best = Number.POSITIVE_INFINITY;
  for (let index = 1; index < points.length; index += 1) {
    best = Math.min(best, distanceToDiagramSegment(point, points[index - 1], points[index]));
  }
  return best;
}

function format(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

/** SVG path data (`M … L … C …`) of the path. */
export function diagramPathData(path: DiagramPath): string {
  const parts: string[] = [];
  let current: DiagramPoint | null = null;
  for (const segment of path.segments) {
    if (!current || current.x !== segment.from.x || current.y !== segment.from.y) {
      parts.push(`M ${format(segment.from.x)} ${format(segment.from.y)}`);
    }
    if (segment.kind === 'line') {
      parts.push(`L ${format(segment.to.x)} ${format(segment.to.y)}`);
    } else {
      parts.push(
        `C ${format(segment.control1.x)} ${format(segment.control1.y)} ${format(segment.control2.x)} ${format(segment.control2.y)} ${format(segment.to.x)} ${format(segment.to.y)}`,
      );
    }
    current = segment.to;
  }
  return parts.join(' ');
}

/** A path of straight lines through the points. */
export function diagramPolylinePath(points: readonly DiagramPoint[]): DiagramPath {
  const segments: DiagramPathSegment[] = [];
  for (let index = 1; index < points.length; index += 1) {
    segments.push({ kind: 'line', from: points[index - 1], to: points[index] });
  }
  return { segments };
}

/** A path through the points whose bends are rounded with `radius`; a radius is shortened to half of the legs it joins. */
export function diagramRoundedPath(points: readonly DiagramPoint[], radius: number): DiagramPath {
  if (radius <= 0 || points.length < 3) {
    return diagramPolylinePath(points);
  }
  const segments: DiagramPathSegment[] = [];
  const line = (from: DiagramPoint, to: DiagramPoint) => {
    if (from.x !== to.x || from.y !== to.y) {
      segments.push({ kind: 'line', from, to });
    }
  };
  const toward = (from: DiagramPoint, to: DiagramPoint, distance: number): DiagramPoint => {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    return { x: from.x + ((to.x - from.x) / length) * distance, y: from.y + ((to.y - from.y) / length) * distance };
  };
  let current = points[0];
  for (let index = 1; index < points.length - 1; index += 1) {
    const corner = points[index];
    const before = points[index - 1];
    const after = points[index + 1];
    const cross = (corner.x - before.x) * (after.y - corner.y) - (corner.y - before.y) * (after.x - corner.x);
    const reach = Math.min(radius, Math.hypot(corner.x - before.x, corner.y - before.y) / 2, Math.hypot(after.x - corner.x, after.y - corner.y) / 2);
    if (Math.abs(cross) < 1e-9 || reach < 0.5) {
      line(current, corner);
      current = corner;
      continue;
    }
    const start = toward(corner, before, reach);
    const end = toward(corner, after, reach);
    line(current, start);
    segments.push({
      kind: 'cubic',
      from: start,
      control1: { x: start.x + ((corner.x - start.x) * 2) / 3, y: start.y + ((corner.y - start.y) * 2) / 3 },
      control2: { x: end.x + ((corner.x - end.x) * 2) / 3, y: end.y + ((corner.y - end.y) * 2) / 3 },
      to: end,
    });
    current = end;
  }
  line(current, points[points.length - 1]);
  return { segments };
}
