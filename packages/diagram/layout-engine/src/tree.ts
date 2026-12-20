import type { DiagramLayoutInput, DiagramLayoutProgress, DiagramLayoutProvider, DiagramLayoutResult, DiagramLayoutUnit } from './layout.types';
import { ALL_DIRECTIONS } from './layered';
import { type Centre, type Settings, adjacency, checkOptions, checkSize, crossSize, crossStart, fail, finish, mainSize, packComponents, placeCentres, run, unitMap } from './support';

export interface Forest {
  readonly roots: string[];
  readonly children: Map<string, string[]>;
  readonly parent: Map<string, string>;
}

export function readForest(input: DiagramLayoutInput, settings: Settings, what = 'This layout'): Forest {
  const { outgoing, incoming } = adjacency(input);
  const parent = new Map<string, string>();
  for (const [id, sources] of incoming) {
    if (sources.length > 1) {
      fail('invalid-input', `${what} needs one parent per node; ${id} has ${sources.length}. Use the layered layout for joins.`, [id, ...sources]);
    }
    if (sources.length === 1) {
      parent.set(id, sources[0]);
    }
  }
  for (const id of parent.keys()) {
    const seen = new Set<string>([id]);
    let current = parent.get(id);
    while (current) {
      if (seen.has(current)) {
        fail('invalid-input', `${what} does not take cycles; use the force or layered layout.`, [...seen]);
      }
      seen.add(current);
      current = parent.get(current);
    }
  }
  const units = unitMap(input);
  const key = (id: string) => {
    const unit = units.get(id) as DiagramLayoutUnit;
    return crossStart(unit, settings.direction) + crossSize(unit, settings.direction) / 2;
  };
  const children = new Map<string, string[]>();
  for (const [id, targets] of outgoing) {
    const list = [...targets];
    if (settings.incremental) {
      list.sort((left, right) => key(left) - key(right));
    }
    children.set(id, list);
  }
  const roots = input.units.map((unit) => unit.id).filter((id) => !parent.has(id));
  if (settings.incremental) {
    roots.sort((left, right) => key(left) - key(right));
  }
  return { roots, children, parent };
}

interface Contour {
  min: number[];
  max: number[];
}

export function treeOffsets(root: string, children: ReadonlyMap<string, readonly string[]>, size: (id: string) => number, gap: number): Map<string, number> {
  const offsets = new Map<string, number>();
  const contours = new Map<string, Contour>();
  const order: string[] = [];
  const stack = [root];
  while (stack.length > 0) {
    const id = stack.pop() as string;
    order.push(id);
    for (const child of children.get(id) ?? []) {
      stack.push(child);
    }
  }
  for (const id of order.reverse()) {
    const half = size(id) / 2;
    const list = children.get(id) ?? [];
    if (list.length === 0) {
      contours.set(id, { min: [-half], max: [half] });
      continue;
    }
    const placed: number[] = [];
    let combined: Contour | null = null;
    for (const child of list) {
      const contour = contours.get(child) as Contour;
      contours.delete(child);
      if (!combined) {
        placed.push(0);
        combined = contour;
        continue;
      }
      let offset = -Infinity;
      const depth = Math.min(combined.max.length, contour.min.length);
      for (let level = 0; level < depth; level += 1) {
        offset = Math.max(offset, combined.max[level] - contour.min[level] + gap);
      }
      placed.push(offset);
      for (let level = 0; level < contour.min.length; level += 1) {
        if (level < combined.min.length) {
          combined.max[level] = contour.max[level] + offset;
        } else {
          combined.min.push(contour.min[level] + offset);
          combined.max.push(contour.max[level] + offset);
        }
      }
    }
    const centre = (placed[0] + placed[placed.length - 1]) / 2;
    list.forEach((child, index) => offsets.set(child, placed[index] - centre));
    const merged = combined as Contour;
    contours.set(id, { min: [-half, ...merged.min.map((value) => value - centre)], max: [half, ...merged.max.map((value) => value - centre)] });
  }
  return offsets;
}

function depthsOf(root: string, children: ReadonlyMap<string, readonly string[]>): Map<string, number> {
  const depth = new Map<string, number>([[root, 0]]);
  const queue = [root];
  for (let index = 0; index < queue.length; index += 1) {
    const id = queue[index];
    for (const child of children.get(id) as readonly string[]) {
      depth.set(child, (depth.get(id) as number) + 1);
      queue.push(child);
    }
  }
  return depth;
}

