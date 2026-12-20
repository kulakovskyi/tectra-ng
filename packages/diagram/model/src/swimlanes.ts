import type { DiagramCommand } from './commands';
import { type DiagramDiagnostic, diagnostic } from './diagnostics';
import type { DiagramAvailability, DiagramEditor, DiagramEditResult } from './editor';
import type { DiagramBounds, DiagramLane, DiagramModel, DiagramNode, DiagramPhase, DiagramPoint, DiagramPool } from './model.types';

/** Size of a collapsed lane. */
export const DIAGRAM_COLLAPSED_LANE_SIZE = 32;

/** Where the parts of a pool sit, in pool-local units. */
export interface DiagramPoolLayout {
  /** Size of the pool. */
  readonly width: number;
  /** Size of the pool. */
  readonly height: number;
  /** Header of the pool, or `null` when hidden. */
  readonly header: DiagramBounds | null;
  /** Lanes with their boxes and header boxes (header `null` when hidden). */
  readonly lanes: readonly { readonly id: string; readonly bounds: DiagramBounds; readonly header: DiagramBounds | null; readonly collapsed: boolean }[];
  /** Phases with their header boxes across the lanes. */
  readonly phases: readonly { readonly id: string; readonly bounds: DiagramBounds; readonly header: DiagramBounds | null }[];
}

/** Lays out a pool: header, lanes stacked across the flow (horizontal pools stack them top to bottom), phases along it. */
export function layoutDiagramPool(pool: DiagramPool): DiagramPoolLayout {
  const horizontal = pool.orientation === 'horizontal';
  const headerPosition = pool.headerPosition ?? (horizontal ? 'left' : 'top');
  const headerSize = pool.headerSize ?? 32;
  const laneHeader = pool.laneHeaderSize ?? 80;
  const phases = pool.phases ?? [];
  const phaseHeader = phases.length > 0 ? (pool.phaseHeaderSize ?? 28) : 0;
  const length = phases.length > 0 ? phases.reduce((sum, phase) => sum + phase.size, 0) : (pool.length ?? 400);
  const across = pool.lanes.reduce((sum, lane) => sum + (lane.collapsed ? DIAGRAM_COLLAPSED_LANE_SIZE : lane.size), 0);
  const along = laneHeader + length;
  const box = (main: number, cross: number, mainSize: number, crossSize: number): DiagramBounds =>
    horizontal ? { x: main, y: cross, width: mainSize, height: crossSize } : { x: cross, y: main, width: crossSize, height: mainSize };
  const headerAlong = (headerPosition === 'left') === horizontal ? headerSize : 0;
  const headerAcross = (headerPosition === 'left') === horizontal ? 0 : headerSize;
  const mainStart = headerAlong;
  const crossStart = headerAcross + phaseHeader;
  const totalMain = headerAlong + along;
  const totalCross = headerAcross + phaseHeader + across;
  let offset = crossStart;
  const lanes = pool.lanes.map((lane) => {
    const size = lane.collapsed ? DIAGRAM_COLLAPSED_LANE_SIZE : lane.size;
    const bounds = box(mainStart, offset, along, size);
    offset += size;
    return { id: lane.id, bounds, header: laneHeader > 0 ? box(0, 0, laneHeader, size) : null, collapsed: !!lane.collapsed };
  });
  let phaseOffset = mainStart + laneHeader;
  const phaseBoxes = phases.map((phase) => {
    const bounds = box(phaseOffset, headerAcross, phase.size, phaseHeader + across);
    const header = phaseHeader > 0 ? box(phaseOffset, headerAcross, phase.size, phaseHeader) : null;
    phaseOffset += phase.size;
    return { id: phase.id, bounds, header };
  });
  const header = headerSize <= 0 ? null : headerAlong > 0 ? box(0, 0, headerSize, totalCross) : box(0, 0, totalMain, headerSize);
  return { width: horizontal ? totalMain : totalCross, height: horizontal ? totalCross : totalMain, header, lanes, phases: phaseBoxes };
}

