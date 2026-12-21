import type { DiagramBounds } from '@tectra-ng/diagram/model';
import type {
  DiagramLayoutDiagnostic,
  DiagramLayoutDiagnosticCode,
  DiagramLayoutDirection,
  DiagramLayoutInput,
  DiagramLayoutOptions,
  DiagramLayoutProgress,
  DiagramLayoutProvider,
  DiagramLayoutResult,
  DiagramLayoutUnit,
} from './layout.types';

export const LAYOUT_COORDINATE_LIMIT = 1e9;

export class LayoutError extends Error {
  constructor(
    readonly code: DiagramLayoutDiagnosticCode,
    message: string,
    readonly ids?: readonly string[],
  ) {
    super(message);
    this.name = code;
  }
}

export function layoutDiagnostic(code: DiagramLayoutDiagnosticCode, message: string, ids?: readonly string[]): DiagramLayoutDiagnostic {
  return ids && ids.length > 0 ? { code, message, ids } : { code, message };
}

export function fail(code: DiagramLayoutDiagnosticCode, message: string, ids?: readonly string[]): never {
  throw new LayoutError(code, message, ids);
}

export interface Settings {
  readonly direction: DiagramLayoutDirection;
  readonly rankGap: number;
  readonly nodeGap: number;
  readonly componentGap: number;
  readonly incremental: boolean;
}

const SHARED_KEYS: readonly (keyof DiagramLayoutOptions)[] = ['direction', 'rankGap', 'nodeGap', 'componentGap', 'incremental', 'pinnedIds', 'parentId'];

function gap(value: number | undefined, fallback: number, name: string): number {
  if (value === undefined) {
    return fallback;
  }
  if (!Number.isFinite(value) || value < 0 || value > 100_000) {
    fail('invalid-input', `${name} must be a number from 0 to 100,000.`);
  }
  return value;
}

export function checkOptions(provider: DiagramLayoutProvider, options: DiagramLayoutOptions, rejected: readonly (keyof DiagramLayoutOptions)[] = []): Settings {
  const allowed = new Set<string>([...SHARED_KEYS, ...provider.optionKeys]);
  for (const key of Object.keys(options) as (keyof DiagramLayoutOptions)[]) {
    if (options[key] === undefined) {
      continue;
    }
    if (!allowed.has(key) || rejected.includes(key)) {
      fail('unsupported', `The ${provider.id} layout does not take the ${key} option.`);
    }
  }
  const direction = options.direction ?? (provider.capabilities.directions.includes('down') ? 'down' : provider.capabilities.directions[0]);
  if (!provider.capabilities.directions.includes(direction)) {
    fail('unsupported', `The ${provider.id} layout does not take the ${direction} direction.`);
  }
  if (options.incremental && !provider.capabilities.incremental) {
    fail('unsupported', `The ${provider.id} layout does not take incremental runs.`);
  }
  return {
    direction,
    rankGap: gap(options.rankGap, 64, 'rankGap'),
    nodeGap: gap(options.nodeGap, 32, 'nodeGap'),
    componentGap: gap(options.componentGap, 96, 'componentGap'),
    incremental: options.incremental === true,
  };
}

export function checkSize(provider: DiagramLayoutProvider, input: DiagramLayoutInput): void {
  if (input.units.length > provider.capabilities.maxUnits || input.edges.length > provider.capabilities.maxEdges) {
    fail('budget', `The ${provider.id} layout takes at most ${provider.capabilities.maxUnits.toLocaleString('en-US')} nodes and ${provider.capabilities.maxEdges.toLocaleString('en-US')} connectors.`);
  }
}

export function vertical(direction: DiagramLayoutDirection): boolean {
  return direction === 'down' || direction === 'up';
}

export function crossSize(unit: DiagramLayoutUnit, direction: DiagramLayoutDirection): number {
  return vertical(direction) ? unit.footprint.width : unit.footprint.height;
}

export function mainSize(unit: DiagramLayoutUnit, direction: DiagramLayoutDirection): number {
  return vertical(direction) ? unit.footprint.height : unit.footprint.width;
}

export function crossStart(unit: DiagramLayoutUnit, direction: DiagramLayoutDirection): number {
  return vertical(direction) ? unit.footprint.x : unit.footprint.y;
}

