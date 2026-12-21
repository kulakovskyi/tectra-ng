import type { DiagramCommand } from './commands';
import { type DiagramDiagnostic, diagnostic } from './diagnostics';
import { DIAGRAM_IDENTITY, type DiagramMatrix, invertDiagramMatrix, nodeDiagramMatrix, rotateDiagramMatrix, transformDiagramPoint, transformDiagramVector, unionDiagramBounds } from './geometry';
import type { DiagramBounds, DiagramConnector, DiagramJsonObject, DiagramLabel, DiagramModel, DiagramNode, DiagramPoint } from './model.types';
import type { DiagramScene } from './scene';
import type { DiagramTransactionResult, DiagramStore } from './store';

/** Corner, side or centre that stays in place while a node is resized. */
export type DiagramResizeAnchor = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw' | 'center';

/** An editing operation on nodes (and connectors where it says so). */
export type DiagramEditCommand =
  | { readonly kind: 'move'; readonly delta: DiagramPoint }
  | { readonly kind: 'resize'; readonly scaleX: number; readonly scaleY: number; readonly anchor?: DiagramResizeAnchor }
  | { readonly kind: 'size'; readonly width: number; readonly height: number; readonly anchor?: DiagramResizeAnchor }
  | { readonly kind: 'rotate'; readonly degrees: number; readonly center?: DiagramPoint }
  | { readonly kind: 'align'; readonly axis: 'x' | 'y'; readonly edge: 'start' | 'center' | 'end' }
  | { readonly kind: 'distribute'; readonly axis: 'x' | 'y' }
  | { readonly kind: 'order'; readonly direction: 'front' | 'back' | 'forward' | 'backward' }
  | { readonly kind: 'duplicate'; readonly offset?: DiagramPoint }
  | { readonly kind: 'delete' };

/** What may change on a record; an omitted flag means allowed (other policies still apply). */
export interface DiagramEditConstraints {
  /** Blocks every edit of the record and its descendants. */
  readonly locked?: boolean;
  /** `false` blocks moving. */
  readonly move?: boolean;
  /** `false` blocks resizing. */
  readonly resize?: boolean;
  /** `false` blocks rotating. */
  readonly rotate?: boolean;
  /** `false` blocks deleting. */
  readonly delete?: boolean;
  /** `false` blocks duplicating. */
  readonly duplicate?: boolean;
  /** `false` blocks changing the paint order. */
  readonly order?: boolean;
  /** `false` blocks label edits. */
  readonly labels?: boolean;
  /** `false` blocks edits of `data` from content fields. */
  readonly content?: boolean;
  /** `false` blocks new connections from or to the node. */
  readonly connect?: boolean;
  /** `false` blocks adding, changing and removing ports of the node. */
  readonly ports?: boolean;
  /** Smallest width, 1 by default. */
  readonly minWidth?: number;
  /** Smallest height, 1 by default. */
  readonly minHeight?: number;
  /** Largest width. */
  readonly maxWidth?: number;
  /** Largest height. */
  readonly maxHeight?: number;
  /** Keeps the width-to-height ratio while resizing. */
  readonly aspectRatio?: boolean;
}

/** Editing policy of a session; it never limits what the host writes to the store directly. */
export interface DiagramEditingOptions {
  /** Blocks every edit; selection and navigation still work. */
  readonly readOnly?: boolean;
  /** Constraints by record id. */
  readonly constraints?: ReadonlyMap<string, DiagramEditConstraints>;
}

/** Whether an edit can run, and why not. */
export interface DiagramAvailability {
  /** `true` when the edit would run now. */
  readonly available: boolean;
  /** Reasons it cannot run. */
  readonly diagnostics: readonly DiagramDiagnostic[];
}

/** Result of an edit. */
export interface DiagramEditResult {
  /** `committed`, `pending` (controlled store), `noop`, or `rejected`. */
  readonly status: 'committed' | 'pending' | 'noop' | 'rejected';
  /** Why it did not commit. */
  readonly diagnostics: readonly DiagramDiagnostic[];
  /** Ids of records it created (duplicate). */
  readonly createdIds: readonly string[];
}