/** A change to a pool, its lanes and phases, or the content of its lanes. */
export type DiagramSwimlaneCommand =
  | { readonly kind: 'create'; readonly pool: Pick<DiagramNode, 'id' | 'pageId' | 'layerId' | 'bounds'> & Partial<DiagramNode> & { readonly pool: DiagramPool } }
  | { readonly kind: 'update'; readonly poolId: string; readonly changes: Partial<Pick<DiagramPool, 'orientation' | 'headerPosition' | 'headerSize' | 'laneHeaderSize' | 'phaseHeaderSize' | 'length'>> }
  | { readonly kind: 'lane-insert'; readonly poolId: string; readonly lane: DiagramLane; readonly index?: number }
  | { readonly kind: 'lane-update'; readonly poolId: string; readonly laneId: string; readonly changes: Partial<Omit<DiagramLane, 'id'>> }
  | { readonly kind: 'lane-order'; readonly poolId: string; readonly ids: readonly string[] }
  | { readonly kind: 'lane-remove'; readonly poolId: string; readonly laneId: string; readonly relocateTo?: string; readonly cascade?: boolean }
  | { readonly kind: 'phase-insert'; readonly poolId: string; readonly phase: DiagramPhase; readonly index?: number }
  | { readonly kind: 'phase-update'; readonly poolId: string; readonly phaseId: string; readonly changes: Partial<Omit<DiagramPhase, 'id'>> }
  | { readonly kind: 'phase-order'; readonly poolId: string; readonly ids: readonly string[] }
  | { readonly kind: 'phase-remove'; readonly poolId: string; readonly phaseId: string; readonly relocateTo?: string; readonly clearMembership?: boolean }
  | { readonly kind: 'remove'; readonly poolId: string; readonly cascade: true }
  | { readonly kind: 'transfer'; readonly ids: readonly string[]; readonly laneId: string | null; readonly phaseId?: string; readonly position?: DiagramPoint };

type Plan = { readonly commands: DiagramCommand[]; readonly createdIds: string[] } | { readonly diagnostics: readonly DiagramDiagnostic[] };

function refuse(message: string, code: 'invalid-command' | 'invalid-reference' | 'duplicate-id' = 'invalid-command'): Plan {
  return { diagnostics: [diagnostic(code, '', message)] };
}

function poolErrors(pool: DiagramPool): string | null {
  if (pool.lanes.length === 0) {
    return 'A pool needs at least one lane.';
  }
  for (const band of [...pool.lanes, ...(pool.phases ?? [])]) {
    if (!Number.isFinite(band.size) || band.size < 32 || band.size < (band.minSize ?? 0)) {
      return 'Lanes and phases are at least 32 units and at least their minimum size.';
    }
  }
  return null;
}

/**
 * Swimlane editing: pools with lanes and phases laid out by `layoutDiagramPool`, insertion, reordering, resizing,
 * collapsing and removal with relocation of the content, and transfer of nodes between lanes. Content that would no
 * longer fit makes a command fail.
 */
export class DiagramSwimlanes {
  constructor(
    private readonly store: DiagramEditor['store'],
    private readonly editor: DiagramEditor,
  ) {}

  /** Whether a command would run now. */
  availability(command: DiagramSwimlaneCommand): DiagramAvailability {
    const plan = this.plan(command);
    return 'diagnostics' in plan ? { available: false, diagnostics: plan.diagnostics } : { available: true, diagnostics: [] };
  }

  /** Runs a command as one transaction. */
  execute(command: DiagramSwimlaneCommand): DiagramEditResult {
    const plan = this.plan(command);
    return 'diagnostics' in plan ? { status: 'rejected', diagnostics: plan.diagnostics, createdIds: [] } : this.editor.commit(plan);
  }

  /** The pool of a pool or lane node, or `null`. */
  poolOf(id: string): DiagramNode | null {
    const node = this.store.getRecord('nodes', id);
    if (node?.pool) {
      return node;
    }
    return node?.laneOf ? (this.store.getRecord('nodes', node.laneOf) ?? null) : null;
  }

