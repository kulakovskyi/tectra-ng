import type { DiagramLayoutEdge, DiagramLayoutInput, DiagramLayoutProvider, DiagramLayoutResult } from './layout.types';
import { bracketDiagramLayout, familyDiagramLayout } from './domain';
import { forceDiagramLayout, seededRandom, separate } from './force';
import { layeredDiagramLayout } from './layered';
import { createDiagramFunnelGeometry, specializedDiagramLayout } from './specialized';
import { structuredDiagramLayout } from './structured';
import { adjacency, checkOptions, components, everyUnitOnce, failed, finish, firstOverlap, idSet, packComponents, sortedBy } from './support';
import { mindMapDiagramLayout, radialDiagramLayout, treeDiagramLayout, treeOffsets } from './tree';
import { vennDiagramLayout } from './venn';
import { drain, layoutInput, unit } from './spec-helpers';

function at(result: DiagramLayoutResult, id: string): { x: number; y: number } {
  const position = result.positions.find((entry) => entry.id === id);
  if (!position) {
    throw new Error(`no ${id}`);
  }
  return { x: position.x, y: position.y };
}

function ok(provider: DiagramLayoutProvider, input: DiagramLayoutInput): DiagramLayoutResult {
  const { result } = drain(provider, input);
  expect(result.diagnostics).toEqual([]);
  const map = new Map(result.positions.map((position) => [position.id, position]));
  if (provider !== vennDiagramLayout) {
    expect(firstOverlap(input.units, map)).toBeNull();
  }
  return result;
}

function problem(provider: DiagramLayoutProvider, input: DiagramLayoutInput): { code: string; message: string } {
  const { result } = drain(provider, input);
  expect(result.positions).toEqual([]);
  return result.diagnostics[0];
}

const chain = ['a', 'b', 'c', 'd'].map((id, index) => unit(id, index * 10, 0));

describe('shared layout support', () => {
  it('reads options, rejects what a provider does not take and checks gaps', () => {
    expect(checkOptions(layeredDiagramLayout, {})).toEqual({ direction: 'down', rankGap: 64, nodeGap: 32, componentGap: 96, incremental: false });
    expect(() => checkOptions(layeredDiagramLayout, { force: {} })).toThrow('does not take the force option');
    expect(() => checkOptions(layeredDiagramLayout, { rankGap: -1 })).toThrow('rankGap must be');
    expect(() => checkOptions(structuredDiagramLayout, { incremental: true })).toThrow('incremental runs');
    expect(() => checkOptions(forceDiagramLayout, { direction: 'up' }, ['direction'])).toThrow('direction option');
    expect(checkOptions(forceDiagramLayout, { direction: undefined }).direction).toBe('down');
    expect(() => checkOptions({ ...layeredDiagramLayout, capabilities: { ...layeredDiagramLayout.capabilities, directions: ['right'] } }, { direction: 'down' })).toThrow('down direction');
  });

  it('groups components, packs them and sorts stably', () => {
    expect(components(['a', 'b', 'c', 'd'], [['a', 'b'], ['c', 'd'], ['b', 'a']])).toEqual([['a', 'b'], ['c', 'd']]);
    const units = new Map(['a', 'b'].map((id) => [id, unit(id)]));
    const centres = new Map([
      ['a', { cross: 0, main: 0 }],
      ['b', { cross: 0, main: 0 }],
    ]);
    packComponents([['a'], ['b']], centres, units, 'right', 10);
    expect((centres.get('b')?.cross ?? 0) - (centres.get('a')?.cross ?? 0)).toBe(50);
    packComponents([['a']], centres, units, 'down', 10);
    expect(sortedBy(['x', 'y', 'z'], (value) => (value === 'z' ? 0 : 1))).toEqual(['z', 'x', 'y']);
    expect(failed(layoutInput([]), new Error('boom')).diagnostics[0]).toEqual({ code: 'execution', message: 'boom' });
    expect(failed(layoutInput([]), 'odd').diagnostics[0].message).toBe('The layout failed.');
  });

  it('falls back to the first direction, checks finishing input and validates id lists', () => {
    const rightOnly = { ...layeredDiagramLayout, capabilities: { ...layeredDiagramLayout.capabilities, directions: ['right' as const] } };
    expect(checkOptions(rightOnly, {}).direction).toBe('right');
    expect(() => finish(layoutInput([unit('a')]), new Map())).toThrow('did not place every node');
    const pins = layoutInput([unit('a', 0, 0, 100, 40, { fixed: true }), unit('b', 0, 100, 100, 40, { fixed: true })]);
    expect(() => finish(pins, new Map([['a', { x: 0, y: 0 }], ['b', { x: 0, y: 300 }]]))).toThrow('pinned nodes');
    const mixed = layoutInput([unit('a', 0, 0, 100, 40, { fixed: true }), unit('b')]);
    expect(finish(mixed, new Map([['a', { x: 0, y: 0 }], ['b', { x: 0, y: 0 }]]), { groups: [['a'], ['b']] }).positions[1]).toEqual({ id: 'b', x: 196, y: 0 });
    expect(adjacency(layoutInput(chain, [['a', 'b'], ['a', 'b'], ['a', 'a']])).outgoing.get('a')).toEqual(['b']);
    expect(() => idSet(['a', 'a'], layoutInput(chain), 'list')).toThrow('names a twice');
    expect(() => everyUnitOnce([], layoutInput(chain), 'list')).toThrow('misses a, b, c…');
  });

  it('finds overlaps and ignores empty boxes', () => {
    const units = [unit('a'), unit('b', 50), unit('c', 300, 0, 0, 0)];
    expect(firstOverlap(units, new Map())).toEqual(['a', 'b']);
    expect(firstOverlap([unit('a'), unit('b', 100)], new Map())).toBeNull();
    expect(firstOverlap([unit('a'), unit('b', 0, 0, 0, 0)], new Map())).toBeNull();
  });
});