/** What a drawing tool creates. */
export interface DiagramDrawingSpec {
  /** Node type. */
  readonly type: string;
  /** Layer; the first visible, unlocked layer of the page when omitted. */
  readonly layerId?: string;
  /** Owning node; bounds are then local to it. */
  readonly parentId?: string;
  /** Id of the new node; generated when omitted. */
  readonly id?: string;
  /** Data of the new node. */
  readonly data?: DiagramJsonObject;
  /** Labels of the new node. */
  readonly labels?: readonly DiagramLabel[];
}

/** Planned record changes of an edit, before they are committed. */
export interface DiagramEditPlan {
  /** Store commands. */
  readonly commands: readonly DiagramCommand[];
  /** Ids the edit creates. */
  readonly createdIds: readonly string[];
}

type Permission = keyof Pick<DiagramEditConstraints, 'move' | 'resize' | 'rotate' | 'delete' | 'duplicate' | 'order'>;

const PERMISSION: Record<DiagramEditCommand['kind'], Permission> = {
  move: 'move',
  resize: 'resize',
  size: 'resize',
  rotate: 'rotate',
  align: 'move',
  distribute: 'move',
  order: 'order',
  duplicate: 'duplicate',
  delete: 'delete',
};

const ANCHORS: Record<DiagramResizeAnchor, DiagramPoint> = {
  n: { x: 0.5, y: 0 },
  ne: { x: 1, y: 0 },
  e: { x: 1, y: 0.5 },
  se: { x: 1, y: 1 },
  s: { x: 0.5, y: 1 },
  sw: { x: 0, y: 1 },
  w: { x: 0, y: 0.5 },
  nw: { x: 0, y: 0 },
  center: { x: 0.5, y: 0.5 },
};

let counter = 0;

function uniqueId(base: string, taken: Set<string>): string {
  let id = `${base}-copy`;
  for (let suffix = 2; taken.has(id); suffix += 1) {
    id = `${base}-copy-${suffix}`;
  }
  taken.add(id);
  return id;
}

function sameBounds(left: DiagramBounds, right: DiagramBounds): boolean {
  return Math.abs(left.x - right.x) < 1e-9 && Math.abs(left.y - right.y) < 1e-9 && Math.abs(left.width - right.width) < 1e-9 && Math.abs(left.height - right.height) < 1e-9;
}

/**
 * Policy-aware editing of a page: plans and commits moves, resizes, rotations, alignment, distribution, order,
 * duplication and deletion as single undoable transactions.
 */
export class DiagramEditor {
  private options: DiagramEditingOptions = {};

  constructor(
    /** The store edits are written to. */
    readonly store: DiagramStore,
    private readonly scene: () => DiagramScene,
  ) {}

  /** Replaces the editing policy. */
  configure(options: DiagramEditingOptions): void {
    this.options = options;
  }

  /** The editing policy. */
  get editing(): DiagramEditingOptions {
    return this.options;
  }

  /** The node ids an edit acts on: selected nodes without the descendants of other selected nodes. */
  roots(ids: readonly string[]): string[] {
    const scene = this.scene();
    const set = new Set(ids.filter((id) => scene.nodes.has(id)));
    return [...set].filter((id) => {
      let parent = scene.nodes.get(id)?.node.parentId;
      while (parent) {
        if (set.has(parent)) {
          return false;
        }
        parent = scene.nodes.get(parent)?.node.parentId;
      }
      return true;
    });
  }