export function mainStart(unit: DiagramLayoutUnit, direction: DiagramLayoutDirection): number {
  const box = unit.footprint;
  switch (direction) {
    case 'down':
      return box.y;
    case 'up':
      return -(box.y + box.height);
    case 'right':
      return box.x;
    default:
      return -(box.x + box.width);
  }
}

export interface Centre {
  readonly cross: number;
  readonly main: number;
}

export function placeCentres(units: ReadonlyMap<string, DiagramLayoutUnit>, centres: ReadonlyMap<string, Centre>, direction: DiagramLayoutDirection): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  for (const [id, centre] of centres) {
    const unit = units.get(id) as DiagramLayoutUnit;
    const cx = vertical(direction) ? centre.cross : direction === 'right' ? centre.main : -centre.main;
    const cy = vertical(direction) ? (direction === 'down' ? centre.main : -centre.main) : centre.cross;
    positions.set(id, { x: cx - unit.footprint.width / 2, y: cy - unit.footprint.height / 2 });
  }
  return positions;
}

export function unitMap(input: DiagramLayoutInput): Map<string, DiagramLayoutUnit> {
  return new Map(input.units.map((unit) => [unit.id, unit]));
}

export function components(ids: readonly string[], links: readonly (readonly [string, string])[]): string[][] {
  const parent = new Map(ids.map((id) => [id, id]));
  const find = (id: string): string => {
    let root = id;
    while (parent.get(root) !== root) {
      root = parent.get(root) as string;
    }
    let current = id;
    while (current !== root) {
      const next = parent.get(current) as string;
      parent.set(current, root);
      current = next;
    }
    return root;
  };
  for (const [left, right] of links) {
    const a = find(left);
    const b = find(right);
    if (a !== b) {
      parent.set(b, a);
    }
  }
  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const root = find(id);
    const group = groups.get(root);
    if (group) {
      group.push(id);
    } else {
      groups.set(root, [id]);
    }
  }
  return [...groups.values()];
}

export interface Extent {
  readonly crossMin: number;
  readonly crossMax: number;
  readonly mainMin: number;
  readonly mainMax: number;
}

export function extentOf(ids: readonly string[], centres: ReadonlyMap<string, Centre>, units: ReadonlyMap<string, DiagramLayoutUnit>, direction: DiagramLayoutDirection): Extent {
  let crossMin = Infinity;
  let crossMax = -Infinity;
  let mainMin = Infinity;
  let mainMax = -Infinity;
  for (const id of ids) {
    const centre = centres.get(id) as Centre;
    const unit = units.get(id) as DiagramLayoutUnit;
    const halfCross = crossSize(unit, direction) / 2;
    const halfMain = mainSize(unit, direction) / 2;
    crossMin = Math.min(crossMin, centre.cross - halfCross);
    crossMax = Math.max(crossMax, centre.cross + halfCross);
    mainMin = Math.min(mainMin, centre.main - halfMain);
    mainMax = Math.max(mainMax, centre.main + halfMain);
  }
  return { crossMin, crossMax, mainMin, mainMax };
}

export function packComponents(groups: readonly (readonly string[])[], centres: Map<string, Centre>, units: ReadonlyMap<string, DiagramLayoutUnit>, direction: DiagramLayoutDirection, componentGap: number): void {
  if (groups.length < 2) {
    return;
  }
  const extents = groups.map((group) => extentOf(group, centres, units, direction));
  const area = extents.reduce((sum, extent) => sum + (extent.crossMax - extent.crossMin + componentGap) * (extent.mainMax - extent.mainMin + componentGap), 0);
  const widest = Math.max(...extents.map((extent) => extent.crossMax - extent.crossMin));
  const limit = Math.max(widest, Math.sqrt(area) * 1.6);
  let cross = 0;
  let main = 0;
  let shelf = 0;
  groups.forEach((group, index) => {
    const extent = extents[index];
    const width = extent.crossMax - extent.crossMin;
    if (cross > 0 && cross + width > limit) {
      cross = 0;
      main += shelf + componentGap;
      shelf = 0;
    }
    const dx = cross - extent.crossMin;
    const dy = main - extent.mainMin;
    for (const id of group) {
      const centre = centres.get(id) as Centre;
      centres.set(id, { cross: centre.cross + dx, main: centre.main + dy });
    }
    cross += width + componentGap;
    shelf = Math.max(shelf, extent.mainMax - extent.mainMin);
  });
}

