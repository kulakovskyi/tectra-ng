import type { DiagramLayoutDirection, DiagramLayoutInput, DiagramLayoutProgress, DiagramLayoutProvider, DiagramLayoutResult, DiagramLayoutUnit } from './layout.types';
import { ALL_DIRECTIONS } from './layered';
import { type Centre, adjacency, checkOptions, checkSize, components, crossSize, crossStart, fail, finish, idSet, mainSize, packComponents, placeCentres, run, unitMap } from './support';
import { placeTree } from './tree';

const OPPOSITE: Record<DiagramLayoutDirection, DiagramLayoutDirection> = { down: 'up', up: 'down', right: 'left', left: 'right' };

function* bracket(input: DiagramLayoutInput): Generator<DiagramLayoutProgress, DiagramLayoutResult, void> {
  const settings = checkOptions(bracketDiagramLayout, input.options);
  checkSize(bracketDiagramLayout, input);
  const units = unitMap(input);
  const { outgoing, incoming } = adjacency(input);
  for (const [id, targets] of outgoing) {
    if (targets.length > 1) {
      fail('invalid-input', `${id} advances to more than one match.`, [id, ...targets]);
    }
  }
  for (const [id, sources] of incoming) {
    if (sources.length > 2) {
      fail('invalid-input', `The match ${id} has more than two inputs.`, [id, ...sources]);
    }
  }
  for (const start of outgoing.keys()) {
    const seen = new Set<string>([start]);
    let current = (outgoing.get(start) as string[])[0];
    while (current) {
      if (seen.has(current)) {
        fail('invalid-input', 'The bracket has a cycle.', [...seen]);
      }
      seen.add(current);
      current = (outgoing.get(current) as string[])[0];
    }
  }
  const leaves = input.units.map((unit) => unit.id).filter((id) => (incoming.get(id) as string[]).length === 0);
  const leafOrder = input.options.bracket?.leafOrder;
  const slot = new Map<string, number>();
  if (leafOrder) {
    if (settings.incremental) {
      fail('unsupported', 'bracket.leafOrder cannot be combined with incremental runs.');
    }
    const set = idSet(leafOrder, input, 'bracket.leafOrder');
    const missing = leaves.filter((id) => !set.has(id));
    const extra = leafOrder.filter((id) => !leaves.includes(id));
    if (missing.length > 0 || extra.length > 0) {
      fail('invalid-input', 'bracket.leafOrder must list every entrant once and nothing else.', [...missing, ...extra]);
    }
    leafOrder.forEach((id, index) => slot.set(id, index));
  }
  const range = new Map<string, [number, number, number]>();
  const children = new Map<string, string[]>();
  const order = (id: string): [number, number, number] => {
    const known = range.get(id);
    if (known) {
      return known;
    }
    const inputs = [...(incoming.get(id) as string[])];
    let result: [number, number, number];
    if (inputs.length === 0) {
      const at = slot.get(id) ?? 0;
      result = [at, at, 1];
    } else {
      const ranges = inputs.map(order);
      if (leafOrder) {
        const paired = inputs.map((child, index) => ({ child, range: ranges[index] })).sort((left, right) => left.range[0] - right.range[0]);
        inputs.splice(0, inputs.length, ...paired.map((entry) => entry.child));
        const low = paired[0].range[0];
        const high = Math.max(...paired.map((entry) => entry.range[1]));
        const count = paired.reduce((sum, entry) => sum + entry.range[2], 0);
        if (high - low + 1 !== count) {
          fail('constraint', `The entrants of ${id} are not next to each other in bracket.leafOrder.`, [id]);
        }
        result = [low, high, count];
      } else {
        if (settings.incremental) {
          const key = (child: string) => {
            const unit = units.get(child) as DiagramLayoutUnit;
            return crossStart(unit, settings.direction) + crossSize(unit, settings.direction) / 2;
          };
          inputs.sort((left, right) => key(left) - key(right));
        }
        result = [0, 0, ranges.reduce((sum, entry) => sum + entry[2], 0)];
      }
    }
    children.set(id, inputs);
    range.set(id, result);
    return result;
  };
  const finals = input.units.map((unit) => unit.id).filter((id) => (outgoing.get(id) as string[]).length === 0);
  const centres = new Map<string, Centre>();
  const groups: string[][] = [];
  const reversed = { ...settings, direction: OPPOSITE[settings.direction] };
  for (const [index, root] of finals.entries()) {
    order(root);
    const local = new Map<string, Centre>();
    placeTree(root, children, units, reversed, local);
    for (const [id, centre] of local) {
      centres.set(id, { cross: centre.cross, main: -centre.main });
    }
    groups.push([...local.keys()]);
    yield { phase: 'coordinates', completed: index + 1, total: finals.length };
  }
  packComponents(groups, centres, units, settings.direction, settings.componentGap);
  return finish(input, placeCentres(units, centres, settings.direction), { groups, componentGap: settings.componentGap });
}