  /** Why a record cannot be edited in a way, or `null` when it can. */
  blocked(id: string, permission: Permission | 'labels' | 'content' | 'connect' | 'ports'): DiagramDiagnostic | null {
    if (this.options.readOnly) {
      return diagnostic('invalid-command', '', 'The diagram is read-only.');
    }
    const model = this.store.getSnapshot();
    const record = this.store.getRecord('nodes', id) ?? this.store.getRecord('connectors', id);
    if (!record) {
      return diagnostic('invalid-reference', '', 'The record does not exist.');
    }
    const layer = model.layers.find((candidate) => candidate.id === record.layerId);
    if (layer?.locked) {
      return diagnostic('invalid-command', '', 'The layer is locked.');
    }
    let current: DiagramNode | DiagramConnector | undefined = record;
    while (current) {
      const constraints = this.options.constraints?.get(current.id);
      if (constraints?.locked) {
        return diagnostic('invalid-command', '', current === record ? 'The record is locked.' : 'A container of the record is locked.');
      }
      current = current.parentId ? this.store.getRecord('nodes', current.parentId) : undefined;
    }
    const node = this.store.getRecord('nodes', id);
    if (node?.laneOf && (permission === 'move' || permission === 'resize' || permission === 'rotate' || permission === 'duplicate' || permission === 'delete' || permission === 'order')) {
      return diagnostic('invalid-command', '', 'Lanes follow their pool.');
    }
    if (node?.pool && permission === 'resize') {
      return diagnostic('invalid-command', '', 'A pool takes the size of its lanes.');
    }
    if (this.options.constraints?.get(id)?.[permission] === false) {
      return diagnostic('invalid-command', '', 'The record does not allow this edit.');
    }
    return null;
  }

  /** Whether an edit of the given records would run now. */
  availability(command: DiagramEditCommand, ids: readonly string[]): DiagramAvailability {
    const plan = this.plan(command, ids);
    return 'diagnostics' in plan ? { available: false, diagnostics: plan.diagnostics } : { available: true, diagnostics: [] };
  }

  /** Runs an edit as one transaction. */
  edit(command: DiagramEditCommand, ids: readonly string[]): DiagramEditResult {
    const plan = this.plan(command, ids);
    if ('diagnostics' in plan) {
      return { status: 'rejected', diagnostics: plan.diagnostics, createdIds: [] };
    }
    return this.commit(plan);
  }

  /** Creates a node of a drawing tool at bounds (parent-local when `parentId` is set). */
  draw(spec: DiagramDrawingSpec, bounds: DiagramBounds): DiagramEditResult {
    const plan = this.planDrawing(spec, bounds);
    return 'diagnostics' in plan ? { status: 'rejected', diagnostics: plan.diagnostics, createdIds: [] } : this.commit(plan);
  }

  /** Plans a drawing, or explains why it cannot run. */
  planDrawing(spec: DiagramDrawingSpec, bounds: DiagramBounds): DiagramEditPlan | { readonly diagnostics: readonly DiagramDiagnostic[] } {
    if (this.options.readOnly) {
      return { diagnostics: [diagnostic('invalid-command', '', 'The diagram is read-only.')] };
    }
    const scene = this.scene();
    const model = this.store.getSnapshot();
    const layers = model.layers.filter((layer) => layer.pageId === scene.pageId);
    const layer = spec.layerId ? layers.find((candidate) => candidate.id === spec.layerId) : layers.find((candidate) => candidate.visible !== false && !candidate.locked);
    if (!layer || layer.locked || layer.visible === false) {
      return { diagnostics: [diagnostic('invalid-command', '', 'There is no visible, unlocked layer to draw on.')] };
    }
    if (spec.parentId && this.blocked(spec.parentId, 'move')?.message.includes('locked')) {
      return { diagnostics: [diagnostic('invalid-command', '', 'The container is locked.')] };
    }
    if (!(bounds.width >= 1 && bounds.height >= 1)) {
      return { diagnostics: [diagnostic('invalid-geometry', '', 'A drawn node needs a size of at least 1.')] };
    }
    const taken = new Set([...model.nodes.map((node) => node.id), ...model.connectors.map((connector) => connector.id), ...model.pages.map((page) => page.id), ...model.layers.map((item) => item.id)]);
    let id = spec.id ?? '';
    if (!id) {
      let index = model.nodes.length + 1;
      do {
        id = `${spec.type.replace(/[^A-Za-z0-9._:-]/g, '') || 'node'}-${index}`;
        index += 1;
      } while (taken.has(id));
    }
    const record: DiagramNode = {
      id,
      type: spec.type,
      pageId: scene.pageId,
      layerId: layer.id,
      ...(spec.parentId ? { parentId: spec.parentId } : {}),
      bounds,
      rotation: 0,
      ports: [],
      labels: spec.labels ?? [],
      ...(spec.data ? { data: spec.data } : {}),
    };
    return { commands: [{ kind: 'add', collection: 'nodes', record }], createdIds: [id] };
  }

