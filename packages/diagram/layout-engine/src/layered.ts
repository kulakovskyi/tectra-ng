import type { DiagramLayoutDirection, DiagramLayoutInput, DiagramLayoutProgress, DiagramLayoutProvider, DiagramLayoutResult, DiagramLayoutUnit } from './layout.types';
import { type Centre, type Settings, checkOptions, checkSize, components, crossSize, crossStart, finish, mainSize, packComponents, placeCentres, run, unitMap } from './support';

export const ALL_DIRECTIONS: readonly DiagramLayoutDirection[] = ['down', 'up', 'right', 'left'];

export interface LayeredEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly sourceOrder?: number;
  readonly targetOrder?: number;
  readonly label?: { readonly width: number; readonly height: number };
}

export interface LayeredRequest {
  readonly ids: readonly string[];
  readonly edges: readonly LayeredEdge[];
  readonly units: ReadonlyMap<string, DiagramLayoutUnit>;
  readonly settings: Settings;
  readonly ranks?: ReadonlyMap<string, number>;
  readonly sweeps?: number;
}

export interface LayeredOutcome {
  readonly centres: Map<string, Centre>;
  readonly reversed: string[];
}

interface Slot {
  readonly id: string;
  readonly dummy: boolean;
  readonly size: number;
  readonly up: { readonly slot: number; readonly order: number }[];
  readonly down: { readonly slot: number; readonly order: number }[];
}

const DUMMY_SIZE = 8;
const SWEEPS = 24;

function breakCycles(ids: readonly string[], edges: readonly LayeredEdge[]): { forward: LayeredEdge[]; reversed: string[] } {
  const outgoing = new Map<string, LayeredEdge[]>(ids.map((id) => [id, []]));
  const incoming = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const edge of edges) {
    outgoing.get(edge.source)?.push(edge);
    incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1);
  }
  const state = new Map<string, 1 | 2>();
  const back = new Set<LayeredEdge>();
  const starts = [...ids.filter((id) => incoming.get(id) === 0), ...ids.filter((id) => incoming.get(id) !== 0)];
  for (const start of starts) {
    if (state.has(start)) {
      continue;
    }
    const stack: { id: string; next: number }[] = [{ id: start, next: 0 }];
    state.set(start, 1);
    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      const list = outgoing.get(top.id) as LayeredEdge[];
      if (top.next >= list.length) {
        state.set(top.id, 2);
        stack.pop();
        continue;
      }
      const edge = list[top.next];
      top.next += 1;
      const seen = state.get(edge.target);
      if (seen === 1) {
        back.add(edge);
      } else if (seen === undefined) {
        state.set(edge.target, 1);
        stack.push({ id: edge.target, next: 0 });
      }
    }
  }
  return {
    forward: edges.map((edge) => (back.has(edge) ? { ...edge, source: edge.target, target: edge.source, sourceOrder: edge.targetOrder, targetOrder: edge.sourceOrder } : edge)),
    reversed: edges.filter((edge) => back.has(edge)).map((edge) => edge.id),
  };
}

function assignRanks(ids: readonly string[], edges: readonly LayeredEdge[]): Map<string, number> {
  const outgoing = new Map<string, string[]>(ids.map((id) => [id, []]));
  const indegree = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const edge of edges) {
    outgoing.get(edge.source)?.push(edge.target);
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
  }
  const rank = new Map<string, number>(ids.map((id) => [id, 0]));
  const queue = ids.filter((id) => indegree.get(id) === 0);
  const order: string[] = [];
  for (let index = 0; index < queue.length; index += 1) {
    const id = queue[index];
    order.push(id);
    for (const next of outgoing.get(id) as string[]) {
      rank.set(next, Math.max(rank.get(next) as number, (rank.get(id) as number) + 1));
      const left = (indegree.get(next) as number) - 1;
      indegree.set(next, left);
      if (left === 0) {
        queue.push(next);
      }
    }
  }
  const sources = new Set(ids.filter((id) => !edges.some((edge) => edge.target === id)));
  for (const id of [...order].reverse()) {
    const targets = outgoing.get(id) as string[];
    if (sources.has(id) && targets.length > 0) {
      rank.set(id, Math.min(...targets.map((target) => rank.get(target) as number)) - 1);
    }
  }
  const lowest = Math.min(...ids.map((id) => rank.get(id) as number));
  for (const id of ids) {
    rank.set(id, (rank.get(id) as number) - lowest);
  }
  return rank;
}