  private get model(): DiagramModel {
    return this.store.getSnapshot();
  }

  private layoutCommands(poolNode: DiagramNode, pool: DiagramPool, extra: { readonly add?: DiagramLane[]; readonly transposed?: ReadonlySet<string>; readonly extra?: DiagramCommand[] } = {}): Plan {
    const problem = poolErrors(pool);
    if (problem) {
      return refuse(problem);
    }
    const layout = layoutDiagramPool(pool);
    const commands: DiagramCommand[] = [{ kind: 'update', collection: 'nodes', id: poolNode.id, changes: { pool, bounds: { ...poolNode.bounds, width: layout.width, height: layout.height } } }];
    const laneHeader = pool.laneHeaderSize ?? 80;
    const horizontal = pool.orientation === 'horizontal';
    for (const lane of layout.lanes) {
      const existing = this.store.getRecord('nodes', lane.id);
      const added = extra.add?.find((candidate) => candidate.id === lane.id);
      if (existing) {
        const fits = this.model.nodes
          .filter((node) => node.parentId === lane.id)
          .map((node) => (extra.transposed?.has(node.id) ? { ...node, bounds: { ...node.bounds, x: node.bounds.y, y: node.bounds.x } } : node))
          .every((child) => {
            const start = horizontal ? child.bounds.x : child.bounds.y;
            const end = horizontal ? child.bounds.x + child.bounds.width : child.bounds.y + child.bounds.height;
            const crossEnd = horizontal ? child.bounds.y + child.bounds.height : child.bounds.x + child.bounds.width;
            const crossStart = horizontal ? child.bounds.y : child.bounds.x;
            const main = horizontal ? lane.bounds.width : lane.bounds.height;
            const cross = horizontal ? lane.bounds.height : lane.bounds.width;
            return lane.collapsed || (start >= laneHeader - 1e-6 && end <= main + 1e-6 && crossStart >= -1e-6 && crossEnd <= cross + 1e-6);
          });
        if (!fits) {
          return refuse('The content of a lane would no longer fit.');
        }
        commands.push({ kind: 'update', collection: 'nodes', id: lane.id, changes: { bounds: lane.bounds } });
      } else if (added) {
        commands.push({
          kind: 'add',
          collection: 'nodes',
          record: {
            id: lane.id,
            type: 'lane',
            pageId: poolNode.pageId,
            layerId: poolNode.layerId,
            parentId: poolNode.id,
            laneOf: poolNode.id,
            bounds: lane.bounds,
            rotation: 0,
            ports: [],
            labels: [],
            container: { sizing: 'fixed', clip: true },
          },
        });
      }
    }
    return { commands: [...commands, ...(extra.extra ?? [])], createdIds: (extra.add ?? []).map((lane) => lane.id) };
  }

  private editable(poolId: string): { node: DiagramNode; pool: DiagramPool } | Plan {
    const node = this.store.getRecord('nodes', poolId);
    if (!node?.pool) {
      return refuse('The pool does not exist.', 'invalid-reference');
    }
    const blocked = this.editor.blocked(poolId, 'content');
    return blocked ? { diagnostics: [blocked] } : { node, pool: node.pool };
  }

  private taken(): Set<string> {
    const model = this.model;
    return new Set([...model.nodes.map((node) => node.id), ...model.connectors.map((connector) => connector.id), ...model.pages.map((page) => page.id), ...model.layers.map((layer) => layer.id)]);
  }