  /**
   * Sets the text of a label of a node or connector (`labelId`), or adds one when there is none: a centred label for
   * nodes, a label at the middle for connectors. Empty text removes the label.
   */
  editLabel(ownerId: string, labelId: string | null, text: string): DiagramEditResult {
    const blocked = this.blocked(ownerId, 'labels');
    if (blocked) {
      return { status: 'rejected', diagnostics: [blocked], createdIds: [] };
    }
    const node = this.store.getRecord('nodes', ownerId);
    const connector = node ? undefined : this.store.getRecord('connectors', ownerId);
    const owner = (node ?? connector) as DiagramNode | DiagramConnector;
    const labels = owner.labels;
    const existing = labelId ? labels.find((label) => label.id === labelId) : labels[0];
    let next: DiagramLabel[];
    if (existing) {
      next = text === '' ? labels.filter((label) => label !== existing) : labels.map((label) => (label === existing ? { ...label, text } : label));
    } else if (text === '') {
      return { status: 'noop', diagnostics: [], createdIds: [] };
    } else {
      const model = this.store.getSnapshot();
      const taken = new Set([...model.nodes.flatMap((item) => item.labels.map((label) => label.id)), ...model.connectors.flatMap((item) => item.labels.map((label) => label.id)), ...model.nodes.map((item) => item.id), ...model.connectors.map((item) => item.id)]);
      let id = `${ownerId}-label`;
      for (let suffix = 2; taken.has(id); suffix += 1) {
        id = `${ownerId}-label-${suffix}`;
      }
      const label: DiagramLabel = node ? { id, text, position: { x: 0, y: 0 }, layout: 'centered-inside' } : { id, text, position: { x: 0, y: 0 }, path: { fraction: 0.5 } };
      next = [...labels, label];
    }
    return this.commit({ commands: [{ kind: 'update', collection: node ? 'nodes' : 'connectors', id: ownerId, changes: { labels: next } }], createdIds: [] });
  }

  /** Commits a plan made by `plan` (or a custom one) as one user transaction. */
  commit(plan: DiagramEditPlan): DiagramEditResult {
    if (plan.commands.length === 0) {
      return { status: 'noop', diagnostics: [], createdIds: [] };
    }
    counter += 1;
    const result: DiagramTransactionResult = this.store.transact({ id: `tx-diagram-edit-${counter}-${Date.now().toString(36)}`, origin: { kind: 'user' }, commands: plan.commands });
    const status = result.status === 'committed' || result.status === 'pending' || result.status === 'noop' ? result.status : 'rejected';
    return { status, diagnostics: result.diagnostics, createdIds: status === 'committed' || status === 'pending' ? plan.createdIds : [] };
  }

  /** Plans an edit without committing it, or explains why it cannot run. */
  plan(command: DiagramEditCommand, ids: readonly string[]): DiagramEditPlan | { readonly diagnostics: readonly DiagramDiagnostic[] } {
    const scene = this.scene();
    const roots = this.roots(ids);
    const connectors = ids.filter((id) => scene.connectors.has(id));
    const targets = command.kind === 'delete' || command.kind === 'order' || command.kind === 'duplicate' ? [...roots, ...connectors] : roots;
    if (targets.length === 0) {
      return { diagnostics: [diagnostic('invalid-command', '', 'Nothing to edit.')] };
    }
    if ((command.kind === 'align' && roots.length < 2) || (command.kind === 'distribute' && roots.length < 3)) {
      return { diagnostics: [diagnostic('invalid-command', '', command.kind === 'align' ? 'Select at least two nodes to align.' : 'Select at least three nodes to distribute.')] };
    }
    const permission = PERMISSION[command.kind];
    const blocked = targets.map((id) => this.blocked(id, permission)).find((item) => item !== null);
    if (blocked) {
      return { diagnostics: [blocked] };
    }
    if (command.kind !== 'order' && command.kind !== 'duplicate') {
      const model = this.store.getSnapshot();
      const lockedLayers = new Set(model.layers.filter((layer) => layer.locked).map((layer) => layer.id));
      const locked = this.descendants(roots).some((id) => {
        const node = this.store.getRecord('nodes', id);
        return this.options.constraints?.get(id)?.locked || (node && lockedLayers.has(node.layerId));
      });
      if (locked) {
        return { diagnostics: [diagnostic('invalid-command', '', 'Content inside is locked.')] };
      }
    }
    switch (command.kind) {
      case 'move':
        return this.moves(roots, () => command.delta);
      case 'align':
      case 'distribute':
        return this.arrange(command, roots);
      case 'resize':
      case 'size':
        return this.resize(command, roots);
      case 'rotate':
        return this.rotate(command, roots);
      case 'order':
        return this.order(command.direction, targets);
      case 'duplicate':
        return this.duplicate(roots, connectors, command.offset ?? { x: 24, y: 24 });
      case 'delete':
        return this.remove(roots, connectors);
    }
  }