function bands(depth: ReadonlyMap<string, number>, units: ReadonlyMap<string, DiagramLayoutUnit>, settings: Settings): number[] {
  const thickness: number[] = [];
  for (const [id, level] of depth) {
    thickness[level] = Math.max(thickness[level] ?? 0, mainSize(units.get(id) as DiagramLayoutUnit, settings.direction));
  }
  const centres: number[] = [];
  let main = 0;
  thickness.forEach((value, level) => {
    centres[level] = main + value / 2;
    main += value + settings.rankGap;
  });
  return centres;
}

export function placeTree(root: string, children: ReadonlyMap<string, readonly string[]>, units: ReadonlyMap<string, DiagramLayoutUnit>, settings: Settings, centres: Map<string, Centre>): void {
  const offsets = treeOffsets(root, children, (id) => crossSize(units.get(id) as DiagramLayoutUnit, settings.direction), settings.nodeGap);
  const depth = depthsOf(root, children);
  const main = bands(depth, units, settings);
  const cross = new Map<string, number>([[root, 0]]);
  for (const id of depth.keys()) {
    for (const child of children.get(id) as readonly string[]) {
      cross.set(child, (cross.get(id) as number) + (offsets.get(child) as number));
    }
    centres.set(id, { cross: cross.get(id) as number, main: main[depth.get(id) as number] });
  }
}

function* tree(input: DiagramLayoutInput): Generator<DiagramLayoutProgress, DiagramLayoutResult, void> {
  const settings = checkOptions(treeDiagramLayout, input.options);
  checkSize(treeDiagramLayout, input);
  const units = unitMap(input);
  const forest = readForest(input, settings, 'The tree layout');
  const centres = new Map<string, Centre>();
  const groups: string[][] = [];
  for (const [index, root] of forest.roots.entries()) {
    placeTree(root, forest.children, units, settings, centres);
    groups.push([...depthsOf(root, forest.children).keys()]);
    yield { phase: 'coordinates', completed: index + 1, total: forest.roots.length };
  }
  packComponents(groups, centres, units, settings.direction, settings.componentGap);
  return finish(input, placeCentres(units, centres, settings.direction), { groups, componentGap: settings.componentGap });
}

function leaves(root: string, children: ReadonlyMap<string, readonly string[]>): number {
  return [...depthsOf(root, children).keys()].filter((id) => (children.get(id) as readonly string[]).length === 0).length;
}

function* mindMap(input: DiagramLayoutInput): Generator<DiagramLayoutProgress, DiagramLayoutResult, void> {
  const settings = checkOptions(mindMapDiagramLayout, input.options);
  checkSize(mindMapDiagramLayout, input);
  const units = unitMap(input);
  const forest = readForest(input, settings, 'The mind map layout');
  const sides = input.options.branchSides ?? {};
  for (const [id, side] of Object.entries(sides)) {
    const parent = forest.parent.get(id);
    if (!parent || forest.parent.has(parent)) {
      fail('invalid-input', `branchSides names ${id}, which is not a child of a root.`, [id]);
    }
    if (side !== 'primary' && side !== 'opposite') {
      fail('invalid-input', `branchSides of ${id} must be primary or opposite.`, [id]);
    }
  }
  const centres = new Map<string, Centre>();
  const groups: string[][] = [];
  for (const [index, root] of forest.roots.entries()) {
    const branches = forest.children.get(root) as string[];
    const primary: string[] = [];
    const opposite: string[] = [];
    let primaryLeaves = 0;
    let oppositeLeaves = 0;
    for (const child of branches) {
      const count = leaves(child, forest.children);
      const side = sides[child];
      if (side === 'primary' || (side === undefined && primaryLeaves <= oppositeLeaves)) {
        primary.push(child);
        primaryLeaves += count;
      } else {
        opposite.push(child);
        oppositeLeaves += count;
      }
    }
    const group: string[] = [];
    for (const [list, sign] of [
      [primary, 1],
      [opposite, -1],
    ] as const) {
      const children = new Map(forest.children);
      children.set(root, list);
      const side = new Map<string, Centre>();
      placeTree(root, children, units, settings, side);
      for (const [id, centre] of side) {
        if (id !== root) {
          centres.set(id, { cross: centre.cross, main: sign * centre.main });
          group.push(id);
        }
      }
    }
    centres.set(root, { cross: 0, main: 0 });
    group.push(root);
    const rootMain = mainSize(units.get(root) as DiagramLayoutUnit, settings.direction) / 2;
    for (const id of group) {
      if (id !== root) {
        const centre = centres.get(id) as Centre;
        centres.set(id, { cross: centre.cross, main: centre.main - Math.sign(centre.main) * rootMain });
      }
    }
    groups.push(group);
    yield { phase: 'coordinates', completed: index + 1, total: forest.roots.length };
  }
  packComponents(groups, centres, units, settings.direction, settings.componentGap);
  return finish(input, placeCentres(units, centres, settings.direction), { groups, componentGap: settings.componentGap });
}