function boxOf(unit: DiagramLayoutUnit, position: { x: number; y: number }): DiagramBounds {
  return { x: position.x, y: position.y, width: unit.footprint.width, height: unit.footprint.height };
}

export function firstOverlap(units: readonly DiagramLayoutUnit[], positions: ReadonlyMap<string, { x: number; y: number }>): readonly [string, string] | null {
  const boxes = units.map((unit) => ({ id: unit.id, box: boxOf(unit, positions.get(unit.id) ?? unit.footprint) })).sort((left, right) => left.box.x - right.box.x);
  const active: { id: string; box: DiagramBounds }[] = [];
  for (const entry of boxes) {
    for (let index = active.length - 1; index >= 0; index -= 1) {
      if (active[index].box.x + active[index].box.width <= entry.box.x + 1e-6) {
        active.splice(index, 1);
      }
    }
    for (const other of active) {
      if (other.box.y < entry.box.y + entry.box.height - 1e-6 && entry.box.y < other.box.y + other.box.height - 1e-6 && entry.box.width > 0 && entry.box.height > 0 && other.box.width > 0 && other.box.height > 0) {
        return [other.id, entry.id];
      }
    }
    active.push(entry);
  }
  return null;
}

function bboxOf(ids: readonly string[], units: ReadonlyMap<string, DiagramLayoutUnit>, positions: ReadonlyMap<string, { x: number; y: number }>, original: boolean): DiagramBounds {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const id of ids) {
    const unit = units.get(id) as DiagramLayoutUnit;
    const at = original ? unit.footprint : (positions.get(id) as { x: number; y: number });
    left = Math.min(left, at.x);
    top = Math.min(top, at.y);
    right = Math.max(right, at.x + unit.footprint.width);
    bottom = Math.max(bottom, at.y + unit.footprint.height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function shift(ids: readonly string[], positions: Map<string, { x: number; y: number }>, dx: number, dy: number): void {
  for (const id of ids) {
    const at = positions.get(id) as { x: number; y: number };
    positions.set(id, { x: at.x + dx, y: at.y + dy });
  }
}

export interface FinishOptions {
  readonly groups?: readonly (readonly string[])[];
  readonly reversedEdges?: readonly string[];
  readonly allowOverlap?: boolean;
  readonly componentGap?: number;
}

export function finish(input: DiagramLayoutInput, raw: ReadonlyMap<string, { x: number; y: number }>, options: FinishOptions = {}): DiagramLayoutResult {
  const units = unitMap(input);
  const positions = new Map(raw);
  for (const unit of input.units) {
    const at = positions.get(unit.id);
    if (!at || !Number.isFinite(at.x) || !Number.isFinite(at.y)) {
      fail('execution', 'The layout did not place every node.', [unit.id]);
    }
  }
  const groups = options.groups ?? [input.units.map((unit) => unit.id)];
  const free: string[] = [];
  const anchored: string[] = [];
  for (const group of groups) {
    const pins = group.filter((id) => (units.get(id) as DiagramLayoutUnit).fixed);
    if (pins.length === 0) {
      free.push(...group);
      continue;
    }
    const first = units.get(pins[0]) as DiagramLayoutUnit;
    const at = positions.get(pins[0]) as { x: number; y: number };
    const dx = first.footprint.x - at.x;
    const dy = first.footprint.y - at.y;
    for (const id of pins.slice(1)) {
      const unit = units.get(id) as DiagramLayoutUnit;
      const point = positions.get(id) as { x: number; y: number };
      if (Math.abs(unit.footprint.x - point.x - dx) > 0.5 || Math.abs(unit.footprint.y - point.y - dy) > 0.5) {
        fail('constraint', 'The pinned nodes cannot all keep their place in this arrangement.', [pins[0], id]);
      }
    }
    shift(group, positions, dx, dy);
    anchored.push(...group);
  }
  if (free.length > 0) {
    const target = input.container?.inner ?? bboxOf(input.units.map((unit) => unit.id), units, positions, true);
    const current = bboxOf(free, units, positions, false);
    shift(free, positions, target.x - current.x, target.y - current.y);
    if (anchored.length > 0 && !options.allowOverlap && firstOverlap(input.units, positions)) {
      const pinned = bboxOf(anchored, units, positions, false);
      const moved = bboxOf(free, units, positions, false);
      shift(free, positions, pinned.x + pinned.width + (options.componentGap ?? 96) - moved.x, pinned.y - moved.y);
    }
  }
  if (!options.allowOverlap) {
    const pair = firstOverlap(input.units, positions);
    if (pair) {
      fail('constraint', 'Two nodes would overlap; unpin one of them or change the gaps.', pair);
    }
  }
  const inner = input.container?.inner;
  if (inner) {
    for (const unit of input.units) {
      const at = positions.get(unit.id) as { x: number; y: number };
      if (at.x < inner.x - 0.5 || at.y < inner.y - 0.5 || at.x + unit.footprint.width > inner.x + inner.width + 0.5 || at.y + unit.footprint.height > inner.y + inner.height + 0.5) {
        fail('constraint', 'The arrangement does not fit in the container.', [input.container?.id as string, unit.id]);
      }
    }
  }
  for (const [id, at] of positions) {
    if (Math.abs(at.x) > LAYOUT_COORDINATE_LIMIT || Math.abs(at.y) > LAYOUT_COORDINATE_LIMIT) {
      fail('budget', 'The arrangement is too large.', [id]);
    }
  }
  return {
    version: 1,
    requestId: input.requestId,
    positions: input.units.map((unit) => ({ id: unit.id, ...(positions.get(unit.id) as { x: number; y: number }) })),
    diagnostics: [],
    ...(options.reversedEdges && options.reversedEdges.length > 0 ? { reversedEdges: options.reversedEdges } : {}),
  };
}

export function failed(input: DiagramLayoutInput, error: unknown): DiagramLayoutResult {
  const diagnostic = error instanceof LayoutError ? layoutDiagnostic(error.code, error.message, error.ids) : layoutDiagnostic('execution', error instanceof Error ? error.message : 'The layout failed.');
  return { version: 1, requestId: input.requestId, positions: [], diagnostics: [diagnostic] };
}

export function sortedBy<T>(list: readonly T[], key: (item: T) => number): T[] {
  return list
    .map((item, index) => ({ item, index, key: key(item) }))
    .sort((left, right) => left.key - right.key || left.index - right.index)
    .map((entry) => entry.item);
}

export function adjacency(input: DiagramLayoutInput): { outgoing: Map<string, string[]>; incoming: Map<string, string[]> } {
  const outgoing = new Map<string, string[]>(input.units.map((unit) => [unit.id, []]));
  const incoming = new Map<string, string[]>(input.units.map((unit) => [unit.id, []]));
  const seen = new Set<string>();
  for (const edge of input.edges) {
    const key = `${edge.source}\u0000${edge.target}`;
    if (edge.source === edge.target || seen.has(key)) {
      continue;
    }
    seen.add(key);
    outgoing.get(edge.source)?.push(edge.target);
    incoming.get(edge.target)?.push(edge.source);
  }
  return { outgoing, incoming };
}

export function idSet(list: readonly string[], input: DiagramLayoutInput, what: string): Set<string> {
  const units = new Set(input.units.map((unit) => unit.id));
  const set = new Set<string>();
  for (const id of list) {
    if (!units.has(id)) {
      fail('invalid-input', `${what} names ${id}, which is not a node of the arranged scope.`, [id]);
    }
    if (set.has(id)) {
      fail('invalid-input', `${what} names ${id} twice.`, [id]);
    }
    set.add(id);
  }
  return set;
}

export function everyUnitOnce(list: readonly string[], input: DiagramLayoutInput, what: string): void {
  const set = idSet(list, input, what);
  const missing = input.units.filter((unit) => !set.has(unit.id)).map((unit) => unit.id);
  if (missing.length > 0) {
    fail('invalid-input', `${what} misses ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? '…' : ''}.`, missing);
  }
}

export function* run(input: DiagramLayoutInput, body: () => Generator<DiagramLayoutProgress, DiagramLayoutResult, void>): Generator<DiagramLayoutProgress, DiagramLayoutResult, void> {
  try {
    return yield* body();
  } catch (error) {
    return failed(input, error);
  }
}