  private plan(command: DiagramSwimlaneCommand): Plan {
    if (this.editor.editing.readOnly) {
      return refuse('The diagram is read-only.');
    }
    if (command.kind === 'create') {
      return this.create(command.pool);
    }
    if (command.kind === 'transfer') {
      return this.transfer(command);
    }
    const target = this.editable(command.poolId);
    if ('diagnostics' in target || 'commands' in target) {
      return target;
    }
    const { node, pool } = target;
    const lanes = pool.lanes;
    const phases = pool.phases ?? [];
    switch (command.kind) {
      case 'update': {
        const next = { ...pool, ...command.changes };
        if (next.orientation === pool.orientation) {
          return this.layoutCommands(node, next);
        }
        const transposed = this.model.nodes
          .filter((child) => child.parentId && pool.lanes.some((lane) => lane.id === child.parentId))
          .map((child): DiagramCommand => ({ kind: 'update', collection: 'nodes', id: child.id, changes: { bounds: { ...child.bounds, x: child.bounds.y, y: child.bounds.x } } }));
        return this.layoutCommands(node, next, { transposed: new Set(transposed.map((command) => (command as { id: string }).id)), extra: transposed });
      }
      case 'lane-insert': {
        if (this.taken().has(command.lane.id)) {
          return refuse('The lane id is taken.', 'duplicate-id');
        }
        const index = Math.max(0, Math.min(command.index ?? lanes.length, lanes.length));
        return this.layoutCommands(node, { ...pool, lanes: [...lanes.slice(0, index), command.lane, ...lanes.slice(index)] }, { add: [command.lane] });
      }
      case 'lane-update':
        if (!lanes.some((lane) => lane.id === command.laneId)) {
          return refuse('The lane does not exist.', 'invalid-reference');
        }
        return this.layoutCommands(node, { ...pool, lanes: lanes.map((lane) => (lane.id === command.laneId ? { ...lane, ...command.changes } : lane)) });
      case 'lane-order':
        if (command.ids.length !== lanes.length || !lanes.every((lane) => command.ids.includes(lane.id))) {
          return refuse('List every lane of the pool once.');
        }
        return this.layoutCommands(node, { ...pool, lanes: command.ids.map((id) => lanes.find((lane) => lane.id === id) as DiagramLane) });
      case 'lane-remove':
        return this.removeLane(node, pool, command);
      case 'phase-insert': {
        if (this.taken().has(command.phase.id) || phases.some((phase) => phase.id === command.phase.id) || lanes.some((lane) => lane.id === command.phase.id)) {
          return refuse('The phase id is taken.', 'duplicate-id');
        }
        const index = Math.max(0, Math.min(command.index ?? phases.length, phases.length));
        return this.layoutCommands(node, { ...pool, phases: [...phases.slice(0, index), command.phase, ...phases.slice(index)] });
      }
      case 'phase-update':
        if (!phases.some((phase) => phase.id === command.phaseId)) {
          return refuse('The phase does not exist.', 'invalid-reference');
        }
        return this.layoutCommands(node, { ...pool, phases: phases.map((phase) => (phase.id === command.phaseId ? { ...phase, ...command.changes } : phase)) });
      case 'phase-order':
        if (command.ids.length !== phases.length || !phases.every((phase) => command.ids.includes(phase.id))) {
          return refuse('List every phase of the pool once.');
        }
        return this.layoutCommands(node, { ...pool, phases: command.ids.map((id) => phases.find((phase) => phase.id === id) as DiagramPhase) });
      case 'phase-remove':
        return this.removePhase(node, pool, command);
      default:
        return this.removePool(node);
    }
  }

  private create(record: Extract<DiagramSwimlaneCommand, { kind: 'create' }>['pool']): Plan {
    const taken = this.taken();
    if ([record.id, ...record.pool.lanes.map((lane) => lane.id)].some((id) => taken.has(id))) {
      return refuse('A pool or lane id is taken.', 'duplicate-id');
    }
    const problem = poolErrors(record.pool);
    if (problem) {
      return refuse(problem);
    }
    const layer = this.model.layers.find((candidate) => candidate.id === record.layerId);
    if (!layer || layer.locked) {
      return refuse('The layer is missing or locked.');
    }
    const layout = layoutDiagramPool(record.pool);
    const poolNode: DiagramNode = {
      type: 'pool',
      rotation: 0,
      ports: [],
      labels: [],
      ...record,
      bounds: { ...record.bounds, width: layout.width, height: layout.height },
      container: { sizing: 'fixed', clip: true },
    };
    const lanes = layout.lanes.map(
      (lane): DiagramCommand => ({
        kind: 'add',
        collection: 'nodes',
        record: {
          id: lane.id,
          type: 'lane',
          pageId: record.pageId,
          layerId: record.layerId,
          parentId: record.id,
          laneOf: record.id,
          bounds: lane.bounds,
          rotation: 0,
          ports: [],
          labels: [],
          container: { sizing: 'fixed', clip: true },
        },
      }),
    );
    return { commands: [{ kind: 'add', collection: 'nodes', record: poolNode }, ...lanes], createdIds: [record.id] };
  }