const ANGLE = { down: Math.PI / 2, up: -Math.PI / 2, right: 0, left: Math.PI } as const;

function* radial(input: DiagramLayoutInput): Generator<DiagramLayoutProgress, DiagramLayoutResult, void> {
  const settings = checkOptions(radialDiagramLayout, input.options);
  checkSize(radialDiagramLayout, input);
  const units = unitMap(input);
  const forest = readForest(input, settings, 'The radial layout');
  const centres = new Map<string, Centre>();
  const groups: string[][] = [];
  const radiusOf = (id: string) => {
    const unit = units.get(id) as DiagramLayoutUnit;
    return Math.hypot(unit.footprint.width, unit.footprint.height) / 2;
  };
  for (const [index, root] of forest.roots.entries()) {
    const depth = depthsOf(root, forest.children);
    const weight = new Map<string, number>();
    for (const id of [...depth.keys()].reverse()) {
      const list = forest.children.get(id) as readonly string[];
      weight.set(id, list.length === 0 ? 1 : list.reduce((sum, child) => sum + (weight.get(child) as number), 0));
    }
    const span = new Map<string, [number, number]>([[root, [ANGLE[settings.direction] - Math.PI, ANGLE[settings.direction] + Math.PI]]]);
    for (const id of depth.keys()) {
      const [start, end] = span.get(id) as [number, number];
      const list = forest.children.get(id) as readonly string[];
      const total = list.reduce((sum, child) => sum + (weight.get(child) as number), 0);
      let at = start;
      for (const child of list) {
        const share = ((end - start) * (weight.get(child) as number)) / total;
        span.set(child, [at, at + share]);
        at += share;
      }
    }
    const levels = Math.max(...depth.values()) + 1;
    const largest = new Array<number>(levels).fill(0);
    const needed = new Array<number>(levels).fill(0);
    for (const [id, level] of depth) {
      largest[level] = Math.max(largest[level], radiusOf(id));
      const [start, end] = span.get(id) as [number, number];
      if (level > 0) {
        needed[level] = Math.max(needed[level], (radiusOf(id) * 2 + settings.nodeGap) / Math.min(end - start, Math.PI));
      }
    }
    const ring: number[] = [0];
    for (let level = 1; level < levels; level += 1) {
      ring[level] = Math.max(ring[level - 1] + largest[level - 1] + settings.rankGap + largest[level], needed[level]);
    }
    for (const [id, level] of depth) {
      const [start, end] = span.get(id) as [number, number];
      const angle = level === 0 ? 0 : (start + end) / 2;
      centres.set(id, { cross: ring[level] * Math.cos(angle), main: ring[level] * Math.sin(angle) });
    }
    groups.push([...depth.keys()]);
    yield { phase: 'coordinates', completed: index + 1, total: forest.roots.length };
  }
  packComponents(groups, centres, units, 'down', settings.componentGap);
  return finish(input, placeCentres(units, centres, 'down'), { groups, componentGap: settings.componentGap });
}

const TREE_CAPABILITIES = { directions: ALL_DIRECTIONS, cycles: false, disconnected: true, compounds: 'rigid-scoped', measuredBodies: true, portsAndLabels: false, pinned: true, incremental: true, maxUnits: 10_000, maxEdges: 40_000 } as const;

/** Tree layout: every parent centred over its ordered subtrees. */
export const treeDiagramLayout: DiagramLayoutProvider = {
  id: 'tree',
  capabilities: TREE_CAPABILITIES,
  optionKeys: [],
  create: (input) => run(input, () => tree(input)),
};

/** Mind map layout: the root's branches on two sides (`branchSides`), each side a tree. */
export const mindMapDiagramLayout: DiagramLayoutProvider = {
  id: 'mind-map',
  capabilities: TREE_CAPABILITIES,
  optionKeys: ['branchSides'],
  create: (input) => run(input, () => mindMap(input)),
};

/** Radial layout: generations on rings, a sector for every subtree. */
export const radialDiagramLayout: DiagramLayoutProvider = {
  id: 'radial',
  capabilities: TREE_CAPABILITIES,
  optionKeys: [],
  create: (input) => run(input, () => radial(input)),
};