  private parentMatrix(node: DiagramNode): DiagramMatrix {
    return node.parentId ? (this.scene().nodes.get(node.parentId)?.transform ?? DIAGRAM_IDENTITY) : DIAGRAM_IDENTITY;
  }

  private toParent(node: DiagramNode, world: DiagramPoint): DiagramPoint {
    const inverse = invertDiagramMatrix(this.parentMatrix(node)) ?? DIAGRAM_IDENTITY;
    return transformDiagramVector(inverse, world);
  }

  private moves(roots: readonly string[], delta: (id: string) => DiagramPoint): DiagramEditPlan | { readonly diagnostics: readonly DiagramDiagnostic[] } {
    const commands: DiagramCommand[] = [];
    for (const id of roots) {
      const node = this.store.getRecord('nodes', id) as DiagramNode;
      const local = this.toParent(node, delta(id));
      if (Math.abs(local.x) < 1e-9 && Math.abs(local.y) < 1e-9) {
        continue;
      }
      const bounds = { ...node.bounds, x: node.bounds.x + local.x, y: node.bounds.y + local.y };
      const escape = this.escapes(node, bounds);
      if (escape) {
        return { diagnostics: [escape] };
      }
      commands.push({ kind: 'update', collection: 'nodes', id, changes: { bounds } });
    }
    return { commands, createdIds: [] };
  }

  private escapes(node: DiagramNode, bounds: DiagramBounds): DiagramDiagnostic | null {
    const parent = node.parentId ? this.store.getRecord('nodes', node.parentId) : undefined;
    if (parent?.container?.containment !== 'inside') {
      return null;
    }
    const padding = parent.container.padding ?? 0;
    const box = this.scene().nodes.get(parent.id)?.localBounds ?? { x: 0, y: 0, width: parent.bounds.width, height: parent.bounds.height };
    const inside =
      bounds.x >= box.x + padding - 1e-9 &&
      bounds.y >= box.y + padding - 1e-9 &&
      bounds.x + bounds.width <= box.x + box.width - padding + 1e-9 &&
      bounds.y + bounds.height <= box.y + box.height - padding + 1e-9;
    return inside ? null : diagnostic('invalid-command', '', 'The container keeps its children inside.');
  }

  private worldBox(id: string): DiagramBounds {
    return this.scene().nodes.get(id)?.worldBounds ?? { x: 0, y: 0, width: 0, height: 0 };
  }

