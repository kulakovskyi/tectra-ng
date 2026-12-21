import type { DiagramDecorator, DiagramLabel, DiagramMidpointAdornment, DiagramPoint } from './model.types';
import { type DiagramPath, locateDiagramPath } from './path';

/** How a piece of a marker is painted: in the connector colour, outlined only, or outlined over the surface colour. */
export type DiagramMarkerPaint = 'fill' | 'stroke' | 'surface';

/** One piece of a marker as SVG path data in world units. */
export interface DiagramMarkerPart {
  /** SVG path data. */
  readonly d: string;
  /** How it is painted. */
  readonly paint: DiagramMarkerPaint;
}

/** A label placed on a connector path. */
export interface DiagramLabelPlacement {
  /** World point of the label anchor. */
  readonly point: DiagramPoint;
  /** Rotation of the label in degrees. */
  readonly angle: number;
}

function n(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

function at(origin: DiagramPoint, back: DiagramPoint, side: DiagramPoint, along: number, across: number): DiagramPoint {
  return { x: origin.x + back.x * along + side.x * across, y: origin.y + back.y * along + side.y * across };
}

function polygon(points: readonly DiagramPoint[], closed: boolean): string {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${n(point.x)} ${n(point.y)}`).join(' ') + (closed ? ' Z' : '');
}

function circle(centre: DiagramPoint, radius: number): string {
  return `M ${n(centre.x - radius)} ${n(centre.y)} A ${n(radius)} ${n(radius)} 0 1 0 ${n(centre.x + radius)} ${n(centre.y)} A ${n(radius)} ${n(radius)} 0 1 0 ${n(centre.x - radius)} ${n(centre.y)} Z`;
}

/**
 * The pieces of an end marker. `tip` is the end of the path; `direction` is the unit direction leaving the path there
 * (`diagramPathEndTangent`). Sizes are world units, so markers scale with the zoom like the stroke.
 */
export function diagramMarkerParts(decorator: DiagramDecorator, tip: DiagramPoint, direction: DiagramPoint): DiagramMarkerPart[] {
  const size = decorator.size;
  const back = { x: -direction.x, y: -direction.y };
  const side = { x: -direction.y, y: direction.x };
  const p = (along: number, across: number) => at(tip, back, side, along * size, across * size);
  const bar = (along: number): DiagramMarkerPart => ({ d: polygon([p(along, -0.5), p(along, 0.5)], false), paint: 'stroke' });
  switch (decorator.kind) {
    case 'arrow':
      return [{ d: polygon([tip, p(1, -0.5), p(1, 0.5)], true), paint: 'fill' }];
    case 'open-arrow':
      return [{ d: polygon([p(1, -0.5), tip, p(1, 0.5)], false), paint: 'stroke' }];
    case 'hollow-triangle':
      return [{ d: polygon([tip, p(1, -0.5), p(1, 0.5)], true), paint: 'surface' }];
    case 'diamond':
    case 'open-diamond':
    case 'hollow-diamond':
      return [
        {
          d: polygon([tip, p(0.5, -0.33), p(1, 0), p(0.5, 0.33)], true),
          paint: decorator.kind === 'diamond' ? 'fill' : decorator.kind === 'open-diamond' ? 'stroke' : 'surface',
        },
      ];
    case 'circle':
    case 'open-circle':
      return [{ d: circle(p(0.5, 0), size / 2), paint: decorator.kind === 'circle' ? 'fill' : 'stroke' }];
    case 'slash':
      return [{ d: polygon([p(0.25, 0.5), p(0.75, -0.5)], false), paint: 'stroke' }];
    case 'crow-foot': {
      const cardinality = decorator.cardinality ?? '1..1';
      const parts: DiagramMarkerPart[] = [];
      if (cardinality.endsWith('many')) {
        parts.push({ d: polygon([p(0, -0.5), p(1, 0), p(0, 0.5)], false), paint: 'stroke' }, { d: polygon([p(0, 0), p(1, 0)], false), paint: 'stroke' });
      } else {
        parts.push(bar(0.35));
      }
      if (cardinality.startsWith('0')) {
        parts.push({ d: circle(p(1.35, 0), size * 0.25), paint: 'surface' });
      } else {
        parts.push(bar(cardinality === '1..1' ? 0.7 : 1.2));
      }
      return parts;
    }
  }
}

/** The outline and strokes of a midpoint adornment, placed at the middle of the path length and kept upright. */
export function diagramAdornmentPaths(path: DiagramPath, adornment: DiagramMidpointAdornment): { readonly outline: string; readonly strokes: readonly string[] } {
  const { point: middle, tangent } = locateDiagramPath(path, 0.5);
  const [along, across] = adornment.align === 'path' ? [tangent, { x: -tangent.y, y: tangent.x }] : [{ x: 1, y: 0 }, { x: 0, y: 1 }];
  const move = (points: readonly DiagramPoint[]) => points.map((point) => ({ x: middle.x + along.x * point.x + across.x * point.y, y: middle.y + along.y * point.x + across.y * point.y }));
  return {
    outline: polygon(move(adornment.outline), true),
    strokes: (adornment.strokes ?? []).map((stroke) => polygon(move(stroke), false)),
  };
}

/**
 * Where a connector label sits: at `path.fraction` of the length, moved by `offset` along the normal and
 * `tangentOffset` along the path, plus its own `position`. `rotate` turns it with the path; `upright` flips text
 * that would read upside down.
 */
export function diagramLabelPlacement(path: DiagramPath, label: DiagramLabel): DiagramLabelPlacement {
  const placement = label.path ?? { fraction: 0.5 };
  const location = locateDiagramPath(path, placement.fraction);
  const tangent = location.tangent;
  const normal = { x: -tangent.y, y: tangent.x };
  const offset = placement.offset ?? 0;
  const along = placement.tangentOffset ?? 0;
  const point = {
    x: location.point.x + normal.x * offset + tangent.x * along + label.position.x,
    y: location.point.y + normal.y * offset + tangent.y * along + label.position.y,
  };
  const own = label.rotation ?? 0;
  const rotate = placement.rotate ?? 'none';
  if (rotate === 'none') {
    return { point, angle: own };
  }
  let angle = (Math.atan2(tangent.y, tangent.x) * 180) / Math.PI;
  if (rotate === 'upright' && (angle > 90 || angle <= -90)) {
    angle += angle > 0 ? -180 : 180;
  }
  return { point, angle: angle + own };
}