function crossings(upper: readonly number[], pairs: readonly (readonly [number, number])[], lowerSize: number): number {
  const sorted = [...pairs].sort((left, right) => upper[left[0]] - upper[right[0]] || left[1] - right[1]);
  const tree = new Array<number>(lowerSize + 1).fill(0);
  let count = 0;
  let seen = 0;
  for (const [, lower] of sorted) {
    let index = lower + 1;
    let below = 0;
    while (index > 0) {
      below += tree[index];
      index -= index & -index;
    }
    count += seen - below;
    seen += 1;
    index = lower + 1;
    while (index <= lowerSize) {
      tree[index] += 1;
      index += index & -index;
    }
  }
  return count;
}

export function* layeredCentres(request: LayeredRequest): Generator<DiagramLayoutProgress, LayeredOutcome, void> {
  const { ids, units, settings } = request;
  const direction = settings.direction;
  yield { phase: 'cycles', completed: 0, total: 1 };
  const { forward, reversed } = request.ranks ? { forward: request.edges.filter((edge) => (request.ranks?.get(edge.source) as number) < (request.ranks?.get(edge.target) as number)), reversed: [] as string[] } : breakCycles(ids, request.edges);
  yield { phase: 'cycles', completed: 1, total: 1 };
  yield { phase: 'ranks', completed: 0, total: 1 };
  const rank = request.ranks ? new Map(request.ranks) : assignRanks(ids, forward);
  yield { phase: 'ranks', completed: 1, total: 1 };
  const rankCount = Math.max(0, ...ids.map((id) => rank.get(id) as number)) + 1;
  const slots: Slot[] = ids.map((id) => ({ id, dummy: false, size: crossSize(units.get(id) as DiagramLayoutUnit, direction), up: [], down: [] }));
  const slotOf = new Map(ids.map((id, index) => [id, index]));
  const slotRank: number[] = ids.map((id) => rank.get(id) as number);
  const extraGap = new Array<number>(rankCount).fill(0);
  for (const edge of forward) {
    const from = slotOf.get(edge.source) as number;
    const to = slotOf.get(edge.target) as number;
    const start = slotRank[from];
    const end = slotRank[to];
    if (edge.label) {
      const labelMain = direction === 'down' || direction === 'up' ? edge.label.height : edge.label.width;
      const middle = start + Math.floor((end - start - 1) / 2);
      extraGap[middle] = Math.max(extraGap[middle], labelMain + 16 - settings.rankGap);
    }
    let previous = from;
    let order = edge.sourceOrder ?? 0.5;
    for (let level = start + 1; level < end; level += 1) {
      const dummy = slots.length;
      slots.push({ id: `${edge.id}\u0000${level}`, dummy: true, size: edge.label && level === start + Math.max(1, Math.floor((end - start) / 2)) ? Math.max(DUMMY_SIZE, direction === 'down' || direction === 'up' ? edge.label.width : edge.label.height) : DUMMY_SIZE, up: [], down: [] });
      slotRank.push(level);
      slots[previous].down.push({ slot: dummy, order });
      slots[dummy].up.push({ slot: previous, order: 0.5 });
      previous = dummy;
      order = 0.5;
    }
    slots[previous].down.push({ slot: to, order });
    slots[to].up.push({ slot: previous, order: edge.targetOrder ?? 0.5 });
  }
  const layers: number[][] = Array.from({ length: rankCount }, () => []);
  if (settings.incremental) {
    const current = (slot: number): number => {
      const entry = slots[slot];
      if (!entry.dummy) {
        const unit = units.get(entry.id) as DiagramLayoutUnit;
        return crossStart(unit, direction) + crossSize(unit, direction) / 2;
      }
      const ends = [...entry.up, ...entry.down].map((link) => link.slot).filter((other) => !slots[other].dummy);
      return ends.length > 0 ? ends.reduce((sum, other) => sum + current(other), 0) / ends.length : 0;
    };
    const keys = slots.map((_, index) => current(index));
    slots.forEach((_, index) => layers[slotRank[index]].push(index));
    for (const layer of layers) {
      layer.sort((left, right) => keys[left] - keys[right] || left - right);
    }
  } else {
    const placed = new Set<number>();
    const visit = (start: number) => {
      const queue = [start];
      placed.add(start);
      for (let index = 0; index < queue.length; index += 1) {
        const slot = queue[index];
        layers[slotRank[slot]].push(slot);
        for (const link of [...slots[slot].down, ...slots[slot].up]) {
          if (!placed.has(link.slot)) {
            placed.add(link.slot);
            queue.push(link.slot);
          }
        }
      }
    };
    slots.forEach((slot, index) => {
      if (!placed.has(index) && slot.up.length === 0) {
        visit(index);
      }
    });
  }
  const position = new Array<number>(slots.length).fill(0);
  const index = () => layers.forEach((layer) => layer.forEach((slot, at) => (position[slot] = at)));
  index();
  const countAll = () => {
    let total = 0;
    for (let level = 0; level + 1 < layers.length; level += 1) {
      const pairs: [number, number][] = [];
      for (const slot of layers[level]) {
        for (const link of slots[slot].down) {
          pairs.push([slot, position[link.slot]]);
        }
      }
      total += crossings(position, pairs, layers[level + 1].length);
    }
    return total;
  };
  const sweeps = settings.incremental ? 0 : (request.sweeps ?? SWEEPS);
  let best = layers.map((layer) => [...layer]);
  let bestCount = countAll();
  for (let sweep = 0; sweep < sweeps && bestCount > 0; sweep += 1) {
    const downward = sweep % 2 === 0;
    const levels = downward ? layers.map((_, level) => level).slice(1) : layers.map((_, level) => level).slice(0, -1).reverse();
    for (const level of levels) {
      const layer = layers[level];
      const keys = new Map<number, number>();
      for (const slot of layer) {
        const links = downward ? slots[slot].up : slots[slot].down;
        keys.set(slot, links.length > 0 ? links.reduce((sum, link) => sum + position[link.slot] + (link.order - 0.5) * 0.9, 0) / links.length : position[slot]);
      }
      layer.sort((left, right) => (keys.get(left) as number) - (keys.get(right) as number) || position[left] - position[right]);
      layer.forEach((slot, at) => (position[slot] = at));
    }
    const count = countAll();
    if (count < bestCount) {
      bestCount = count;
      best = layers.map((layer) => [...layer]);
    }
    yield { phase: 'crossings', completed: sweep + 1, total: sweeps };
  }
  best.forEach((layer, level) => (layers[level] = layer));
  index();
  const cross = new Array<number>(slots.length).fill(0);
  const separation = (left: number, right: number) => slots[left].size / 2 + slots[right].size / 2 + (slots[left].dummy || slots[right].dummy ? settings.nodeGap / 2 : settings.nodeGap);
  for (const layer of layers) {
    let at = 0;
    layer.forEach((slot, position) => {
      at = position === 0 ? 0 : at + separation(layer[position - 1], slot);
      cross[slot] = at;
    });
  }
  const passes = 6;
  for (let pass = 0; pass < passes; pass += 1) {
    const downward = pass % 2 === 0;
    const levels = downward ? layers.map((_, level) => level).slice(1) : layers.map((_, level) => level).slice(0, -1).reverse();
    for (const level of levels) {
      const layer = layers[level];
      const priority = (slot: number) => (slots[slot].dummy ? 1e9 : (downward ? slots[slot].up : slots[slot].down).length);
      const order = [...layer.keys()].sort((left, right) => priority(layer[right]) - priority(layer[left]) || left - right);
      const done = new Array<boolean>(layer.length).fill(false);
      for (const at of order) {
        const slot = layer[at];
        const links = downward ? slots[slot].up : slots[slot].down;
        done[at] = true;
        if (links.length === 0) {
          continue;
        }
        const wanted = links.reduce((sum, link) => sum + cross[link.slot], 0) / links.length;
        if (wanted > cross[slot]) {
          let limit = Infinity;
          let gap = 0;
          for (let next = at + 1; next < layer.length; next += 1) {
            gap += separation(layer[next - 1], layer[next]);
            if (done[next]) {
              limit = cross[layer[next]] - gap;
              break;
            }
          }
          cross[slot] = Math.min(wanted, limit);
          for (let next = at + 1; next < layer.length; next += 1) {
            const least = cross[layer[next - 1]] + separation(layer[next - 1], layer[next]);
            if (cross[layer[next]] >= least) {
              break;
            }
            cross[layer[next]] = least;
          }
        } else if (wanted < cross[slot]) {
          let limit = -Infinity;
          let gap = 0;
          for (let previous = at - 1; previous >= 0; previous -= 1) {
            gap += separation(layer[previous], layer[previous + 1]);
            if (done[previous]) {
              limit = cross[layer[previous]] + gap;
              break;
            }
          }
          cross[slot] = Math.max(wanted, limit);
          for (let previous = at - 1; previous >= 0; previous -= 1) {
            const most = cross[layer[previous + 1]] - separation(layer[previous], layer[previous + 1]);
            if (cross[layer[previous]] <= most) {
              break;
            }
            cross[layer[previous]] = most;
          }
        }
      }
    }
    yield { phase: 'coordinates', completed: pass + 1, total: passes };
  }
  const thickness = new Array<number>(rankCount).fill(0);
  ids.forEach((id) => {
    const level = rank.get(id) as number;
    thickness[level] = Math.max(thickness[level], mainSize(units.get(id) as DiagramLayoutUnit, direction));
  });
  const bandStart: number[] = [];
  let main = 0;
  for (let level = 0; level < rankCount; level += 1) {
    bandStart.push(main);
    main += thickness[level] + settings.rankGap + Math.max(0, extraGap[level]);
  }
  const centres = new Map<string, Centre>();
  ids.forEach((id, slot) => {
    const level = rank.get(id) as number;
    centres.set(id, { cross: cross[slot], main: bandStart[level] + thickness[level] / 2 });
  });
  return { centres, reversed };
}

