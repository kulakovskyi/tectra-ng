import { inflateDiagramBounds } from './geometry';
import type { DiagramBounds, DiagramPoint } from './model.types';
import type { DiagramSceneNode } from './scene';
import type { DiagramSceneCache } from './scene-cache';

/** Canvas aids of a session: grid, rulers and snapping. Never saved, never in the history. */
export interface DiagramAidOptions {
  /** Draws the grid. */
  readonly grid?: boolean;
  /** Draws rulers. */
  readonly rulers?: boolean;
  /** Snaps pointer edits; off by default. */
  readonly snap?: boolean;
  /** Grid step in world units, 20 by default. */
  readonly gridSize?: number;
  /** Snap distance in CSS pixels, 6 by default. */
  readonly tolerance?: number;
  /** Snaps to the edges and centres of other nodes (on by default). */
  readonly geometry?: boolean;
  /** Snaps to ports of other nodes (on by default). */
  readonly ports?: boolean;
  /** Most nodes looked at for a snap, 128 by default (up to 512). */
  readonly maxCandidates?: number;
}

/** A transient alignment line shown while snapping. */
export interface DiagramGuide {
  /** `x` is a vertical line at `position`, `y` a horizontal one. */
  readonly axis: 'x' | 'y';
  /** World coordinate of the line. */
  readonly position: number;
  /** Start of the line along the other axis. */
  readonly from: number;
  /** End of the line along the other axis. */
  readonly to: number;
  /** What it snapped to. */
  readonly kind: 'geometry' | 'port';
}

/** A snapped correction: add `dx` / `dy` to the raw position. */
export interface DiagramSnap {
  /** Horizontal correction in world units. */
  readonly dx: number;
  /** Vertical correction in world units. */
  readonly dy: number;
  /** Lines to show. */
  readonly guides: readonly DiagramGuide[];
}

interface Line {
  readonly position: number;
  readonly from: number;
  readonly to: number;
  readonly kind: 'geometry' | 'port';
}

/** Filled-in aid options. */
export function normalizeDiagramAids(options: DiagramAidOptions = {}): Required<DiagramAidOptions> {
  const gridSize = options.gridSize !== undefined && Number.isFinite(options.gridSize) && options.gridSize > 0 ? options.gridSize : 20;
  const tolerance = options.tolerance !== undefined && Number.isFinite(options.tolerance) && options.tolerance >= 0 ? options.tolerance : 6;
  const maxCandidates = Math.min(512, Math.max(1, Math.floor(options.maxCandidates !== undefined && Number.isFinite(options.maxCandidates) ? options.maxCandidates : 128)));
  return {
    grid: options.grid ?? false,
    rulers: options.rulers ?? false,
    snap: options.snap ?? false,
    gridSize,
    tolerance,
    geometry: options.geometry ?? true,
    ports: options.ports ?? true,
    maxCandidates,
  };
}

function lines(cache: DiagramSceneCache, around: DiagramBounds, exclude: ReadonlySet<string>, aids: Required<DiagramAidOptions>): { x: Line[]; y: Line[] } {
  const x: Line[] = [];
  const y: Line[] = [];
  const scene = cache.scene;
  const ids = cache.query(around).nodes.filter((id) => !exclude.has(id));
  const centre = { x: around.x + around.width / 2, y: around.y + around.height / 2 };
  const nearest = ids
    .map((id) => scene.nodes.get(id))
    .filter((node): node is DiagramSceneNode => !!node && !node.node.frame)
    .sort((left, right) => Math.hypot(left.worldBounds.x - centre.x, left.worldBounds.y - centre.y) - Math.hypot(right.worldBounds.x - centre.x, right.worldBounds.y - centre.y))
    .slice(0, aids.maxCandidates);
  for (const node of nearest) {
    const box = node.worldBounds;
    if (aids.geometry) {
      for (const position of [box.x, box.x + box.width / 2, box.x + box.width]) {
        x.push({ position, from: box.y, to: box.y + box.height, kind: 'geometry' });
      }
      for (const position of [box.y, box.y + box.height / 2, box.y + box.height]) {
        y.push({ position, from: box.x, to: box.x + box.width, kind: 'geometry' });
      }
    }
    if (aids.ports) {
      for (const port of node.ports) {
        x.push({ position: port.world.x, from: port.world.y, to: port.world.y, kind: 'port' });
        y.push({ position: port.world.y, from: port.world.x, to: port.world.x, kind: 'port' });
      }
    }
  }
  return { x, y };
}

function best(values: readonly number[], candidates: readonly Line[], tolerance: number): { delta: number; line: Line; value: number } | null {
  let found: { delta: number; line: Line; value: number } | null = null;
  for (const value of values) {
    for (const line of candidates) {
      const delta = line.position - value;
      if (Math.abs(delta) <= tolerance && (!found || Math.abs(delta) < Math.abs(found.delta))) {
        found = { delta, line, value };
      }
    }
  }
  return found;
}

/**
 * Snaps a moving box (world units) to the edges and centres of nearby nodes, their ports, or the grid. `zoom` turns
 * the pixel tolerance into world units. Without `snap` nothing changes.
 */
export function snapDiagramBox(cache: DiagramSceneCache, box: DiagramBounds, exclude: ReadonlySet<string>, options: DiagramAidOptions, zoom: number): DiagramSnap {
  const aids = normalizeDiagramAids(options);
  if (!aids.snap) {
    return { dx: 0, dy: 0, guides: [] };
  }
  const tolerance = aids.tolerance / Math.max(zoom, 1e-6);
  const found = lines(cache, inflateDiagramBounds(box, 400 / Math.max(zoom, 1e-6)), exclude, aids);
  const snapX = best([box.x, box.x + box.width / 2, box.x + box.width], found.x, tolerance);
  const snapY = best([box.y, box.y + box.height / 2, box.y + box.height], found.y, tolerance);
  const grid = (value: number) => Math.round(value / aids.gridSize) * aids.gridSize - value;
  const dx = snapX ? snapX.delta : grid(box.x);
  const dy = snapY ? snapY.delta : grid(box.y);
  const guides: DiagramGuide[] = [];
  if (snapX) {
    guides.push({ axis: 'x', position: snapX.line.position, from: Math.min(snapX.line.from, box.y + dy), to: Math.max(snapX.line.to, box.y + dy + box.height), kind: snapX.line.kind });
  }
  if (snapY) {
    guides.push({ axis: 'y', position: snapY.line.position, from: Math.min(snapY.line.from, box.x + dx), to: Math.max(snapY.line.to, box.x + dx + box.width), kind: snapY.line.kind });
  }
  return { dx, dy, guides };
}

/** Snaps one world point (a resize corner, a drawing end) the same way as `snapDiagramBox`. */
export function snapDiagramPoint(cache: DiagramSceneCache, point: DiagramPoint, exclude: ReadonlySet<string>, options: DiagramAidOptions, zoom: number): DiagramSnap {
  return snapDiagramBox(cache, { x: point.x, y: point.y, width: 0, height: 0 }, exclude, options, zoom);
}
