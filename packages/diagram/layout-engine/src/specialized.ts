import type { DiagramBounds, DiagramPoint } from '@tectra-ng/diagram/model';
import type {
  DiagramFunnelGeometry,
  DiagramFunnelGeometryOptions,
  DiagramFunnelStage,
  DiagramLayoutInput,
  DiagramLayoutProgress,
  DiagramLayoutProvider,
  DiagramLayoutResult,
  DiagramLayoutUnit,
  DiagramSpecializedOptions,
} from './layout.types';
import { ALL_DIRECTIONS } from './layered';
import { type Centre, type Settings, checkOptions, checkSize, crossSize, everyUnitOnce, fail, finish, mainSize, placeCentres, run, unitMap } from './support';

const SPIRAL_BUDGET = 200_000;
const START_ANGLE = { down: Math.PI / 2, up: -Math.PI / 2, right: 0, left: Math.PI } as const;

function spiral(input: DiagramLayoutInput, options: Extract<DiagramSpecializedOptions, { kind: 'spiral' }>, settings: Settings, units: ReadonlyMap<string, DiagramLayoutUnit>): Map<string, Centre> {
  everyUnitOnce(options.order, input, 'specialized.order');
  const radius = (id: string) => {
    const unit = units.get(id) as DiagramLayoutUnit;
    return Math.hypot(unit.footprint.width, unit.footprint.height) / 2;
  };
  const largest = Math.max(...options.order.map(radius));
  const pitch = (largest * 2 + settings.nodeGap) / (2 * Math.PI);
  const sign = options.clockwise === false ? -1 : 1;
  const start = START_ANGLE[settings.direction];
  const placed: { id: string; x: number; y: number; width: number; height: number }[] = [];
  const centres = new Map<string, Centre>();
  let theta = 0;
  let steps = 0;
  for (const id of options.order) {
    const unit = units.get(id) as DiagramLayoutUnit;
    for (;;) {
      const distance = pitch * theta;
      const angle = start + sign * theta;
      const x = distance * Math.cos(angle);
      const y = distance * Math.sin(angle);
      let clear = true;
      for (let index = placed.length - 1; index >= 0 && clear; index -= 1) {
        const other = placed[index];
        clear = Math.abs(other.x - x) >= (other.width + unit.footprint.width) / 2 + settings.nodeGap || Math.abs(other.y - y) >= (other.height + unit.footprint.height) / 2 + settings.nodeGap;
      }
      if (clear) {
        placed.push({ id, x, y, width: unit.footprint.width, height: unit.footprint.height });
        centres.set(id, { cross: x, main: y });
        break;
      }
      steps += 1;
      if (steps > SPIRAL_BUDGET) {
        fail('budget', 'The spiral layout ran out of candidate places.', [id]);
      }
      theta += Math.min(0.25, (settings.nodeGap + 8) / Math.max(pitch * theta, 1));
    }
  }
  return centres;
}

function funnel(input: DiagramLayoutInput, options: Extract<DiagramSpecializedOptions, { kind: 'funnel' }>, settings: Settings, units: ReadonlyMap<string, DiagramLayoutUnit>): Map<string, Centre> {
  everyUnitOnce(options.order, input, 'specialized.order');
  const centres = new Map<string, Centre>();
  let main = 0;
  for (const id of options.order) {
    const unit = units.get(id) as DiagramLayoutUnit;
    const size = mainSize(unit, settings.direction);
    centres.set(id, { cross: 0, main: main + size / 2 });
    main += size + settings.rankGap;
  }
  return centres;
}