describe('layered layout', () => {
  it('ranks a chain in every direction and reports its phases', () => {
    const down = drain(layeredDiagramLayout, layoutInput(chain, [['a', 'b'], ['b', 'c'], ['c', 'd']]));
    expect(down.phases).toEqual(expect.arrayContaining(['cycles', 'ranks', 'coordinates']));
    expect(at(down.result, 'b').y - at(down.result, 'a').y).toBe(104);
    expect(at(down.result, 'a')).toEqual({ x: 0, y: 0 });
    const up = ok(layeredDiagramLayout, layoutInput(chain, [['a', 'b'], ['b', 'c'], ['c', 'd']], { direction: 'up' }));
    expect(at(up, 'a').y).toBeGreaterThan(at(up, 'b').y);
    const right = ok(layeredDiagramLayout, layoutInput(chain, [['a', 'b'], ['b', 'c'], ['c', 'd']], { direction: 'right', rankGap: 20 }));
    expect(at(right, 'b').x - at(right, 'a').x).toBe(120);
    const left = ok(layeredDiagramLayout, layoutInput(chain, [['a', 'b']], { direction: 'left' }));
    expect(at(left, 'a').x).toBeGreaterThan(at(left, 'b').x);
  });

  it('breaks cycles, keeps branches apart, routes long edges through dummies and reserves label space', () => {
    const units = ['a', 'b', 'c', 'd', 'e'].map((id) => unit(id));
    const edges: DiagramLayoutEdge[] = [
      { id: 'ab', source: 'a', target: 'b', sourceOrder: 0.1 },
      { id: 'ac', source: 'a', target: 'c', sourceOrder: 0.9, targetOrder: 0.5 },
      { id: 'bd', source: 'b', target: 'd', label: { width: 60, height: 90 } },
      { id: 'cd', source: 'c', target: 'd' },
      { id: 'da', source: 'd', target: 'a' },
      { id: 'ae', source: 'a', target: 'e', label: { width: 200, height: 20 } },
      { id: 'ab2', source: 'a', target: 'b' },
      { id: 'self', source: 'a', target: 'a' },
    ];
    const result = ok(layeredDiagramLayout, layoutInput(units, edges));
    expect(result.reversedEdges).toEqual(['da']);
    expect(at(result, 'b').y).toBe(at(result, 'c').y);
    expect(at(result, 'b').x).toBeLessThan(at(result, 'c').x);
    expect(at(result, 'd').y - at(result, 'b').y).toBeGreaterThanOrEqual(40 + 90 + 16);
  });

  it('reorders ranks to remove crossings', () => {
    const units = ['s1', 's2', 's3', 't1', 't2'].map((id) => unit(id));
    const result = ok(
      layeredDiagramLayout,
      layoutInput(units, [
        ['s1', 't1'],
        ['s1', 't2'],
        ['s2', 't1'],
        ['s3', 't2'],
      ]),
    );
    expect(at(result, 's2').x).toBeLessThan(at(result, 's1').x);
    expect(at(result, 's1').x).toBeLessThan(at(result, 's3').x);
  });

  it('keeps long edges straight when incremental and reserves label space across directions', () => {
    const units = ['a', 'b', 'c', 'd', 'e'].map((id, index) => unit(id, 0, index * 80));
    const links: [string, string][] = [
      ['a', 'b'],
      ['b', 'c'],
      ['c', 'd'],
      ['d', 'e'],
      ['a', 'e'],
    ];
    expect(ok(layeredDiagramLayout, layoutInput(units, links, { incremental: true })).positions).toHaveLength(5);
    const labelled: DiagramLayoutEdge[] = [...links.slice(0, 4).map(([source, target], index) => ({ id: `l${index}`, source, target })), { id: 'long', source: 'a', target: 'e', label: { width: 300, height: 20 } }];
    const right = ok(layeredDiagramLayout, layoutInput(units, labelled, { direction: 'right' }));
    expect(at(right, 'c').x - at(right, 'b').x).toBeGreaterThanOrEqual(100 + 300 + 16 - 1);
  });

  it('reduces crossings', () => {
    const units = ['a', 'b', 'c', 'd', 'x', 'y', 'z', 'w'].map((id) => unit(id));
    const result = ok(
      layeredDiagramLayout,
      layoutInput(units, [
        ['a', 'w'],
        ['b', 'z'],
        ['c', 'y'],
        ['d', 'x'],
      ]),
    );
    const order = ['x', 'y', 'z', 'w'].sort((left, right) => at(result, left).x - at(result, right).x);
    expect(order).toEqual(['w', 'z', 'y', 'x'].reverse().reverse());
  });

  it('keeps the current order when incremental and packs unconnected parts', () => {
    const units = [unit('root', 0, 0), unit('left', 400, 200), unit('right', 0, 200), unit('alone', 900, 900)];
    const incremental = ok(
      layeredDiagramLayout,
      layoutInput(
        units,
        [
          ['root', 'left'],
          ['root', 'right'],
        ],
        { incremental: true },
      ),
    );
    expect(at(incremental, 'right').x).toBeLessThan(at(incremental, 'left').x);
    const fresh = ok(
      layeredDiagramLayout,
      layoutInput(
        units,
        [
          ['root', 'left'],
          ['root', 'right'],
          ['root', 'alone'],
        ],
        { incremental: true },
      ),
    );
    expect(at(fresh, 'alone').y).toBe(at(fresh, 'left').y);
    const dummy = ok(
      layeredDiagramLayout,
      layoutInput(
        [unit('a', 0, 0), unit('b', 0, 100), unit('c', 0, 200)],
        [
          ['a', 'b'],
          ['b', 'c'],
          ['a', 'c'],
        ],
        { incremental: true },
      ),
    );
    expect(at(dummy, 'c').y).toBeGreaterThan(at(dummy, 'b').y);
  });

  it('keeps pins in place and fails when pins disagree or a budget is passed', () => {
    const pinned = [unit('a', 500, 500, 100, 40, { fixed: true }), unit('b')];
    const result = ok(layeredDiagramLayout, layoutInput(pinned, [['a', 'b']]));
    expect(at(result, 'a')).toEqual({ x: 500, y: 500 });
    expect(at(result, 'b')).toEqual({ x: 500, y: 604 });
    const clash = [unit('a', 0, 0, 100, 40, { fixed: true }), unit('b', 0, 0, 100, 40, { fixed: true })];
    expect(problem(layeredDiagramLayout, layoutInput(clash, [['a', 'b']])).code).toBe('constraint');
    const overlapping = [unit('a', 0, 0, 100, 40, { fixed: true }), unit('b', 0, 0, 100, 40, { fixed: true }), unit('c')];
    expect(problem(layeredDiagramLayout, layoutInput(overlapping)).message).toContain('overlap');
    const moved = ok(layeredDiagramLayout, layoutInput([unit('a', 0, 0, 100, 40, { fixed: true }), unit('b', 0, 0)], []));
    expect(at(moved, 'b').x).toBeGreaterThanOrEqual(100);
    const big = Array.from({ length: 10_001 }, (_, index) => unit(`n${index}`));
    expect(problem(layeredDiagramLayout, layoutInput(big)).code).toBe('budget');
  });

  it('fits a fixed container or reports that it cannot', () => {
    const inside = ok(layeredDiagramLayout, layoutInput([unit('a', 50, 50), unit('b', 50, 50)], [['a', 'b']], {}, { container: { id: 'box', inner: { x: 12, y: 12, width: 400, height: 400 } } }));
    expect(at(inside, 'a')).toEqual({ x: 12, y: 12 });
    expect(problem(layeredDiagramLayout, layoutInput([unit('a'), unit('b')], [['a', 'b']], {}, { container: { id: 'box', inner: { x: 0, y: 0, width: 100, height: 60 } } })).message).toContain('container');
    expect(problem(layeredDiagramLayout, layoutInput([unit('a', 2e9, 0, 100, 40, { fixed: true })])).code).toBe('budget');
  });
});