  private arrange(command: Extract<DiagramEditCommand, { kind: 'align' | 'distribute' }>, roots: readonly string[]): DiagramEditPlan | { readonly diagnostics: readonly DiagramDiagnostic[] } {
    const axis = command.axis;
    const start = (box: DiagramBounds) => (axis === 'x' ? box.x : box.y);
    const size = (box: DiagramBounds) => (axis === 'x' ? box.width : box.height);
    const union = unionDiagramBounds(roots.map((id) => this.worldBox(id))) as DiagramBounds;
    const offsets = new Map<string, number>();
    if (command.kind === 'align') {
      for (const id of roots) {
        const box = this.worldBox(id);
        const target = command.edge === 'start' ? start(union) : command.edge === 'end' ? start(union) + size(union) - size(box) : start(union) + (size(union) - size(box)) / 2;
        offsets.set(id, target - start(box));
      }
    } else {
      const sorted = [...roots].sort((left, right) => start(this.worldBox(left)) + size(this.worldBox(left)) / 2 - (start(this.worldBox(right)) + size(this.worldBox(right)) / 2));
      const total = sorted.reduce((sum, id) => sum + size(this.worldBox(id)), 0);
      const gap = (size(union) - total) / (sorted.length - 1);
      let cursor = start(union);
      for (const id of sorted) {
        offsets.set(id, cursor - start(this.worldBox(id)));
        cursor += size(this.worldBox(id)) + gap;
      }
    }
    return this.moves(roots, (id) => (axis === 'x' ? { x: offsets.get(id) ?? 0, y: 0 } : { x: 0, y: offsets.get(id) ?? 0 }));
  }

  private resize(command: Extract<DiagramEditCommand, { kind: 'resize' | 'size' }>, roots: readonly string[]): DiagramEditPlan | { readonly diagnostics: readonly DiagramDiagnostic[] } {
    const commands: DiagramCommand[] = [];
    for (const id of roots) {
      const node = this.store.getRecord('nodes', id) as DiagramNode;
      const bounds = this.resizedBounds(node, command);
      if ('message' in bounds) {
        return { diagnostics: [bounds] };
      }
      const escape = this.escapes(node, bounds);
      if (escape) {
        return { diagnostics: [escape] };
      }
      if (!sameBounds(bounds, node.bounds)) {
        commands.push({ kind: 'update', collection: 'nodes', id, changes: { bounds } });
      }
    }
    return { commands, createdIds: [] };
  }