  private subtree(rootIds: readonly string[]): Set<string> {
    const set = new Set(rootIds);
    let grew = true;
    while (grew) {
      grew = false;
      for (const node of this.model.nodes) {
        if (node.parentId && set.has(node.parentId) && !set.has(node.id)) {
          set.add(node.id);
          grew = true;
        }
      }
    }
    return set;
  }

  private removeNodes(ids: Set<string>): DiagramCommand[] {
    const connectors = this.model.connectors.filter(
      (connector) => (connector.parentId && ids.has(connector.parentId)) || [connector.source, connector.target].some((end) => end.kind === 'node' && ids.has(end.nodeId)),
    );
    return [
      ...connectors.map((connector): DiagramCommand => ({ kind: 'remove', collection: 'connectors', id: connector.id })),
      ...this.model.nodes
        .filter((node) => ids.has(node.id))
        .reverse()
        .map((node): DiagramCommand => ({ kind: 'remove', collection: 'nodes', id: node.id })),
    ];
  }

  private removeLane(node: DiagramNode, pool: DiagramPool, command: Extract<DiagramSwimlaneCommand, { kind: 'lane-remove' }>): Plan {
    if (!pool.lanes.some((lane) => lane.id === command.laneId)) {
      return refuse('The lane does not exist.', 'invalid-reference');
    }
    if (pool.lanes.length === 1) {
      return refuse('The last lane goes with its pool.');
    }
    const rest = { ...pool, lanes: pool.lanes.filter((lane) => lane.id !== command.laneId) };
    const content = this.model.nodes.filter((child) => child.parentId === command.laneId).map((child) => child.id);
    const layout = this.layoutCommands(node, rest);
    if ('diagnostics' in layout) {
      return layout;
    }
    if (content.length === 0) {
      return { commands: [...layout.commands, { kind: 'remove', collection: 'nodes', id: command.laneId }], createdIds: [] };
    }
    if (command.relocateTo) {
      if (!rest.lanes.some((lane) => lane.id === command.relocateTo)) {
        return refuse('Content moves to another lane of the same pool.', 'invalid-reference');
      }
      const moves = content.map((id): DiagramCommand => ({ kind: 'update', collection: 'nodes', id, changes: { parentId: command.relocateTo } }));
      return { commands: [...layout.commands, ...moves, { kind: 'remove', collection: 'nodes', id: command.laneId }], createdIds: [] };
    }
    if (command.cascade) {
      return { commands: [...layout.commands, ...this.removeNodes(this.subtree([command.laneId]))], createdIds: [] };
    }
    return refuse('The lane has content; relocate it or remove it with cascade.');
  }