function* family(input: DiagramLayoutInput): Generator<DiagramLayoutProgress, DiagramLayoutResult, void> {
  const settings = checkOptions(familyDiagramLayout, input.options);
  checkSize(familyDiagramLayout, input);
  const unions = input.options.family?.unions;
  if (!unions) {
    fail('invalid-input', 'The family layout needs family.unions.');
  }
  const units = unitMap(input);
  const junctions = idSet(
    unions.map((union) => union.junctionId),
    input,
    'family.unions',
  );
  const partnerOf = new Map<string, string[]>();
  const childOf = new Map<string, string>();
  const expected = new Set<string>();
  for (const union of unions) {
    if (union.partnerIds.length < 1 || union.partnerIds.length > 2) {
      fail('invalid-input', `The union ${union.junctionId} needs one or two partners.`, [union.junctionId]);
    }
    for (const id of [...union.partnerIds, ...union.childIds]) {
      if (!units.has(id) || junctions.has(id)) {
        fail('invalid-input', `The union ${union.junctionId} names ${id}, which is not a person of the arranged scope.`, [union.junctionId, id]);
      }
    }
    if (new Set([...union.partnerIds, ...union.childIds]).size !== union.partnerIds.length + union.childIds.length) {
      fail('invalid-input', `The union ${union.junctionId} names a person twice.`, [union.junctionId]);
    }
    for (const id of union.partnerIds) {
      const list = partnerOf.get(id) ?? [];
      list.push(union.junctionId);
      if (list.length > 2) {
        fail('constraint', `${id} is a partner in more than two unions.`, [id]);
      }
      partnerOf.set(id, list);
      expected.add(`${id}\u0000${union.junctionId}`);
    }
    for (const id of union.childIds) {
      if (childOf.has(id)) {
        fail('constraint', `${id} is a child of more than one union.`, [id]);
      }
      childOf.set(id, union.junctionId);
      expected.add(`${union.junctionId}\u0000${id}`);
    }
  }
  const actual = new Set<string>();
  for (const edge of input.edges) {
    const key = `${edge.source}\u0000${edge.target}`;
    if (!expected.has(key)) {
      fail('invalid-input', `The connector ${edge.id} does not match a union.`, [edge.id]);
    }
    actual.add(key);
  }
  const missing = [...expected].filter((key) => !actual.has(key));
  if (missing.length > 0) {
    fail('invalid-input', `A union is missing its connector ${missing[0].replace('\u0000', ' → ')}.`, missing[0].split('\u0000'));
  }
  const byJunction = new Map(unions.map((union) => [union.junctionId, union]));
  const generation = new Map<string, number>();
  const people = input.units.map((unit) => unit.id).filter((id) => !junctions.has(id));
  for (const start of people) {
    if (generation.has(start)) {
      continue;
    }
    generation.set(start, 0);
    const queue = [start];
    for (let index = 0; index < queue.length; index += 1) {
      const id = queue[index];
      const level = generation.get(id) as number;
      const links: [string, number][] = [];
      for (const junction of partnerOf.get(id) ?? []) {
        const union = byJunction.get(junction) as (typeof unions)[number];
        union.partnerIds.forEach((partner) => links.push([partner, level]));
        union.childIds.forEach((child) => links.push([child, level + 1]));
      }
      const parentUnion = childOf.get(id);
      if (parentUnion) {
        const union = byJunction.get(parentUnion) as (typeof unions)[number];
        union.partnerIds.forEach((partner) => links.push([partner, level - 1]));
        union.childIds.forEach((sibling) => links.push([sibling, level]));
      }
      for (const [other, wanted] of links) {
        const known = generation.get(other);
        if (known === undefined) {
          generation.set(other, wanted);
          queue.push(other);
        } else if (known !== wanted) {
          fail('constraint', `The unions give ${other} two generations.`, [other]);
        }
      }
    }
  }
  const lowest = Math.min(...generation.values());
  const links = new Map<string, string[]>([...people, ...junctions].map((id) => [id, []]));
  for (const union of unions) {
    for (const partner of union.partnerIds) {
      (links.get(partner) as string[]).push(union.junctionId);
      (links.get(union.junctionId) as string[]).push(partner);
    }
  }
  const chains: string[][] = [];
  const inChain = new Set<string>();
  const walk = (start: string) => {
    const chain = [start];
    inChain.add(start);
    let current = start;
    for (;;) {
      const next = (links.get(current) as string[]).find((id) => !inChain.has(id));
      if (!next) {
        return chain;
      }
      chain.push(next);
      inChain.add(next);
      current = next;
    }
  };
  for (const id of [...people, ...junctions]) {
    if (!inChain.has(id) && (links.get(id) as string[]).length < 2) {
      chains.push(walk(id));
    }
  }
  const cycle = [...links.keys()].filter((id) => !inChain.has(id));
  if (cycle.length > 0) {
    fail('constraint', 'Partners form a cycle.', cycle);
  }
  const levels = new Map<number, string[][]>();
  for (const chain of chains) {
    const person = chain.find((id) => !junctions.has(id)) as string;
    const level = (generation.get(person) as number) - lowest;
    const list = levels.get(level) ?? [];
    list.push(chain);
    levels.set(level, list);
  }
  const depth = Math.max(0, ...levels.keys());
  const thickness: number[] = [];
  for (let level = 0; level <= depth; level += 1) {
    thickness[level] = Math.max(0, ...(levels.get(level) ?? []).flat().map((id) => mainSize(units.get(id) as DiagramLayoutUnit, settings.direction)));
  }
  const centres = new Map<string, Centre>();
  let main = 0;
  const separation = (left: string, right: string) => crossSize(units.get(left) as DiagramLayoutUnit, settings.direction) / 2 + crossSize(units.get(right) as DiagramLayoutUnit, settings.direction) / 2 + settings.nodeGap;
  const width = (chain: readonly string[]) => chain.slice(1).reduce((sum, id, index) => sum + separation(chain[index], id), 0);
  for (let level = 0; level <= depth; level += 1) {
    const list = levels.get(level) ?? [];
    const wanted = list.map((chain, index) => {
      const parents = chain.map((id) => childOf.get(id)).filter((junction): junction is string => !!junction && centres.has(junction));
      return { chain, index, at: parents.length > 0 ? parents.reduce((sum, junction) => sum + (centres.get(junction) as Centre).cross, 0) / parents.length : Number.NaN };
    });
    let free = 0;
    const placed = wanted.filter((entry) => !Number.isNaN(entry.at)).sort((left, right) => left.at - right.at || left.index - right.index);
    const loose = wanted.filter((entry) => Number.isNaN(entry.at));
    let cursor = -Infinity;
    for (const entry of [...placed, ...loose]) {
      const span = width(entry.chain);
      const firstSize = crossSize(units.get(entry.chain[0]) as DiagramLayoutUnit, settings.direction) / 2;
      let start = Number.isNaN(entry.at) ? (cursor === -Infinity ? free : cursor) : entry.at - span / 2;
      if (cursor !== -Infinity) {
        start = Math.max(start, cursor + settings.nodeGap + firstSize);
      }
      let at = start;
      entry.chain.forEach((id, index) => {
        if (index > 0) {
          at += separation(entry.chain[index - 1], id);
        }
        centres.set(id, { cross: at, main: main + thickness[level] / 2 });
      });
      cursor = at + crossSize(units.get(entry.chain[entry.chain.length - 1]) as DiagramLayoutUnit, settings.direction) / 2;
      free = cursor + settings.nodeGap;
    }
    main += thickness[level] + settings.rankGap;
    yield { phase: 'coordinates', completed: level + 1, total: depth + 1 };
  }
  const groups = components(
    input.units.map((unit) => unit.id),
    input.edges.map((edge) => [edge.source, edge.target] as const),
  );
  return finish(input, placeCentres(units, centres, settings.direction), { groups, componentGap: settings.componentGap });
}

const DOMAIN_CAPABILITIES = { directions: ALL_DIRECTIONS, cycles: false, disconnected: true, compounds: 'rigid-scoped', measuredBodies: true, portsAndLabels: false, pinned: true, incremental: true, maxUnits: 2_000, maxEdges: 10_000 } as const;

/** Bracket layout: entrants advance through matches to a final; `bracket.leafOrder` sets the seed slots. */
export const bracketDiagramLayout: DiagramLayoutProvider = {
  id: 'bracket',
  capabilities: DOMAIN_CAPABILITIES,
  optionKeys: ['bracket'],
  create: (input) => run(input, () => bracket(input)),
};

/** Family layout: partners side by side with their union between them, children a generation further. */
export const familyDiagramLayout: DiagramLayoutProvider = {
  id: 'family',
  capabilities: DOMAIN_CAPABILITIES,
  optionKeys: ['family'],
  create: (input) => run(input, () => family(input)),
};

