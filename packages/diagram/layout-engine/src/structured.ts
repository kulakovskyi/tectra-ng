import type { DiagramLayoutInput, DiagramLayoutProgress, DiagramLayoutProvider, DiagramLayoutResult, DiagramLayoutUnit, DiagramStructuredOptions } from './layout.types';
import { ALL_DIRECTIONS, layeredCentres } from './layered';
import { type Centre, type Settings, checkOptions, checkSize, crossSize, everyUnitOnce, fail, finish, mainSize, placeCentres, run, unitMap } from './support';

const LIST_LIMIT = 2_000;

function integer(value: unknown, low: number, high: number, name: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < low || value > high) {
    fail('invalid-input', `${name} must be an integer from ${low} to ${high.toLocaleString('en-US')}.`);
  }
  return value;
}

function cell(units: ReadonlyMap<string, DiagramLayoutUnit>, settings: Settings): { cross: number; main: number } {
  let cross = 0;
  let main = 0;
  for (const unit of units.values()) {
    cross = Math.max(cross, crossSize(unit, settings.direction));
    main = Math.max(main, mainSize(unit, settings.direction));
  }
  return { cross, main };
}

function grid(input: DiagramLayoutInput, options: Extract<DiagramStructuredOptions, { kind: 'grid' }>, settings: Settings, units: ReadonlyMap<string, DiagramLayoutUnit>): Map<string, Centre> {
  const rows = integer(options.rows, 1, LIST_LIMIT, 'structured.rows');
  const columns = integer(options.columns, 1, LIST_LIMIT, 'structured.columns');
  if (options.slots.length > LIST_LIMIT) {
    fail('budget', 'structured.slots takes at most 2,000 entries.');
  }
  everyUnitOnce(
    options.slots.map((slot) => slot.id),
    input,
    'structured.slots',
  );
  const size = cell(units, settings);
  const taken = new Set<string>();
  const centres = new Map<string, Centre>();
  for (const slot of options.slots) {
    integer(slot.row, 0, rows - 1, `The row of ${slot.id}`);
    integer(slot.column, 0, columns - 1, `The column of ${slot.id}`);
    const key = `${slot.row}:${slot.column}`;
    if (taken.has(key)) {
      fail('invalid-input', `Two nodes share row ${slot.row}, column ${slot.column}.`, [slot.id]);
    }
    taken.add(key);
    centres.set(slot.id, { cross: slot.column * (size.cross + settings.nodeGap) + size.cross / 2, main: slot.row * (size.main + settings.rankGap) + size.main / 2 });
  }
  return centres;
}

function timeline(input: DiagramLayoutInput, options: Extract<DiagramStructuredOptions, { kind: 'timeline' }>, settings: Settings, units: ReadonlyMap<string, DiagramLayoutUnit>): Map<string, Centre> {
  if (!Number.isFinite(options.origin)) {
    fail('invalid-input', 'structured.origin must be a finite number.');
  }
  if (!Number.isFinite(options.scale) || options.scale <= 0 || options.scale > 1_000_000) {
    fail('invalid-input', 'structured.scale must be above 0 and at most 1,000,000.');
  }
  if (options.events.length > LIST_LIMIT) {
    fail('budget', 'structured.events takes at most 2,000 entries.');
  }
  everyUnitOnce(
    options.events.map((event) => event.id),
    input,
    'structured.events',
  );
  const lanes = new Map<number, { id: string; time: number }[]>();
  for (const event of options.events) {
    if (!Number.isFinite(event.time)) {
      fail('invalid-input', `The time of ${event.id} must be a finite number.`, [event.id]);
    }
    integer(event.lane, 0, 1_999, `The lane of ${event.id}`);
    const list = lanes.get(event.lane) ?? [];
    list.push(event);
    lanes.set(event.lane, list);
  }
  const fallback = cell(units, settings).cross;
  const centres = new Map<string, Centre>();
  let offset = 0;
  const last = Math.max(...lanes.keys());
  for (let lane = 0; lane <= last; lane += 1) {
    const list = (lanes.get(lane) ?? []).sort((left, right) => left.time - right.time || (left.id < right.id ? -1 : 1));
    const tracks: number[] = [];
    const placed: { id: string; track: number; main: number }[] = [];
    let thickness = 0;
    for (const event of list) {
      const unit = units.get(event.id) as DiagramLayoutUnit;
      const main = (event.time - options.origin) * options.scale;
      const half = mainSize(unit, settings.direction) / 2;
      let track = tracks.findIndex((end) => end <= main - half);
      if (track < 0) {
        track = tracks.length;
        tracks.push(0);
      }
      tracks[track] = main + half + settings.nodeGap;
      thickness = Math.max(thickness, crossSize(unit, settings.direction));
      placed.push({ id: event.id, track, main });
    }
    const size = list.length > 0 ? thickness : fallback;
    for (const entry of placed) {
      centres.set(entry.id, { cross: offset + entry.track * (size + settings.nodeGap) + size / 2, main: entry.main });
    }
    offset += Math.max(1, tracks.length) * (size + settings.nodeGap) + settings.nodeGap;
  }
  return centres;
}