  /** The bounds of a node after a resize, keeping the anchor fixed in the parent's space; out-of-range sizes are rejected unless `clamp`. */
  resizedBounds(node: DiagramNode, command: Extract<DiagramEditCommand, { kind: 'resize' | 'size' }>, clamp = false): DiagramBounds | DiagramDiagnostic {
    const constraints = this.options.constraints?.get(node.id) ?? {};
    let width = command.kind === 'size' ? command.width : node.bounds.width * command.scaleX;
    let height = command.kind === 'size' ? command.height : node.bounds.height * command.scaleY;
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      return diagnostic('invalid-geometry', '', 'A size must be positive.');
    }
    if (constraints.aspectRatio) {
      const ratio = node.bounds.width / node.bounds.height;
      const scaleX = width / node.bounds.width;
      const scaleY = height / node.bounds.height;
      if (Math.abs(scaleX - 1) >= Math.abs(scaleY - 1)) {
        height = width / ratio;
      } else {
        width = height * ratio;
      }
    }
    const minWidth = constraints.minWidth ?? 1;
    const minHeight = constraints.minHeight ?? 1;
    const maxWidth = constraints.maxWidth ?? Number.POSITIVE_INFINITY;
    const maxHeight = constraints.maxHeight ?? Number.POSITIVE_INFINITY;
    if (width < minWidth - 1e-9 || height < minHeight - 1e-9 || width > maxWidth + 1e-9 || height > maxHeight + 1e-9) {
      if (!clamp) {
        return diagnostic('invalid-geometry', '', 'The size is outside the limits of the node.');
      }
      width = Math.min(maxWidth, Math.max(minWidth, width));
      height = Math.min(maxHeight, Math.max(minHeight, height));
    }
    const anchor = ANCHORS[command.anchor ?? 'nw'];
    const before = transformDiagramPoint(nodeDiagramMatrix(node.bounds, node.rotation), { x: anchor.x * node.bounds.width, y: anchor.y * node.bounds.height });
    const sized = { x: 0, y: 0, width, height };
    const after = transformDiagramPoint(nodeDiagramMatrix(sized, node.rotation), { x: anchor.x * width, y: anchor.y * height });
    return { x: before.x - after.x, y: before.y - after.y, width, height };
  }

  private rotate(command: Extract<DiagramEditCommand, { kind: 'rotate' }>, roots: readonly string[]): DiagramEditPlan | { readonly diagnostics: readonly DiagramDiagnostic[] } {
    if (!Number.isFinite(command.degrees)) {
      return { diagnostics: [diagnostic('invalid-geometry', '', 'The angle must be a finite number.')] };
    }
    const union = unionDiagramBounds(roots.map((id) => this.worldBox(id))) as DiagramBounds;
    const pivot = command.center ?? { x: union.x + union.width / 2, y: union.y + union.height / 2 };
    const turn = rotateDiagramMatrix(command.degrees, pivot);
    const commands: DiagramCommand[] = [];
    for (const id of roots) {
      const entry = this.scene().nodes.get(id);
      const node = this.store.getRecord('nodes', id) as DiagramNode;
      if (!entry) {
        continue;
      }
      const centre = transformDiagramPoint(entry.transform, { x: node.bounds.width / 2, y: node.bounds.height / 2 });
      const moved = transformDiagramPoint(turn, centre);
      const local = this.toParent(node, { x: moved.x - centre.x, y: moved.y - centre.y });
      const rotation = (((node.rotation + command.degrees) % 360) + 360) % 360;
      commands.push({ kind: 'update', collection: 'nodes', id, changes: { rotation, bounds: { ...node.bounds, x: node.bounds.x + local.x, y: node.bounds.y + local.y } } });
    }
    return { commands, createdIds: [] };
  }

  private order(direction: Extract<DiagramEditCommand, { kind: 'order' }>['direction'], targets: readonly string[]): DiagramEditPlan {
    const model = this.store.getSnapshot();
    const commands: DiagramCommand[] = [];
    for (const collection of ['nodes', 'connectors'] as const) {
      const ids: string[] = model[collection].map((record) => record.id);
      const moving = new Set(targets.filter((id) => ids.includes(id)));
      if (moving.size === 0) {
        continue;
      }
      let next: string[];
      if (direction === 'front' || direction === 'back') {
        const rest = ids.filter((id) => !moving.has(id));
        const picked = ids.filter((id) => moving.has(id));
        next = direction === 'front' ? [...rest, ...picked] : [...picked, ...rest];
      } else {
        next = [...ids];
        const indices = next.map((id, index) => (moving.has(id) ? index : -1)).filter((index) => index >= 0);
        const ordered = direction === 'forward' ? indices.reverse() : indices;
        for (const index of ordered) {
          const swap = direction === 'forward' ? index + 1 : index - 1;
          if (swap >= 0 && swap < next.length && !moving.has(next[swap])) {
            [next[index], next[swap]] = [next[swap], next[index]];
          }
        }
      }
      if (next.some((id, index) => id !== ids[index])) {
        commands.push({ kind: 'reorder', collection, ids: next });
      }
    }
    return { commands, createdIds: [] };
  }

  private descendants(roots: readonly string[]): string[] {
    const model = this.store.getSnapshot();
    const found: string[] = [];
    const stack = [...roots];
    while (stack.length > 0) {
      const id = stack.pop() as string;
      for (const node of model.nodes) {
        if (node.parentId === id) {
          found.push(node.id);
          stack.push(node.id);
        }
      }
    }
    return found;
  }

  private duplicate(roots: readonly string[], connectorIds: readonly string[], offset: DiagramPoint): DiagramEditPlan {
    const model: DiagramModel = this.store.getSnapshot();
    const taken = new Set<string>();
    for (const record of [...model.pages, ...model.layers, ...model.nodes, ...model.connectors]) {
      taken.add(record.id);
    }
    for (const node of model.nodes) {
      node.ports.forEach((port) => taken.add(port.id));
      node.labels.forEach((label) => taken.add(label.id));
      node.compartments?.forEach((compartment) => {
        taken.add(compartment.id);
        compartment.rows.forEach((row) => taken.add(row.id));
      });
    }
    model.connectors.forEach((connector) => connector.labels.forEach((label) => taken.add(label.id)));
    const copied = new Set([...roots, ...this.descendants(roots)]);
    const map = new Map<string, string>();
    const remap = (id: string) => {
      if (!map.has(id)) {
        map.set(id, uniqueId(id, taken));
      }
      return map.get(id) as string;
    };
    const commands: DiagramCommand[] = [];
    const created: string[] = [];
    for (const node of model.nodes) {
      if (!copied.has(node.id)) {
        continue;
      }
      const isRoot = roots.includes(node.id);
      const shift = isRoot ? this.toParent(node, offset) : { x: 0, y: 0 };
      const record: DiagramNode = {
        ...node,
        id: remap(node.id),
        parentId: node.parentId && copied.has(node.parentId) ? remap(node.parentId) : node.parentId,
        bounds: { ...node.bounds, x: node.bounds.x + shift.x, y: node.bounds.y + shift.y },
        ports: node.ports.map((port) => ({ ...port, id: remap(port.id) })),
        labels: node.labels.map((label) => ({ ...label, id: remap(label.id) })),
        ...(node.compartments
          ? { compartments: node.compartments.map((compartment) => ({ ...compartment, id: remap(compartment.id), rows: compartment.rows.map((row) => ({ ...row, id: remap(row.id), ...(row.leftPortId ? { leftPortId: remap(row.leftPortId) } : {}), ...(row.rightPortId ? { rightPortId: remap(row.rightPortId) } : {}) })) })) }
          : {}),
      };
      commands.push({ kind: 'add', collection: 'nodes', record: record.attachment && record.parentId ? { ...record, attachment: { ...record.attachment, nodeId: record.parentId } } : record });
      created.push(record.id);
    }
    for (const connector of model.connectors) {
      const endsCopied = [connector.source, connector.target].every((end) => end.kind === 'node' && copied.has(end.nodeId));
      if (!endsCopied && !connectorIds.includes(connector.id)) {
        continue;
      }
      const end = (endpoint: DiagramConnector['source']): DiagramConnector['source'] => {
        if (endpoint.kind === 'node' && copied.has(endpoint.nodeId)) {
          return { kind: 'node', nodeId: remap(endpoint.nodeId), ...(endpoint.portId ? { portId: remap(endpoint.portId) } : {}) };
        }
        return endpoint;
      };
      const shift = connectorIds.includes(connector.id) && !endsCopied ? offset : { x: 0, y: 0 };
      const point = (value: DiagramPoint) => ({ x: value.x + shift.x, y: value.y + shift.y });
      const record: DiagramConnector = {
        ...connector,
        id: remap(connector.id),
        parentId: connector.parentId && copied.has(connector.parentId) ? remap(connector.parentId) : connector.parentId,
        source: end(connector.source),
        target: end(connector.target),
        waypoints: connector.waypoints.map(point),
        labels: connector.labels.map((label) => ({ ...label, id: remap(label.id) })),
      };
      commands.push({ kind: 'add', collection: 'connectors', record });
      created.push(record.id);
    }
    return { commands, createdIds: created };
  }

  private remove(roots: readonly string[], connectorIds: readonly string[]): DiagramEditPlan {
    const model = this.store.getSnapshot();
    const nodes = new Set([...roots, ...this.descendants(roots)]);
    const connectors = new Set(connectorIds);
    for (const connector of model.connectors) {
      if (
        (connector.source.kind === 'node' && nodes.has(connector.source.nodeId)) ||
        (connector.target.kind === 'node' && nodes.has(connector.target.nodeId)) ||
        (connector.parentId && nodes.has(connector.parentId))
      ) {
        connectors.add(connector.id);
      }
    }
    const commands: DiagramCommand[] = [];
    for (const id of connectors) {
      commands.push({ kind: 'remove', collection: 'connectors', id });
    }
    const ordered = model.nodes.filter((node) => nodes.has(node.id)).map((node) => node.id).reverse();
    const depth = (id: string) => {
      let level = 0;
      let parent = this.store.getRecord('nodes', id)?.parentId;
      while (parent) {
        level += 1;
        parent = this.store.getRecord('nodes', parent)?.parentId;
      }
      return level;
    };
    ordered.sort((left, right) => depth(right) - depth(left));
    for (const id of ordered) {
      commands.push({ kind: 'remove', collection: 'nodes', id });
    }
    return { commands, createdIds: [] };
  }
}