describe('tree layouts', () => {
  const tree = ['root', 'a', 'b', 'a1', 'a2', 'b1'].map((id) => unit(id));
  const edges: [string, string][] = [
    ['root', 'a'],
    ['root', 'b'],
    ['a', 'a1'],
    ['a', 'a2'],
    ['b', 'b1'],
  ];

  it('centres parents over their subtrees', () => {
    const result = ok(treeDiagramLayout, layoutInput(tree, edges));
    expect(at(result, 'a').x).toBe((at(result, 'a1').x + at(result, 'a2').x) / 2);
    expect(at(result, 'root').x).toBe((at(result, 'a').x + at(result, 'b').x) / 2);
    expect(at(result, 'a1').y - at(result, 'a').y).toBe(104);
    expect(treeOffsets('x', new Map(), () => 10, 5).size).toBe(0);
  });

  it('keeps sibling order by position when incremental and packs forests', () => {
    const moved = tree.map((entry) => (entry.id === 'b' ? unit('b', 0, -500) : entry));
    const result = ok(treeDiagramLayout, layoutInput([...moved, unit('other', -900)], edges, { incremental: true, direction: 'right' }));
    expect(at(result, 'b').y).toBeLessThan(at(result, 'a').y);
  });

  it('rejects joins and cycles', () => {
    expect(problem(treeDiagramLayout, layoutInput(chain, [['a', 'c'], ['b', 'c']])).message).toContain('one parent');
    expect(problem(treeDiagramLayout, layoutInput(chain, [['a', 'b'], ['b', 'a']])).message).toContain('cycles');
  });

  it('puts mind map branches on two sides', () => {
    const result = ok(mindMapDiagramLayout, layoutInput(tree, edges, { direction: 'right', branchSides: { a: 'opposite' } }));
    expect(at(result, 'a').x).toBeLessThan(at(result, 'root').x);
    expect(at(result, 'b').x).toBeGreaterThan(at(result, 'root').x);
    const balanced = ok(mindMapDiagramLayout, layoutInput([...tree, unit('c'), unit('lone')], [...edges, ['root', 'c']]));
    expect(at(balanced, 'b').y).toBeLessThan(at(balanced, 'root').y);
    expect(problem(mindMapDiagramLayout, layoutInput(tree, edges, { branchSides: { a1: 'primary' } })).message).toContain('not a child of a root');
    expect(problem(mindMapDiagramLayout, layoutInput(tree, edges, { branchSides: { a: 'middle' as 'primary' } })).message).toContain('primary or opposite');
  });

  it('places generations on rings', () => {
    const result = ok(radialDiagramLayout, layoutInput([...tree, unit('second')], edges, { direction: 'left' }));
    const centre = (id: string) => ({ x: at(result, id).x + 50, y: at(result, id).y + 20 });
    const distance = (id: string) => Math.hypot(centre(id).x - centre('root').x, centre(id).y - centre('root').y);
    expect(Math.abs(distance('a') - distance('b'))).toBeLessThan(0.01);
    expect(distance('a1')).toBeGreaterThan(distance('a'));
  });
});