export function inputEdges(input: DiagramLayoutInput): LayeredEdge[] {
  const seen = new Set<string>();
  const list: LayeredEdge[] = [];
  for (const edge of input.edges) {
    const key = `${edge.source}\u0000${edge.target}`;
    if (edge.source === edge.target || seen.has(key)) {
      continue;
    }
    seen.add(key);
    list.push(edge);
  }
  return list;
}

function* layered(input: DiagramLayoutInput): Generator<DiagramLayoutProgress, DiagramLayoutResult, void> {
  const settings = checkOptions(layeredDiagramLayout, input.options);
  checkSize(layeredDiagramLayout, input);
  const units = unitMap(input);
  const edges = inputEdges(input);
  const groups = components(
    input.units.map((unit) => unit.id),
    edges.map((edge) => [edge.source, edge.target] as const),
  );
  const centres = new Map<string, Centre>();
  const reversed: string[] = [];
  for (const group of groups) {
    const members = new Set(group);
    const outcome = yield* layeredCentres({ ids: group, edges: edges.filter((edge) => members.has(edge.source)), units, settings });
    outcome.centres.forEach((centre, id) => centres.set(id, centre));
    reversed.push(...outcome.reversed);
  }
  packComponents(groups, centres, units, settings.direction, settings.componentGap);
  return finish(input, placeCentres(units, centres, settings.direction), { groups, reversedEdges: reversed, componentGap: settings.componentGap });
}

/** Layered (hierarchical) layout: ranks along the direction, fewer crossings, cycles and unconnected parts allowed. */
export const layeredDiagramLayout: DiagramLayoutProvider = {
  id: 'layered',
  capabilities: { directions: ALL_DIRECTIONS, cycles: true, disconnected: true, compounds: 'rigid-scoped', measuredBodies: true, portsAndLabels: true, pinned: true, incremental: true, maxUnits: 10_000, maxEdges: 40_000 },
  optionKeys: [],
  create: (input) => run(input, () => layered(input)),
};