function serpentine(input: DiagramLayoutInput, options: Extract<DiagramStructuredOptions, { kind: 'serpentine' }>, settings: Settings, units: ReadonlyMap<string, DiagramLayoutUnit>): Map<string, Centre> {
  const wrap = integer(options.wrap, 1, LIST_LIMIT, 'structured.wrap');
  if (options.order.length > LIST_LIMIT) {
    fail('budget', 'structured.order takes at most 2,000 entries.');
  }
  everyUnitOnce(options.order, input, 'structured.order');
  const size = cell(units, settings);
  const centres = new Map<string, Centre>();
  options.order.forEach((id, index) => {
    const row = Math.floor(index / wrap);
    const column = row % 2 === 0 ? index % wrap : wrap - 1 - (index % wrap);
    centres.set(id, { cross: column * (size.cross + settings.nodeGap) + size.cross / 2, main: row * (size.main + settings.rankGap) + size.main / 2 });
  });
  return centres;
}

function* neural(input: DiagramLayoutInput, options: Extract<DiagramStructuredOptions, { kind: 'neural' }>, settings: Settings, units: ReadonlyMap<string, DiagramLayoutUnit>): Generator<DiagramLayoutProgress, Map<string, Centre>, void> {
  if (options.layers.length > LIST_LIMIT) {
    fail('budget', 'structured.layers takes at most 2,000 layers.');
  }
  if (options.recurrent !== undefined && options.recurrent !== 'allow' && options.recurrent !== 'reject') {
    fail('invalid-input', 'structured.recurrent must be allow or reject.');
  }
  everyUnitOnce(options.layers.flat(), input, 'structured.layers');
  const ranks = new Map<string, number>();
  options.layers.forEach((layer, index) => layer.forEach((id) => ranks.set(id, index)));
  if (options.recurrent === 'reject') {
    const backward = input.edges.filter((edge) => (ranks.get(edge.source) as number) >= (ranks.get(edge.target) as number));
    if (backward.length > 0) {
      fail('constraint', `${backward.length} connector${backward.length === 1 ? ' goes' : 's go'} back or stay${backward.length === 1 ? 's' : ''} in a layer.`, backward.map((edge) => edge.id));
    }
  }
  const outcome = yield* layeredCentres({ ids: input.units.map((unit) => unit.id), edges: input.edges, units, settings: { ...settings, incremental: false }, ranks });
  const byLayer = new Map<number, string[]>();
  for (const [id, rank] of ranks) {
    const list = byLayer.get(rank) ?? [];
    list.push(id);
    byLayer.set(rank, list);
  }
  for (const list of byLayer.values()) {
    const low = Math.min(...list.map((id) => (outcome.centres.get(id) as Centre).cross - crossSize(units.get(id) as DiagramLayoutUnit, settings.direction) / 2));
    const high = Math.max(...list.map((id) => (outcome.centres.get(id) as Centre).cross + crossSize(units.get(id) as DiagramLayoutUnit, settings.direction) / 2));
    for (const id of list) {
      const centre = outcome.centres.get(id) as Centre;
      outcome.centres.set(id, { cross: centre.cross - (low + high) / 2, main: centre.main });
    }
  }
  return outcome.centres;
}

function* structured(input: DiagramLayoutInput): Generator<DiagramLayoutProgress, DiagramLayoutResult, void> {
  const options = input.options.structured;
  if (!options) {
    fail('invalid-input', 'The structured layout needs structured options.');
  }
  const settings = checkOptions(structuredDiagramLayout, input.options, ['componentGap', 'incremental', ...(options.kind === 'timeline' ? (['rankGap'] as const) : [])]);
  checkSize(structuredDiagramLayout, input);
  const units = unitMap(input);
  let centres: Map<string, Centre>;
  switch (options.kind) {
    case 'grid':
      centres = grid(input, options, settings, units);
      break;
    case 'timeline':
      centres = timeline(input, options, settings, units);
      break;
    case 'serpentine':
      centres = serpentine(input, options, settings, units);
      break;
    case 'neural':
      centres = yield* neural(input, options, settings, units);
      break;
    default:
      fail('unsupported', `The structured layout has no ${(options as { kind: string }).kind} kind.`);
  }
  yield { phase: 'coordinates', completed: 1, total: 1 };
  return finish(input, placeCentres(units, centres, settings.direction));
}

/** Structured layouts: `grid`, `timeline`, `serpentine` and `neural`, chosen by `structured.kind`. */
export const structuredDiagramLayout: DiagramLayoutProvider = {
  id: 'structured',
  capabilities: { directions: ALL_DIRECTIONS, cycles: true, disconnected: true, compounds: 'rigid-scoped', measuredBodies: true, portsAndLabels: false, pinned: true, incremental: false, maxUnits: 2_000, maxEdges: 10_000 },
  optionKeys: ['structured'],
  create: (input) => run(input, () => structured(input)),
};