function fishbone(input: DiagramLayoutInput, options: Extract<DiagramSpecializedOptions, { kind: 'fishbone' }>, settings: Settings, units: ReadonlyMap<string, DiagramLayoutUnit>): Map<string, Centre> {
  if (options.branches.length > 128) {
    fail('budget', 'A fishbone takes at most 128 branches.');
  }
  for (const branch of options.branches) {
    if (branch.causes.length > 32) {
      fail('budget', `The branch ${branch.categoryId} has more than 32 causes.`, [branch.categoryId]);
    }
  }
  const roles = [options.tailId, options.effectId, ...options.branches.flatMap((branch) => [branch.junctionId, branch.categoryId, ...branch.causes.flatMap((cause) => [cause.id, cause.junctionId])])];
  everyUnitOnce(roles, input, 'The fishbone');
  const expected = new Set<string>();
  const spine = [options.tailId, ...options.branches.map((branch) => branch.junctionId), options.effectId];
  spine.slice(1).forEach((id, index) => expected.add(`${spine[index]}\u0000${id}`));
  for (const branch of options.branches) {
    const line = [branch.categoryId, ...branch.causes.map((cause) => cause.junctionId), branch.junctionId];
    line.slice(1).forEach((id, index) => expected.add(`${line[index]}\u0000${id}`));
    branch.causes.forEach((cause) => expected.add(`${cause.id}\u0000${cause.junctionId}`));
  }
  const actual = new Set<string>();
  for (const edge of input.edges) {
    const key = `${edge.source}\u0000${edge.target}`;
    if (!expected.has(key) || actual.has(key)) {
      fail('invalid-input', `The connector ${edge.id} is not part of the fishbone.`, [edge.id]);
    }
    actual.add(key);
  }
  const missing = [...expected].find((key) => !actual.has(key));
  if (missing) {
    fail('invalid-input', `The fishbone is missing the connector ${missing.replace('\u0000', ' → ')}.`, missing.split('\u0000'));
  }
  const cross = (id: string) => crossSize(units.get(id) as DiagramLayoutUnit, settings.direction);
  const main = (id: string) => mainSize(units.get(id) as DiagramLayoutUnit, settings.direction);
  const centres = new Map<string, Centre>();
  let at = main(options.tailId) / 2;
  centres.set(options.tailId, { cross: 0, main: 0 });
  options.branches.forEach((branch, index) => {
    const side = index % 2 === 0 ? -1 : 1;
    const rows = branch.causes.map((cause) => Math.max(cross(cause.id), cross(cause.junctionId)) + settings.nodeGap);
    const depth = rows.reduce((sum, row) => sum + row, 0) + cross(branch.junctionId) / 2 + settings.rankGap / 2 + cross(branch.categoryId) / 2;
    const reach = Math.max(main(branch.categoryId), ...branch.causes.map((cause) => main(cause.id) + main(cause.junctionId) + settings.nodeGap)) + settings.nodeGap;
    const junctionMain = at + settings.rankGap + reach + main(branch.junctionId) / 2;
    centres.set(branch.junctionId, { cross: 0, main: junctionMain });
    centres.set(branch.categoryId, { cross: side * depth, main: junctionMain - depth * 0.5 });
    let offset = cross(branch.junctionId) / 2 + settings.nodeGap / 2;
    branch.causes
      .map((cause, causeIndex) => ({ cause, row: rows[causeIndex] }))
      .reverse()
      .forEach(({ cause, row }) => {
        offset += row / 2;
        const junctionAt = junctionMain - offset * 0.5;
        centres.set(cause.junctionId, { cross: side * offset, main: junctionAt });
        centres.set(cause.id, { cross: side * offset, main: junctionAt - main(cause.junctionId) / 2 - settings.nodeGap - main(cause.id) / 2 });
        offset += row / 2;
      });
    at = junctionMain + main(branch.junctionId) / 2;
  });
  centres.set(options.effectId, { cross: 0, main: at + settings.rankGap + main(options.effectId) / 2 });
  return centres;
}

function* specialized(input: DiagramLayoutInput): Generator<DiagramLayoutProgress, DiagramLayoutResult, void> {
  const options = input.options.specialized;
  if (!options) {
    fail('invalid-input', 'The specialized layout needs specialized options.');
  }
  const settings = checkOptions(specializedDiagramLayout, input.options, ['componentGap', 'incremental', ...(options.kind === 'spiral' ? (['rankGap'] as const) : [])]);
  checkSize(specializedDiagramLayout, input);
  const units = unitMap(input);
  let centres: Map<string, Centre>;
  let direction = settings.direction;
  switch (options.kind) {
    case 'spiral':
      centres = spiral(input, options, settings, units);
      direction = 'down';
      break;
    case 'funnel':
      centres = funnel(input, options, settings, units);
      break;
    case 'fishbone':
      centres = fishbone(input, options, settings, units);
      break;
    default:
      fail('unsupported', `The specialized layout has no ${(options as { kind: string }).kind} kind.`);
  }
  yield { phase: 'coordinates', completed: 1, total: 1 };
  return finish(input, placeCentres(units, centres, direction));
}