describe('force layout', () => {
  const units = ['a', 'b', 'c', 'd', 'e'].map((id) => unit(id));
  const edges: [string, string][] = [
    ['a', 'b'],
    ['b', 'c'],
    ['c', 'a'],
    ['d', 'e'],
  ];

  it('is repeatable for a seed and separates every node', () => {
    const first = ok(forceDiagramLayout, layoutInput(units, edges, { force: { seed: 7 } }));
    const second = ok(forceDiagramLayout, layoutInput(units, edges, { force: { seed: 7 } }));
    const third = ok(forceDiagramLayout, layoutInput(units, edges, { force: { seed: 8, iterations: 20, idealLength: 80, convergence: 0 } }));
    expect(first.positions).toEqual(second.positions);
    expect(third.positions).not.toEqual(first.positions);
    expect(seededRandom(1)()).toBe(seededRandom(1)());
  });

  it('keeps pins, starts from the current positions when incremental and rejects ranked options', () => {
    const pinned = units.map((entry) => (entry.id === 'a' ? unit('a', 300, 300, 100, 40, { fixed: true }) : entry));
    const result = ok(forceDiagramLayout, layoutInput(pinned, edges));
    expect(at(result, 'a')).toEqual({ x: 300, y: 300 });
    const spread = units.map((entry, index) => unit(entry.id, index * 300, 0));
    expect(ok(forceDiagramLayout, layoutInput(spread, edges, { incremental: true, force: { iterations: 1 } })).positions).toHaveLength(5);
    expect(problem(forceDiagramLayout, layoutInput(units, edges, { direction: 'right' })).code).toBe('unsupported');
    expect(problem(forceDiagramLayout, layoutInput(units, edges, { force: { iterations: 0 } })).message).toContain('force.iterations');
    expect(problem(forceDiagramLayout, layoutInput(units, edges, { force: { seed: 1.5 } })).message).toContain('integer');
  });

  it('separates bodies and reports what it cannot separate', () => {
    const bodies = [
      { id: 'a', x: 0, y: 0, width: 10, height: 10, fixed: false },
      { id: 'b', x: 0, y: 0, width: 10, height: 10, fixed: false },
      { id: 'c', x: 2, y: 0, width: 10, height: 10, fixed: true },
      { id: 'd', x: 40, y: 1, width: 10, height: 40, fixed: false },
      { id: 'e', x: 40, y: 0, width: 40, height: 10, fixed: false },
    ];
    expect(separate(bodies, 2, 200)).toBe(true);
    const stuck = [
      { id: 'a', x: 0, y: 0, width: 10, height: 10, fixed: true },
      { id: 'b', x: 0, y: 0, width: 10, height: 10, fixed: true },
      { id: 'c', x: 0, y: 0, width: 10, height: 10, fixed: false },
    ];
    expect(separate(stuck, 0, 0)).toBe(false);
    const overlap = [unit('a', 0, 0, 100, 40, { fixed: true }), unit('b', 0, 0, 100, 40, { fixed: true }), unit('c')];
    expect(problem(forceDiagramLayout, layoutInput(overlap, [['a', 'c']])).code).toBe('constraint');
  });

  it('stops at its work budget', () => {
    const crowd = Array.from({ length: 2_000 }, (_, index) => unit(`n${index}`, 0, 0, 1, 1, { fixed: index > 0 }));
    const star = crowd.slice(1).map((entry) => ['n0', entry.id] as [string, string]);
    expect(problem(forceDiagramLayout, layoutInput(crowd, star, { force: { idealLength: 10_000, iterations: 500, convergence: 0 } })).code).toBe('budget');
  }, 60_000);
});

