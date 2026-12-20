import type { DiagramLayoutInput, DiagramLayoutProgress, DiagramLayoutProvider, DiagramLayoutResult, DiagramLayoutUnit } from './layout.types';
import { ALL_DIRECTIONS } from './layered';
import { checkOptions, checkSize, fail, finish, idSet, run, unitMap } from './support';

const ROTATION = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 } as const;
const MEMBER_LIMIT = 24;
const FOOTPRINT_LIMIT = 20_000;

interface Circle {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

function inside(circle: Circle, box: { x: number; y: number; width: number; height: number }, padding: number): boolean {
  const corners = [
    [box.x, box.y],
    [box.x + box.width, box.y],
    [box.x, box.y + box.height],
    [box.x + box.width, box.y + box.height],
  ];
  return corners.every(([x, y]) => Math.hypot(x - circle.x, y - circle.y) <= circle.r - padding);
}

function outside(circle: Circle, box: { x: number; y: number; width: number; height: number }, padding: number): boolean {
  const nearestX = Math.max(box.x, Math.min(circle.x, box.x + box.width));
  const nearestY = Math.max(box.y, Math.min(circle.y, box.y + box.height));
  return Math.hypot(nearestX - circle.x, nearestY - circle.y) >= circle.r + padding;
}

function* venn(input: DiagramLayoutInput): Generator<DiagramLayoutProgress, DiagramLayoutResult, void> {
  if ('incremental' in input.options) {
    fail('unsupported', 'The Venn layout does not take incremental runs.');
  }
  const settings = checkOptions(vennDiagramLayout, { ...input.options, direction: input.options.direction ?? 'right' }, ['rankGap', 'componentGap']);
  checkSize(vennDiagramLayout, input);
  const options = input.options.venn;
  if (!options) {
    fail('invalid-input', 'The Venn layout needs venn options.');
  }
  const gap = input.options.nodeGap ?? 8;
  const units = unitMap(input);
  if (options.sets.length < 2 || options.sets.length > 3) {
    fail('invalid-input', 'venn.sets names two or three circles.');
  }
  const members = options.members ?? [];
  if (members.length > MEMBER_LIMIT) {
    fail('budget', 'venn.members takes at most 24 labels.');
  }
  const roles = idSet([...options.sets, ...members.map((member) => member.id)], input, 'The Venn layout');
  const extra = input.units.filter((unit) => !roles.has(unit.id)).map((unit) => unit.id);
  if (extra.length > 0) {
    fail('invalid-input', 'Every node of the scope must be a set or a member.', extra);
  }
  if (input.edges.length > 0) {
    fail('unsupported', 'The Venn layout does not take connectors.', input.edges.map((edge) => edge.id));
  }
  const circles = options.sets.map((id) => units.get(id) as DiagramLayoutUnit);
  for (const circle of circles) {
    if (!circle.ellipse || circle.rotation !== 0 || Math.abs(circle.body.width - circle.body.height) > 0.5 || circle.body.width < 100 || circle.body.width > 10_000) {
      fail('invalid-input', `The set ${circle.id} must be an unrotated circle, 100 to 10,000 across, with no ports or children.`, [circle.id]);
    }
  }
  if (circles.some((circle) => Math.abs(circle.body.width - circles[0].body.width) > 0.5)) {
    fail('invalid-input', 'Every set must be the same size.', options.sets);
  }
  const radius = circles[0].body.width / 2;
  const padding = options.padding ?? 8;
  if (!(padding >= 0 && padding <= 1_000 && padding < radius / 4)) {
    fail('invalid-input', 'venn.padding must be from 0 to 1,000 and under a quarter of the radius.');
  }
  for (const member of members) {
    const unit = units.get(member.id) as DiagramLayoutUnit;
    if (!unit.rectangle || unit.rotation !== 0) {
      fail('invalid-input', `The member ${member.id} must be an unrotated rectangle.`, [member.id]);
    }
    if (unit.footprint.width > FOOTPRINT_LIMIT || unit.footprint.height > FOOTPRINT_LIMIT) {
      fail('budget', `The member ${member.id} is too large.`, [member.id]);
    }
    for (const set of member.sets) {
      if (!options.sets.includes(set)) {
        fail('invalid-input', `The member ${member.id} names ${set}, which is not a set.`, [member.id]);
      }
    }
  }
  const turn = ROTATION[settings.direction];
  const template =
    circles.length === 2
      ? [
          { x: -0.55 * radius, y: 0 },
          { x: 0.55 * radius, y: 0 },
        ]
      : [Math.PI, -Math.PI / 3, Math.PI / 3].map((angle) => ({ x: ((1.2 * radius) / Math.sqrt(3)) * Math.cos(angle), y: ((1.2 * radius) / Math.sqrt(3)) * Math.sin(angle) }));
  const placed: Circle[] = circles.map((circle, index) => {
    const point = template[index];
    return { id: circle.id, x: point.x * Math.cos(turn) - point.y * Math.sin(turn), y: point.x * Math.sin(turn) + point.y * Math.cos(turn), r: radius };
  });
  const positions = new Map<string, { x: number; y: number }>(placed.map((circle) => [circle.id, { x: circle.x - radius, y: circle.y - radius }]));
  const span = { left: Math.min(...placed.map((circle) => circle.x)) - radius, right: Math.max(...placed.map((circle) => circle.x)) + radius, top: Math.min(...placed.map((circle) => circle.y)) - radius, bottom: Math.max(...placed.map((circle) => circle.y)) + radius };
  const margin = Math.max(0, ...members.map((member) => Math.max((units.get(member.id) as DiagramLayoutUnit).footprint.width, (units.get(member.id) as DiagramLayoutUnit).footprint.height))) + gap * 2;
  const step = radius / 40;
  const samples: { x: number; y: number; key: string }[] = [];
  for (let y = span.top - margin; y <= span.bottom + margin; y += step) {
    for (let x = span.left - margin; x <= span.right + margin; x += step) {
      samples.push({ x, y, key: placed.map((circle) => (Math.hypot(x - circle.x, y - circle.y) < circle.r ? '1' : '0')).join('') });
    }
  }
  const taken: { x: number; y: number; width: number; height: number }[] = [];
  for (const member of members) {
    const unit = units.get(member.id) as DiagramLayoutUnit;
    const key = placed.map((circle) => (member.sets.includes(circle.id) ? '1' : '0')).join('');
    const region = samples.filter((sample) => sample.key === key);
    const centroid = region.length > 0 ? { x: region.reduce((sum, sample) => sum + sample.x, 0) / region.length, y: region.reduce((sum, sample) => sum + sample.y, 0) / region.length } : { x: 0, y: 0 };
    const target = key.includes('1') ? centroid : { x: span.right + margin / 2, y: centroid.y };
    const candidates = region.sort((left, right) => Math.hypot(left.x - target.x, left.y - target.y) - Math.hypot(right.x - target.x, right.y - target.y));
    const fit = candidates.find((sample) => {
      const box = { x: sample.x - unit.footprint.width / 2, y: sample.y - unit.footprint.height / 2, width: unit.footprint.width, height: unit.footprint.height };
      const regionOk = placed.every((circle) => (member.sets.includes(circle.id) ? inside(circle, box, padding) : outside(circle, box, padding)));
      const spaced = taken.every((other) => box.x >= other.x + other.width + gap || other.x >= box.x + box.width + gap || box.y >= other.y + other.height + gap || other.y >= box.y + box.height + gap);
      return regionOk && spaced;
    });
    if (!fit) {
      fail('constraint', `There is no room for ${member.id} in its region.`, [member.id]);
    }
    const box = { x: fit.x - unit.footprint.width / 2, y: fit.y - unit.footprint.height / 2, width: unit.footprint.width, height: unit.footprint.height };
    taken.push(box);
    positions.set(member.id, { x: box.x, y: box.y });
  }
  yield { phase: 'coordinates', completed: 1, total: 1 };
  return finish(input, positions, { allowOverlap: true });
}

/** Venn layout: two or three equal circles and region labels placed inside exactly their sets. */
export const vennDiagramLayout: DiagramLayoutProvider = {
  id: 'venn',
  capabilities: { directions: ALL_DIRECTIONS, cycles: false, disconnected: true, compounds: 'rigid-scoped', measuredBodies: true, portsAndLabels: false, pinned: true, incremental: false, maxUnits: 27, maxEdges: 0 },
  optionKeys: ['venn'],
  create: (input) => run(input, () => venn(input)),
};