/** Specialized layouts: `spiral`, `funnel` and `fishbone`, chosen by `specialized.kind`. */
export const specializedDiagramLayout: DiagramLayoutProvider = {
  id: 'specialized',
  capabilities: { directions: ALL_DIRECTIONS, cycles: true, disconnected: true, compounds: 'rigid-scoped', measuredBodies: true, portsAndLabels: false, pinned: true, incremental: false, maxUnits: 500, maxEdges: 2_000 },
  optionKeys: ['specialized'],
  create: (input) => run(input, () => specialized(input)),
};

/** Builds the stage outlines of a funnel: every stage narrows from its value to the next one. */
export function createDiagramFunnelGeometry(options: DiagramFunnelGeometryOptions): DiagramFunnelGeometry {
  const { stages, maxWidth, minWidth, stageHeight } = options;
  const gap = options.gap ?? 24;
  const padding = options.padding ?? 8;
  const direction = options.direction ?? 'down';
  if (stages.length < 1 || stages.length > 200) {
    return { ok: false, message: 'A funnel has 1 to 200 stages.' };
  }
  if (new Set(stages.map((stage) => stage.id)).size !== stages.length) {
    return { ok: false, message: 'Stage ids must be unique.' };
  }
  if (!(maxWidth > 0 && maxWidth <= 10_000 && minWidth > 0 && minWidth <= maxWidth && stageHeight > 0 && stageHeight <= 10_000)) {
    return { ok: false, message: 'maxWidth, minWidth and stageHeight must be positive, at most 10,000, and maxWidth at least minWidth.' };
  }
  if (!(gap >= 0 && gap <= 10_000 && padding >= 0)) {
    return { ok: false, message: 'gap must be from 0 to 10,000 and padding not negative.' };
  }
  if (!(stages[0].value > 0) || stages.some((stage, index) => !Number.isFinite(stage.value) || stage.value < 0 || (index > 0 && stage.value > stages[index - 1].value))) {
    return { ok: false, message: 'Values must be finite, not negative and never growing, the first above 0.' };
  }
  const width = (value: number) => minWidth + ((maxWidth - minWidth) * value) / stages[0].value;
  const vertical = direction === 'down' || direction === 'up';
  const result: DiagramFunnelStage[] = stages.map((stage, index) => {
    const entry = width(stage.value);
    const exit = index + 1 < stages.length ? width(stages[index + 1].value) : minWidth;
    const along = index * (stageHeight + gap);
    const inset = (maxWidth - entry) / 2;
    const narrow = (entry - exit) / 2;
    let polygon: DiagramPoint[] = [
      { x: inset, y: 0 },
      { x: inset + entry, y: 0 },
      { x: inset + entry - narrow, y: stageHeight },
      { x: inset + narrow, y: stageHeight },
    ];
    if (direction === 'up') {
      polygon = polygon.map((point) => ({ x: point.x, y: stageHeight - point.y }));
    }
    if (!vertical) {
      polygon = polygon.map((point) => ({ x: direction === 'right' ? point.y : stageHeight - point.y, y: point.x }));
    }
    const offset = direction === 'down' || direction === 'right' ? along : (stages.length - 1 - index) * (stageHeight + gap);
    const bounds: DiagramBounds = vertical ? { x: 0, y: offset, width: maxWidth, height: stageHeight } : { x: offset, y: 0, width: stageHeight, height: maxWidth };
    const labelWidth = Math.max(0, Math.min(entry, exit) - padding * 2);
    const labelBounds: DiagramBounds = vertical
      ? { x: (maxWidth - labelWidth) / 2, y: padding, width: labelWidth, height: Math.max(0, stageHeight - padding * 2) }
      : { x: padding, y: (maxWidth - labelWidth) / 2, width: Math.max(0, stageHeight - padding * 2), height: labelWidth };
    return { id: stage.id, value: stage.value, bounds, polygon, labelBounds, entry, exit };
  });
  return { ok: true, stages: result };
}