describe('domain layouts', () => {
  const entrants = ['p1', 'p2', 'p3', 'p4', 'm1', 'm2', 'final'].map((id) => unit(id));
  const advances: [string, string][] = [
    ['p1', 'm1'],
    ['p2', 'm1'],
    ['p3', 'm2'],
    ['p4', 'm2'],
    ['m1', 'final'],
    ['m2', 'final'],
  ];

  it('lays a bracket towards its final in seed order', () => {
    const result = ok(bracketDiagramLayout, layoutInput(entrants, advances, { direction: 'right', bracket: { leafOrder: ['p3', 'p4', 'p1', 'p2'] } }));
    expect(at(result, 'final').x).toBeGreaterThan(at(result, 'm1').x);
    expect(at(result, 'p3').y).toBeLessThan(at(result, 'p1').y);
    const bye = ok(bracketDiagramLayout, layoutInput([...entrants, unit('late')], [...advances.slice(0, 5), ['late', 'final']]));
    expect(bye.positions).toHaveLength(8);
    const moved = entrants.map((entry) => (entry.id === 'p2' ? unit('p2', -400) : entry));
    expect(at(ok(bracketDiagramLayout, layoutInput(moved, advances, { incremental: true })), 'p2').x).toBeLessThan(at(ok(bracketDiagramLayout, layoutInput(moved, advances, { incremental: true })), 'p1').x);
  });

  it('rejects brackets that do not advance one way', () => {
    expect(problem(bracketDiagramLayout, layoutInput(entrants, [...advances, ['p1', 'm2']])).message).toContain('more than one match');
    expect(problem(bracketDiagramLayout, layoutInput([...entrants, unit('p5')], [...advances, ['p5', 'm1']])).message).toContain('more than two inputs');
    expect(problem(bracketDiagramLayout, layoutInput(chain, [['a', 'b'], ['b', 'a']])).message).toContain('cycle');
    expect(problem(bracketDiagramLayout, layoutInput(entrants, advances, { bracket: { leafOrder: ['p1', 'p2', 'p3'] } })).message).toContain('every entrant');
    expect(problem(bracketDiagramLayout, layoutInput(entrants, advances, { bracket: { leafOrder: ['p1', 'p3', 'p2', 'p4'] } })).message).toContain('not next to each other');
    expect(problem(bracketDiagramLayout, layoutInput(entrants, advances, { incremental: true, bracket: { leafOrder: ['p1', 'p2', 'p3', 'p4'] } })).code).toBe('unsupported');
  });

  const people = ['alex', 'riley', 'casey', 'sam', 'taylor', 'morgan'].map((id) => unit(id));
  const junctions = ['u1', 'u2'].map((id) => unit(id, 0, 0, 12, 12));
  const unions = [
    { junctionId: 'u1', partnerIds: ['alex', 'riley'], childIds: ['sam'] },
    { junctionId: 'u2', partnerIds: ['riley', 'casey'], childIds: ['taylor'] },
  ];
  const familyEdges: [string, string][] = [
    ['alex', 'u1'],
    ['riley', 'u1'],
    ['u1', 'sam'],
    ['riley', 'u2'],
    ['casey', 'u2'],
    ['u2', 'taylor'],
  ];

  it('aligns partners and their unions and puts children a generation further', () => {
    const result = ok(familyDiagramLayout, layoutInput([...people, ...junctions], familyEdges, { family: { unions } }));
    expect(at(result, 'alex').y).toBe(at(result, 'riley').y);
    expect(at(result, 'sam').y).toBeGreaterThan(at(result, 'alex').y);
    expect(at(result, 'u1').x).toBeGreaterThan(at(result, 'alex').x);
    expect(at(result, 'u1').x).toBeLessThan(at(result, 'riley').x);
    const single = ok(familyDiagramLayout, layoutInput([unit('mum'), unit('kid'), unit('kid2'), unit('j', 0, 0, 12, 12)], [['mum', 'j'], ['j', 'kid'], ['j', 'kid2']], { direction: 'right', family: { unions: [{ junctionId: 'j', partnerIds: ['mum'], childIds: ['kid', 'kid2'] }] } }));
    expect(at(single, 'kid').x).toBeGreaterThan(at(single, 'mum').x);
  });

  it('rejects unions that contradict themselves or their connectors', () => {
    const all = [...people, ...junctions];
    expect(problem(familyDiagramLayout, layoutInput(all, familyEdges)).message).toContain('family.unions');
    expect(problem(familyDiagramLayout, layoutInput(all, familyEdges, { family: { unions: [{ junctionId: 'u1', partnerIds: [], childIds: [] }] } })).message).toContain('one or two partners');
    expect(problem(familyDiagramLayout, layoutInput(all, familyEdges, { family: { unions: [{ junctionId: 'u1', partnerIds: ['ghost'], childIds: [] }] } })).message).toContain('not a person');
    expect(problem(familyDiagramLayout, layoutInput(all, familyEdges, { family: { unions: [{ junctionId: 'u1', partnerIds: ['alex'], childIds: ['alex'] }] } })).message).toContain('twice');
    expect(problem(familyDiagramLayout, layoutInput(all, familyEdges, { family: { unions: [...unions, { junctionId: 'u3', partnerIds: ['riley'], childIds: [] }] } })).message).toContain('not a node');
    const three = [...all, unit('u3', 0, 0, 12, 12)];
    expect(problem(familyDiagramLayout, layoutInput(three, [...familyEdges, ['riley', 'u3']], { family: { unions: [...unions, { junctionId: 'u3', partnerIds: ['riley'], childIds: [] }] } })).message).toContain('more than two unions');
    expect(problem(familyDiagramLayout, layoutInput(three, [...familyEdges, ['morgan', 'u3'], ['u3', 'sam']], { family: { unions: [...unions, { junctionId: 'u3', partnerIds: ['morgan'], childIds: ['sam'] }] } })).message).toContain('more than one union');
    expect(problem(familyDiagramLayout, layoutInput(all, [...familyEdges, ['sam', 'morgan']], { family: { unions } })).message).toContain('does not match');
    expect(problem(familyDiagramLayout, layoutInput(all, familyEdges.slice(1), { family: { unions } })).message).toContain('missing');
    expect(problem(familyDiagramLayout, layoutInput([...all, unit('u3', 0, 0, 12, 12)], [...familyEdges, ['sam', 'u3'], ['u3', 'alex']], { family: { unions: [...unions, { junctionId: 'u3', partnerIds: ['sam'], childIds: ['alex'] }] } })).message).toContain('two generations');
    const ring = ['p', 'q', 'r'].map((id) => unit(id));
    const knots = ['k1', 'k2', 'k3'].map((id) => unit(id, 0, 0, 12, 12));
    expect(
      problem(
        familyDiagramLayout,
        layoutInput(
          [...ring, ...knots],
          [
            ['p', 'k1'],
            ['q', 'k1'],
            ['q', 'k2'],
            ['r', 'k2'],
            ['r', 'k3'],
            ['p', 'k3'],
          ],
          {
            family: {
              unions: [
                { junctionId: 'k1', partnerIds: ['p', 'q'], childIds: [] },
                { junctionId: 'k2', partnerIds: ['q', 'r'], childIds: [] },
                { junctionId: 'k3', partnerIds: ['r', 'p'], childIds: [] },
              ],
            },
          },
        ),
      ).message,
    ).toContain('cycle');
  });
});

