import type { DiagramLayoutInput, DiagramLayoutProgress, DiagramLayoutProvider, DiagramLayoutResult, DiagramLayoutUnit } from './layout.types';
import { type Centre, adjacency, checkOptions, checkSize, components, fail, finish, packComponents, placeCentres, run, unitMap } from './support';

const PAIR_BUDGET = 40_000_000;

function number(value: number | undefined, fallback: number, low: number, high: number, name: string, integer = false): number {
  if (value === undefined) {
    return fallback;
  }
  if (!Number.isFinite(value) || value < low || value > high || (integer && !Number.isInteger(value))) {
    fail('invalid-input', `force.${name} must be ${integer ? 'an integer' : 'a number'} from ${low} to ${high.toLocaleString('en-US')}.`);
  }
  return value;
}

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

interface Body {
  readonly id: string;
  x: number;
  y: number;
  readonly width: number;
  readonly height: number;
  readonly fixed: boolean;
}

function neighbours(bodies: readonly Body[], cell: number, visit: (left: Body, right: Body) => void): number {
  const grid = new Map<string, Body[]>();
  for (const body of bodies) {
    const key = `${Math.floor(body.x / cell)}:${Math.floor(body.y / cell)}`;
    const list = grid.get(key);
    if (list) {
      list.push(body);
    } else {
      grid.set(key, [body]);
    }
  }
  let pairs = 0;
  for (const [key, list] of grid) {
    const [gx, gy] = key.split(':').map(Number);
    for (let dx = 0; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        if (dx === 0 && dy < 0) {
          continue;
        }
        const other = dx === 0 && dy === 0 ? list : grid.get(`${gx + dx}:${gy + dy}`);
        if (!other) {
          continue;
        }
        for (let left = 0; left < list.length; left += 1) {
          for (let right = other === list ? left + 1 : 0; right < other.length; right += 1) {
            pairs += 1;
            visit(list[left], other[right]);
          }
        }
      }
    }
  }
  return pairs;
}

export function separate(bodies: readonly Body[], gap: number, rounds: number): boolean {
  const cell = Math.max(1, ...bodies.map((body) => Math.max(body.width, body.height) + gap));
  for (let round = 0; round < rounds; round += 1) {
    let moved = false;
    neighbours(bodies, cell, (left, right) => {
      const overlapX = (left.width + right.width) / 2 + gap - Math.abs(left.x - right.x);
      const overlapY = (left.height + right.height) / 2 + gap - Math.abs(left.y - right.y);
      if (overlapX <= 1e-6 || overlapY <= 1e-6 || (left.fixed && right.fixed)) {
        return;
      }
      moved = true;
      const share = left.fixed ? [0, 1] : right.fixed ? [1, 0] : [0.5, 0.5];
      if (overlapX < overlapY) {
        const sign = left.x < right.x || (left.x === right.x && left.id < right.id) ? -1 : 1;
        left.x += sign * overlapX * share[0];
        right.x -= sign * overlapX * share[1];
      } else {
        const sign = left.y < right.y || (left.y === right.y && left.id < right.id) ? -1 : 1;
        left.y += sign * overlapY * share[0];
        right.y -= sign * overlapY * share[1];
      }
    });
    if (!moved) {
      return true;
    }
  }
  return false;
}