  private removePhase(node: DiagramNode, pool: DiagramPool, command: Extract<DiagramSwimlaneCommand, { kind: 'phase-remove' }>): Plan {
    const phases = pool.phases ?? [];
    const phase = phases.find((candidate) => candidate.id === command.phaseId);
    if (!phase) {
      return refuse('The phase does not exist.', 'invalid-reference');
    }
    const members = this.model.nodes.filter((child) => child.phaseId === phase.id);
    if (members.length > 0 && !command.relocateTo && !command.clearMembership) {
      return refuse('Nodes belong to the phase; relocate them or clear their membership.');
    }
    if (command.relocateTo && !phases.some((candidate) => candidate.id === command.relocateTo && candidate.id !== phase.id)) {
      return refuse('Members move to another phase of the same pool.', 'invalid-reference');
    }
    const remaining = phases.filter((candidate) => candidate.id !== phase.id);
    const next: DiagramPool = remaining.length > 0 ? { ...pool, phases: remaining } : { ...pool, phases: undefined, length: phases.reduce((sum, item) => sum + item.size, 0) };
    const layout = this.layoutCommands(node, next);
    if ('diagnostics' in layout) {
      return layout;
    }
    const moves = members.map((member): DiagramCommand => ({ kind: 'update', collection: 'nodes', id: member.id, changes: { phaseId: command.relocateTo } }));
    return { commands: [...layout.commands, ...moves], createdIds: [] };
  }

  private removePool(node: DiagramNode): Plan {
    const blocked = this.editor.blocked(node.id, 'delete');
    if (blocked) {
      return { diagnostics: [blocked] };
    }
    const ids = this.subtree([node.id]);
    if (this.model.nodes.some((other) => !ids.has(other.id) && other.link?.nodeId && ids.has(other.link.nodeId))) {
      return refuse('Links point into the pool.');
    }
    return { commands: this.removeNodes(ids), createdIds: [] };
  }

  private transfer(command: Extract<DiagramSwimlaneCommand, { kind: 'transfer' }>): Plan {
    const roots = command.ids.filter((id) => this.store.getRecord('nodes', id));
    if (roots.length === 0) {
      return refuse('Nothing to transfer.');
    }
    for (const id of roots) {
      const node = this.store.getRecord('nodes', id) as DiagramNode;
      if (node.laneOf || node.pool) {
        return refuse('Pools and lanes are not content.');
      }
      const blocked = this.editor.blocked(id, 'move');
      if (blocked) {
        return { diagnostics: [blocked] };
      }
    }
    const lane = command.laneId ? this.store.getRecord('nodes', command.laneId) : undefined;
    if (command.laneId && !lane?.laneOf) {
      return refuse('The destination is not a lane.', 'invalid-reference');
    }
    const pool = lane?.laneOf ? this.store.getRecord('nodes', lane.laneOf)?.pool : undefined;
    if (command.phaseId && !pool?.phases?.some((phase) => phase.id === command.phaseId)) {
      return refuse('The phase is not in the pool of the lane.', 'invalid-reference');
    }
    const first = this.store.getRecord('nodes', roots[0]) as DiagramNode;
    const shift = command.position ? { x: command.position.x - first.bounds.x, y: command.position.y - first.bounds.y } : { x: 0, y: 0 };
    if (lane && pool) {
      const horizontal = pool.orientation === 'horizontal';
      const header = pool.laneHeaderSize ?? 80;
      const fits = roots.every((id) => {
        const bounds = (this.store.getRecord('nodes', id) as DiagramNode).bounds;
        const x = bounds.x + shift.x;
        const y = bounds.y + shift.y;
        const start = horizontal ? x : y;
        const cross = horizontal ? y : x;
        const main = horizontal ? bounds.width : bounds.height;
        const crossSize = horizontal ? bounds.height : bounds.width;
        return start >= header && start + main <= (horizontal ? lane.bounds.width : lane.bounds.height) && cross >= 0 && cross + crossSize <= (horizontal ? lane.bounds.height : lane.bounds.width);
      });
      if (!fits) {
        return refuse('The content would not fit the lane.');
      }
    }
    const commands = roots.map((id): DiagramCommand => {
      const node = this.store.getRecord('nodes', id) as DiagramNode;
      return {
        kind: 'update',
        collection: 'nodes',
        id,
        changes: {
          parentId: lane?.id,
          pageId: lane?.pageId ?? node.pageId,
          layerId: lane?.layerId ?? node.layerId,
          phaseId: lane ? command.phaseId : undefined,
          bounds: { ...node.bounds, x: node.bounds.x + shift.x, y: node.bounds.y + shift.y },
        },
      };
    });
    return { commands, createdIds: [] };
  }
}