describe('structured layouts', () => {
  const four = ['a', 'b', 'c', 'd'].map((id) => unit(id));

  it('places grid cells, keeps holes and checks slots', () => {
    const slots = [
      { id: 'a', row: 0, column: 0 },
      { id: 'b', row: 0, column: 2 },
      { id: 'c', row: 1, column: 0 },
      { id: 'd', row: 2, column: 1 },
    ];
    const result = ok(structuredDiagramLayout, layoutInput(four, [], { structured: { kind: 'grid', rows: 3, columns: 3, slots } }));
    expect(at(result, 'b').x - at(result, 'a').x).toBe(264);
    expect(at(result, 'c').y - at(result, 'a').y).toBe(104);
    expect(problem(structuredDiagramLayout, layoutInput(four, [], { structured: { kind: 'grid', rows: 0, columns: 3, slots } })).message).toContain('structured.rows');
    expect(problem(structuredDiagramLayout, layoutInput(four, [], { structured: { kind: 'grid', rows: 3, columns: 3, slots: slots.map((slot) => ({ ...slot, row: 0, column: 0 })) } })).message).toContain('share');
    expect(problem(structuredDiagramLayout, layoutInput(four, [], { structured: { kind: 'grid', rows: 3, columns: 3, slots: slots.slice(1) } })).message).toContain('misses');
    expect(problem(structuredDiagramLayout, layoutInput(four, [], { structured: { kind: 'grid', rows: 1, columns: 1, slots: Array.from({ length: 2001 }, (_, index) => ({ id: `s${index}`, row: 0, column: 0 })) } })).code).toBe('budget');
    expect(problem(structuredDiagramLayout, layoutInput(four, [], { structured: { kind: 'grid', rows: 3, columns: 3, slots }, componentGap: 4 })).code).toBe('unsupported');
    expect(problem(structuredDiagramLayout, layoutInput(four)).message).toContain('structured options');
    expect(problem(structuredDiagramLayout, layoutInput(four, [], { structured: { kind: 'wave' } as never })).message).toContain('no wave kind');
  });

  it('maps timeline events to time and stacks clashes on tracks', () => {
    const events = [
      { id: 'a', time: 2020, lane: 0 },
      { id: 'b', time: 2020.2, lane: 0 },
      { id: 'c', time: 2022, lane: 0 },
      { id: 'd', time: 2021, lane: 2 },
    ];
    const result = ok(structuredDiagramLayout, layoutInput(four, [], { direction: 'right', structured: { kind: 'timeline', origin: 2018, scale: 140, events } }));
    expect(at(result, 'c').x - at(result, 'a').x).toBeCloseTo(280);
    expect(at(result, 'b').y).toBeGreaterThan(at(result, 'a').y);
    expect(at(result, 'd').y).toBeGreaterThan(at(result, 'b').y);
    expect(problem(structuredDiagramLayout, layoutInput(four, [], { rankGap: 4, structured: { kind: 'timeline', origin: 0, scale: 1, events } })).code).toBe('unsupported');
    expect(problem(structuredDiagramLayout, layoutInput(four, [], { structured: { kind: 'timeline', origin: Number.NaN, scale: 1, events } })).message).toContain('origin');
    expect(problem(structuredDiagramLayout, layoutInput(four, [], { structured: { kind: 'timeline', origin: 0, scale: 0, events } })).message).toContain('scale');
    expect(problem(structuredDiagramLayout, layoutInput(four, [], { structured: { kind: 'timeline', origin: 0, scale: 1, events: events.map((event) => ({ ...event, time: Number.NaN })) } })).message).toContain('finite');
    expect(problem(structuredDiagramLayout, layoutInput(four, [], { structured: { kind: 'timeline', origin: 0, scale: 1, events: Array.from({ length: 2001 }, (_, index) => ({ id: `e${index}`, time: 0, lane: 0 })) } })).code).toBe('budget');
  });

  it('turns serpentine rows and keeps the path order', () => {
    const order = ['a', 'b', 'c', 'd'];
    const result = ok(structuredDiagramLayout, layoutInput(four, [], { structured: { kind: 'serpentine', order, wrap: 3 } }));
    expect(at(result, 'd').x).toBe(at(result, 'c').x);
    expect(at(result, 'd').y).toBeGreaterThan(at(result, 'c').y);
    expect(problem(structuredDiagramLayout, layoutInput(four, [], { structured: { kind: 'serpentine', order, wrap: 0 } })).message).toContain('wrap');
    expect(problem(structuredDiagramLayout, layoutInput(four, [], { structured: { kind: 'serpentine', order: Array.from({ length: 2001 }, (_, index) => `x${index}`), wrap: 2 } })).code).toBe('budget');
  });

  it('lays neural layers, centres them and reports recurrent connectors on request', () => {
    const net = ['i1', 'i2', 'h1', 'h2', 'o'].map((id) => unit(id));
    const layers = [['i1', 'i2'], ['h1', 'h2'], ['o']];
    const links: [string, string][] = [
      ['i1', 'h1'],
      ['i2', 'h2'],
      ['h1', 'o'],
      ['h2', 'o'],
      ['i1', 'o'],
      ['o', 'h1'],
    ];
    const result = ok(structuredDiagramLayout, layoutInput(net, links, { structured: { kind: 'neural', layers } }));
    expect(at(result, 'o').x + 50).toBeCloseTo((at(result, 'h1').x + at(result, 'h2').x + 100) / 2);
    expect(problem(structuredDiagramLayout, layoutInput(net, links, { structured: { kind: 'neural', layers, recurrent: 'reject' } })).message).toContain('goes back');
    expect(problem(structuredDiagramLayout, layoutInput(net, [...links, ['h1', 'h2']], { structured: { kind: 'neural', layers, recurrent: 'reject' } })).message).toContain('connectors go back');
    expect(problem(structuredDiagramLayout, layoutInput(net, links, { structured: { kind: 'neural', layers, recurrent: 'maybe' as 'allow' } })).message).toContain('recurrent');
    expect(problem(structuredDiagramLayout, layoutInput(net, links, { structured: { kind: 'neural', layers: Array.from({ length: 2001 }, () => []) } })).code).toBe('budget');
  });
});