function* force(input: DiagramLayoutInput): Generator<DiagramLayoutProgress, DiagramLayoutResult, void> {
  const settings = checkOptions(forceDiagramLayout, input.options, ['direction', 'rankGap']);
  checkSize(forceDiagramLayout, input);
  const options = input.options.force ?? {};
  const seed = number(options.seed, 1, 0, 4294967295, 'seed', true);
  const iterations = number(options.iterations, 150, 1, 500, 'iterations', true);
  const ideal = number(options.idealLength, 120, 1, 10_000, 'idealLength');
  const convergence = number(options.convergence, 0.1, 0, 10, 'convergence');
  const units = unitMap(input);
  const { outgoing } = adjacency(input);
  const links: [string, string][] = [];
  for (const [source, targets] of outgoing) {
    for (const target of targets) {
      links.push([source, target]);
    }
  }
  const groups = components(
    input.units.map((unit) => unit.id),
    links,
  );
  const random = seededRandom(seed);
  const centres = new Map<string, Centre>();
  let work = 0;
  const pinnedGroups: string[][] = [];
  const freeGroups: string[][] = [];
  for (const group of groups) {
    const members = new Set(group);
    const pinned = group.some((id) => (units.get(id) as DiagramLayoutUnit).fixed);
    const side = Math.sqrt(group.length) * ideal;
    const bodies: Body[] = group.map((id) => {
      const unit = units.get(id) as DiagramLayoutUnit;
      const current = { x: unit.footprint.x + unit.footprint.width / 2, y: unit.footprint.y + unit.footprint.height / 2 };
      const start = unit.fixed || settings.incremental ? current : { x: (pinned ? current.x : 0) + (random() - 0.5) * side, y: (pinned ? current.y : 0) + (random() - 0.5) * side };
      return { id, x: start.x, y: start.y, width: unit.footprint.width, height: unit.footprint.height, fixed: unit.fixed };
    });
    const byId = new Map(bodies.map((body) => [body.id, body]));
    const edges = links.filter(([source]) => members.has(source)).map(([source, target]) => [byId.get(source) as Body, byId.get(target) as Body] as const);
    let temperature = side / 4 + ideal;
    const cooling = temperature / iterations;
    for (let iteration = 0; iteration < iterations; iteration += 1) {
      const shift = new Map<Body, { x: number; y: number }>(bodies.map((body) => [body, { x: 0, y: 0 }]));
      work += neighbours(bodies, ideal * 2, (left, right) => {
        let dx = left.x - right.x;
        let dy = left.y - right.y;
        if (dx === 0 && dy === 0) {
          dx = (random() - 0.5) * 0.1;
          dy = (random() - 0.5) * 0.1;
        }
        const distance = Math.max(Math.hypot(dx, dy), 0.01);
        const strength = (ideal * ideal) / distance;
        const a = shift.get(left) as { x: number; y: number };
        const b = shift.get(right) as { x: number; y: number };
        a.x += (dx / distance) * strength;
        a.y += (dy / distance) * strength;
        b.x -= (dx / distance) * strength;
        b.y -= (dy / distance) * strength;
      });
      if (work > PAIR_BUDGET) {
        fail('budget', 'The force layout ran out of its work budget; lower the iterations or arrange fewer nodes.');
      }
      for (const [source, target] of edges) {
        const dx = source.x - target.x;
        const dy = source.y - target.y;
        const distance = Math.max(Math.hypot(dx, dy), 0.01);
        const strength = (distance * distance) / ideal;
        const a = shift.get(source) as { x: number; y: number };
        const b = shift.get(target) as { x: number; y: number };
        a.x -= (dx / distance) * strength;
        a.y -= (dy / distance) * strength;
        b.x += (dx / distance) * strength;
        b.y += (dy / distance) * strength;
      }
      let largest = 0;
      for (const body of bodies) {
        if (body.fixed) {
          continue;
        }
        const move = shift.get(body) as { x: number; y: number };
        const length = Math.hypot(move.x, move.y);
        if (length > 0) {
          const step = Math.min(length, temperature);
          body.x += (move.x / length) * step;
          body.y += (move.y / length) * step;
          largest = Math.max(largest, step);
        }
      }
      temperature = Math.max(temperature - cooling, ideal * 0.01);
      if (iteration % 10 === 9 || iteration === iterations - 1) {
        yield { phase: 'forces', completed: iteration + 1, total: iterations };
      }
      if (largest < convergence) {
        break;
      }
    }
    if (!separate(bodies, settings.nodeGap, 400 + group.length)) {
      fail('constraint', 'The force layout could not separate every node; the pinned nodes may overlap.', group.filter((id) => (units.get(id) as DiagramLayoutUnit).fixed));
    }
    for (const body of bodies) {
      centres.set(body.id, { cross: body.x, main: body.y });
    }
    (pinned ? pinnedGroups : freeGroups).push(group);
  }
  packComponents(freeGroups, centres, units, 'down', settings.componentGap);
  return finish(input, placeCentres(units, centres, 'down'), { groups: [...freeGroups, ...pinnedGroups], componentGap: settings.componentGap });
}

/** Force layout: springs on connectors, repulsion between nodes, exact separation; a seed makes it repeatable. */
export const forceDiagramLayout: DiagramLayoutProvider = {
  id: 'force',
  capabilities: { directions: ['down'], cycles: true, disconnected: true, compounds: 'rigid-scoped', measuredBodies: true, portsAndLabels: false, pinned: true, incremental: true, maxUnits: 2_000, maxEdges: 10_000 },
  optionKeys: ['force'],
  create: (input) => run(input, () => force(input)),
};