describe('specialized layouts', () => {
  const stages = ['a', 'b', 'c', 'd', 'e'].map((id) => unit(id, 0, 0, 60, 60));

  it('winds a spiral both ways', () => {
    const order = ['a', 'b', 'c', 'd', 'e'];
    const clockwise = ok(specializedDiagramLayout, layoutInput(stages, [], { direction: 'right', specialized: { kind: 'spiral', order } }));
    const counter = ok(specializedDiagramLayout, layoutInput(stages, [], { direction: 'right', specialized: { kind: 'spiral', order, clockwise: false } }));
    expect(clockwise.positions).not.toEqual(counter.positions);
    expect(problem(specializedDiagramLayout, layoutInput(stages, [], { rankGap: 4, specialized: { kind: 'spiral', order } })).code).toBe('unsupported');
    expect(problem(specializedDiagramLayout, layoutInput(stages)).message).toContain('specialized options');
    expect(problem(specializedDiagramLayout, layoutInput(stages, [], { specialized: { kind: 'cone' } as never })).message).toContain('no cone kind');
  });

  it('stops a spiral that runs out of places', () => {
    const crowd = Array.from({ length: 500 }, (_, index) => unit(`n${index}`, 0, 0, 3000, 3000));
    expect(problem(specializedDiagramLayout, layoutInput(crowd, [], { nodeGap: 0, specialized: { kind: 'spiral', order: crowd.map((entry) => entry.id) } })).code).toBe('budget');
  });

  it('stacks funnel stages', () => {
    const result = ok(specializedDiagramLayout, layoutInput(stages.slice(0, 3), [], { specialized: { kind: 'funnel', order: ['a', 'b', 'c'] } }));
    expect(at(result, 'b').y - at(result, 'a').y).toBe(124);
  });

  it('builds a fishbone with alternating branches and checks its connectors', () => {
    const nodes = ['tail', 'effect', 's1', 'cat1', 'cause1', 'j1', 's2', 'cat2'].map((id) => unit(id, 0, 0, 80, 30));
    const options = { kind: 'fishbone' as const, tailId: 'tail', effectId: 'effect', branches: [{ junctionId: 's1', categoryId: 'cat1', causes: [{ id: 'cause1', junctionId: 'j1' }] }, { junctionId: 's2', categoryId: 'cat2', causes: [] }] };
    const edges: [string, string][] = [
      ['tail', 's1'],
      ['s1', 's2'],
      ['s2', 'effect'],
      ['cat1', 'j1'],
      ['j1', 's1'],
      ['cause1', 'j1'],
      ['cat2', 's2'],
    ];
    const result = ok(specializedDiagramLayout, layoutInput(nodes, edges, { direction: 'right', specialized: options }));
    expect(at(result, 'effect').x).toBeGreaterThan(at(result, 's2').x);
    expect(Math.sign(at(result, 'cat1').y - at(result, 's1').y)).not.toBe(Math.sign(at(result, 'cat2').y - at(result, 's2').y));
    expect(problem(specializedDiagramLayout, layoutInput(nodes, edges.slice(1), { specialized: options })).message).toContain('missing');
    expect(problem(specializedDiagramLayout, layoutInput(nodes, [...edges, ['effect', 'tail']], { specialized: options })).message).toContain('not part');
    expect(problem(specializedDiagramLayout, layoutInput(nodes, [...edges, ['tail', 's1']], { specialized: options })).message).toContain('not part');
    expect(problem(specializedDiagramLayout, layoutInput(nodes, edges, { specialized: { ...options, branches: Array.from({ length: 129 }, () => options.branches[0]) } })).code).toBe('budget');
    expect(problem(specializedDiagramLayout, layoutInput(nodes, edges, { specialized: { ...options, branches: [{ ...options.branches[0], causes: Array.from({ length: 33 }, () => options.branches[0].causes[0]) }] } })).code).toBe('budget');
  });

  it('builds funnel outlines', () => {
    const stagesInput = [
      { id: 'visits', value: 100 },
      { id: 'leads', value: 50 },
      { id: 'sales', value: 50 },
      { id: 'retained', value: 0 },
    ];
    const down = createDiagramFunnelGeometry({ stages: stagesInput, maxWidth: 400, minWidth: 100, stageHeight: 60 });
    if (!down.ok) {
      throw new Error(down.message);
    }
    expect(down.stages[0].entry).toBe(400);
    expect(down.stages[0].exit).toBe(250);
    expect(down.stages[1].polygon[2].x - down.stages[1].polygon[3].x).toBe(250);
    expect(down.stages[3].exit).toBe(100);
    expect(down.stages[1].bounds.y).toBe(84);
    for (const direction of ['up', 'right', 'left'] as const) {
      const turned = createDiagramFunnelGeometry({ stages: stagesInput, maxWidth: 400, minWidth: 100, stageHeight: 60, direction, gap: 0, padding: 0 });
      expect(turned.ok).toBe(true);
    }
    expect(createDiagramFunnelGeometry({ stages: [], maxWidth: 1, minWidth: 1, stageHeight: 1 })).toEqual({ ok: false, message: 'A funnel has 1 to 200 stages.' });
    expect(createDiagramFunnelGeometry({ stages: [stagesInput[0], stagesInput[0]], maxWidth: 1, minWidth: 1, stageHeight: 1 }).ok).toBe(false);
    expect(createDiagramFunnelGeometry({ stages: stagesInput, maxWidth: 10, minWidth: 100, stageHeight: 1 }).ok).toBe(false);
    expect(createDiagramFunnelGeometry({ stages: stagesInput, maxWidth: 100, minWidth: 10, stageHeight: 1, gap: -1 }).ok).toBe(false);
    expect(createDiagramFunnelGeometry({ stages: [{ id: 'a', value: 1 }, { id: 'b', value: 2 }], maxWidth: 100, minWidth: 10, stageHeight: 1 }).ok).toBe(false);
  });
});

describe('Venn layout', () => {
  const circle = (id: string, size = 300) => unit(id, 0, 0, size, size, { ellipse: true, rectangle: false });
  const label = (id: string) => unit(id, 0, 0, 60, 24);

  it('places two and three equal circles with labels inside exactly their sets', () => {
    const two = ok(vennDiagramLayout, layoutInput([circle('design'), circle('code'), label('jordan'), label('morgan'), label('ada')], [], { venn: { sets: ['design', 'code'], members: [{ id: 'jordan', sets: ['design', 'code'] }, { id: 'morgan', sets: [] }, { id: 'ada', sets: ['design'] }] } }));
    const centre = (id: string, size: number) => ({ x: at(two, id).x + size / 2, y: at(two, id).y + size / 2 });
    expect(centre('code', 300).x - centre('design', 300).x).toBeCloseTo(165);
    const jordan = centre('jordan', 0);
    expect(Math.hypot(jordan.x + 30 - centre('design', 300).x, jordan.y + 12 - centre('design', 300).y)).toBeLessThan(150);
    for (const direction of ['down', 'left', 'up'] as const) {
      expect(ok(vennDiagramLayout, layoutInput([circle('a'), circle('b'), circle('c'), label('all')], [], { direction, venn: { sets: ['a', 'b', 'c'], members: [{ id: 'all', sets: ['a', 'b', 'c'] }] } })).positions).toHaveLength(4);
    }
  });

  it('rejects what is not a Venn diagram', () => {
    const base = [circle('a'), circle('b')];
    expect(problem(vennDiagramLayout, layoutInput(base, [], { incremental: false, venn: { sets: ['a', 'b'] } })).code).toBe('unsupported');
    expect(problem(vennDiagramLayout, layoutInput(base)).message).toContain('venn options');
    expect(problem(vennDiagramLayout, layoutInput(base, [], { venn: { sets: ['a'] } })).message).toContain('two or three');
    expect(problem(vennDiagramLayout, layoutInput(base, [], { venn: { sets: ['a', 'b'], members: Array.from({ length: 25 }, (_, index) => ({ id: `m${index}`, sets: [] })) } })).code).toBe('budget');
    expect(problem(vennDiagramLayout, layoutInput([...base, label('x')], [], { venn: { sets: ['a', 'b'] } })).message).toContain('set or a member');
    expect(problem(vennDiagramLayout, layoutInput(base, [['a', 'b']], { venn: { sets: ['a', 'b'] } })).message).toContain('connectors');
    expect(problem(vennDiagramLayout, layoutInput([circle('a'), unit('b', 0, 0, 300, 300)], [], { venn: { sets: ['a', 'b'] } })).message).toContain('unrotated circle');
    expect(problem(vennDiagramLayout, layoutInput([circle('a'), circle('b', 400)], [], { venn: { sets: ['a', 'b'] } })).message).toContain('same size');
    expect(problem(vennDiagramLayout, layoutInput(base, [], { venn: { sets: ['a', 'b'], padding: 100 } })).message).toContain('padding');
    expect(problem(vennDiagramLayout, layoutInput([...base, unit('x', 0, 0, 60, 24, { rotation: 45 })], [], { venn: { sets: ['a', 'b'], members: [{ id: 'x', sets: [] }] } })).message).toContain('unrotated rectangle');
    expect(problem(vennDiagramLayout, layoutInput([...base, unit('x', 0, 0, 30_000, 24)], [], { venn: { sets: ['a', 'b'], members: [{ id: 'x', sets: [] }] } })).code).toBe('budget');
    expect(problem(vennDiagramLayout, layoutInput([...base, label('x')], [], { venn: { sets: ['a', 'b'], members: [{ id: 'x', sets: ['c'] }] } })).message).toContain('not a set');
    expect(problem(vennDiagramLayout, layoutInput([...base, unit('x', 0, 0, 250, 250)], [], { venn: { sets: ['a', 'b'], members: [{ id: 'x', sets: ['a', 'b'] }] } })).message).toContain('no room');
  });
});
