import type { DiagramCommand } from './commands';
import { type DiagramDiagnostic, diagnostic } from './diagnostics';
import type { DiagramAvailability, DiagramEditor, DiagramEditResult } from './editor';
import { DIAGRAM_IDENTITY, type DiagramMatrix, invertDiagramMatrix, transformDiagramPoint, unionDiagramBounds } from './geometry';
import type { DiagramBounds, DiagramConnector, DiagramContainer, DiagramLayer, DiagramModel, DiagramNode, DiagramPage } from './model.types';
import type { DiagramSceneCache } from './scene-cache';

/** A change to the structure of a document: grouping, ownership, containers, pages and layers. */
export type DiagramStructureCommand =
  | { readonly kind: 'group'; readonly ids: readonly string[]; readonly group?: Partial<DiagramNode> }
  | { readonly kind: 'ungroup'; readonly id: string }
  | { readonly kind: 'reparent'; readonly ids: readonly string[]; readonly parentId: string | null; readonly pageId?: string; readonly layerId?: string }
  | { readonly kind: 'container'; readonly id: string; readonly value: DiagramContainer | null }
  | { readonly kind: 'page-add'; readonly page: Pick<DiagramPage, 'id' | 'name'>; readonly layer: Pick<DiagramLayer, 'id' | 'name'> }
  | { readonly kind: 'page-update'; readonly id: string; readonly name: string }
  | { readonly kind: 'page-remove'; readonly id: string; readonly cascade?: boolean }
  | { readonly kind: 'layer-add'; readonly layer: Pick<DiagramLayer, 'id' | 'name' | 'pageId' | 'visible' | 'locked'>; readonly index?: number }
  | { readonly kind: 'layer-update'; readonly id: string; readonly name?: string; readonly visible?: boolean; readonly locked?: boolean }
  | { readonly kind: 'layer-order'; readonly pageId: string; readonly ids: readonly string[] }
  | { readonly kind: 'layer-remove'; readonly id: string; readonly relocateTo?: string };

type Plan = { readonly commands: DiagramCommand[]; readonly createdIds: string[] } | { readonly diagnostics: readonly DiagramDiagnostic[] };

function refuse(message: string, code: 'invalid-command' | 'invalid-reference' | 'duplicate-id' = 'invalid-command'): Plan {
  return { diagnostics: [diagnostic(code, '', message)] };
}

function angleOf(matrix: DiagramMatrix): number {
  return (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI;
}

function normalizeAngle(degrees: number): number {
  const value = ((degrees % 360) + 360) % 360;
  return Math.abs(value) < 1e-9 || Math.abs(value - 360) < 1e-9 ? 0 : value;
}

/**
 * Structure editing of a document: group, ungroup and reparent nodes keeping their place in the world (also through
 * rotated parents), container settings, pages and layers. Every command is checked against the edit policy and runs
 * as one undoable transaction.
 */
export class DiagramStructure {
  constructor(
    private readonly cache: DiagramSceneCache,
    private readonly editor: DiagramEditor,
  ) {}

  /** Whether a command would run now. */
  availability(command: DiagramStructureCommand): DiagramAvailability {
    const plan = this.plan(command);
    return 'diagnostics' in plan ? { available: false, diagnostics: plan.diagnostics } : { available: true, diagnostics: [] };
  }

  /** Runs a command as one transaction. */
  execute(command: DiagramStructureCommand): DiagramEditResult {
    const plan = this.plan(command);
    if ('diagnostics' in plan) {
      return { status: 'rejected', diagnostics: plan.diagnostics, createdIds: [] };
    }
    return this.editor.commit(plan);
  }

  private get model(): DiagramModel {
    return this.cache.store.getSnapshot();
  }

  private node(id: string): DiagramNode | undefined {
    return this.cache.store.getRecord('nodes', id);
  }

  private worldOf(id: string | undefined): DiagramMatrix {
    return (id ? this.cache.scene.nodes.get(id)?.transform : undefined) ?? DIAGRAM_IDENTITY;
  }

  private descendants(ids: readonly string[]): Set<string> {
    const set = new Set(ids);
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

  private roots(ids: readonly string[]): string[] {
    const set = new Set(ids.filter((id) => this.node(id)));
    return [...set].filter((id) => {
      let parent = this.node(id)?.parentId;
      while (parent) {
        if (set.has(parent)) {
          return false;
        }
        parent = this.node(parent)?.parentId;
      }
      return true;
    });
  }

  private rebased(node: DiagramNode, from: string | undefined, to: string | undefined): Pick<DiagramNode, 'bounds' | 'rotation'> {
    const before = this.worldOf(from);
    const after = this.worldOf(to);
    const centre = transformDiagramPoint(before, { x: node.bounds.x + node.bounds.width / 2, y: node.bounds.y + node.bounds.height / 2 });
    const local = transformDiagramPoint(invertDiagramMatrix(after) ?? DIAGRAM_IDENTITY, centre);
    return {
      bounds: { ...node.bounds, x: local.x - node.bounds.width / 2, y: local.y - node.bounds.height / 2 },
      rotation: normalizeAngle(node.rotation + angleOf(before) - angleOf(after)),
    };
  }

  private moveBlocked(ids: readonly string[]): Plan | null {
    for (const id of ids) {
      const node = this.node(id);
      if (!node) {
        return refuse('A node does not exist.', 'invalid-reference');
      }
      if (node.laneOf) {
        return refuse('Lanes move with their pool.');
      }
      const blocked = this.editor.blocked(id, 'move');
      if (blocked) {
        return { diagnostics: [blocked] };
      }
    }
    return null;
  }

  private reparentCommands(roots: readonly string[], parentId: string | null, pageId: string, layerId: string): Plan {
    const parent = parentId ? this.node(parentId) : undefined;
    const subtree = this.descendants(roots);
    if (parentId && subtree.has(parentId)) {
      return { diagnostics: [diagnostic('ownership-cycle', '', 'A node cannot go into itself or its own content.')] };
    }
    const commands: DiagramCommand[] = [];
    const movesPage = this.model.nodes.some((node) => subtree.has(node.id) && node.pageId !== pageId);
    for (const id of roots) {
      const node = this.node(id) as DiagramNode;
      const placed = this.rebased(node, node.parentId, parentId ?? undefined);
      commands.push({
        kind: 'update',
        collection: 'nodes',
        id,
        changes: { ...placed, parentId: parent?.id, pageId, layerId, attachment: undefined, phaseId: undefined },
      });
    }
    for (const node of this.model.nodes) {
      if (subtree.has(node.id) && !roots.includes(node.id) && (node.pageId !== pageId || node.layerId !== layerId)) {
        commands.push({ kind: 'update', collection: 'nodes', id: node.id, changes: { pageId, layerId } });
      }
    }
    if (movesPage) {
      for (const connector of this.model.connectors) {
        const ends = [connector.source, connector.target].map((end) => (end.kind === 'node' ? subtree.has(end.nodeId) : null));
        const inside = ends.filter((value) => value === true).length;
        const outside = ends.filter((value) => value === false).length;
        if (inside > 0 && outside > 0) {
          return refuse('A connector would join two pages; move the whole connected group.');
        }
        if (inside > 0 || (connector.parentId && subtree.has(connector.parentId))) {
          commands.push({ kind: 'update', collection: 'connectors', id: connector.id, changes: { pageId, layerId } });
        }
      }
      for (const node of this.model.nodes) {
        if (node.link?.nodeId && subtree.has(node.link.nodeId) && node.link.pageId !== pageId) {
          commands.push({ kind: 'update', collection: 'nodes', id: node.id, changes: { link: { pageId, nodeId: node.link.nodeId } } });
        }
      }
    }
    return { commands, createdIds: [] };
  }

  private target(parentId: string | null, pageId: string | undefined, layerId: string | undefined, fallback: DiagramNode): { pageId: string; layerId: string } | Plan {
    const parent = parentId ? this.node(parentId) : undefined;
    if (parentId && (!parent || !parent.container || parent.frame)) {
      return refuse('The destination is not a container.', 'invalid-reference');
    }
    if (parent) {
      const blocked = this.editor.blocked(parent.id, 'content');
      if (blocked) {
        return { diagnostics: [blocked] };
      }
    }
    const page = parent?.pageId ?? pageId ?? fallback.pageId;
    if (!this.model.pages.some((candidate) => candidate.id === page)) {
      return refuse('The page does not exist.', 'invalid-reference');
    }
    const layers = this.model.layers.filter((layer) => layer.pageId === page);
    const layer = parent?.layerId ?? layerId ?? (page === fallback.pageId ? fallback.layerId : layers.find((candidate) => !candidate.locked)?.id);
    const record = layers.find((candidate) => candidate.id === layer);
    if (!record) {
      return refuse('The layer is not on the page.', 'invalid-reference');
    }
    if (record.locked) {
      return refuse('The layer is locked.');
    }
    return { pageId: page, layerId: record.id };
  }

  private plan(command: DiagramStructureCommand): Plan {
    if (this.editor.editing.readOnly) {
      return refuse('The diagram is read-only.');
    }
    switch (command.kind) {
      case 'reparent': {
        const roots = this.roots(command.ids);
        if (roots.length === 0) {
          return refuse('Nothing to move.');
        }
        const blocked = this.moveBlocked(roots);
        if (blocked) {
          return blocked;
        }
        const target = this.target(command.parentId, command.pageId, command.layerId, this.node(roots[0]) as DiagramNode);
        return 'commands' in target || 'diagnostics' in target ? target : this.reparentCommands(roots, command.parentId, target.pageId, target.layerId);
      }
      case 'group':
        return this.group(command);
      case 'ungroup':
        return this.ungroup(command.id);
      case 'container': {
        const node = this.node(command.id);
        if (!node) {
          return refuse('The node does not exist.', 'invalid-reference');
        }
        const blocked = this.editor.blocked(node.id, 'content');
        if (blocked) {
          return { diagnostics: [blocked] };
        }
        if (!command.value && this.model.nodes.some((child) => child.parentId === node.id)) {
          return refuse('A container with content stays a container.');
        }
        if (node.frame || node.pool || node.laneOf) {
          return refuse('Frames, pools and lanes keep their own container settings.');
        }
        return { commands: [{ kind: 'update', collection: 'nodes', id: node.id, changes: { container: command.value ?? undefined } }], createdIds: [] };
      }
      default:
        return this.pagesAndLayers(command);
    }
  }

  private group(command: Extract<DiagramStructureCommand, { kind: 'group' }>): Plan {
    const roots = this.roots(command.ids);
    if (roots.length === 0) {
      return refuse('Nothing to group.');
    }
    const blocked = this.moveBlocked(roots);
    if (blocked) {
      return blocked;
    }
    const first = this.node(roots[0]) as DiagramNode;
    const parentId = first.parentId;
    if (roots.some((id) => this.node(id)?.parentId !== parentId || this.node(id)?.layerId !== first.layerId)) {
      return refuse('Grouped nodes share a parent and a layer.');
    }
    const taken = new Set([...this.model.nodes.map((node) => node.id), ...this.model.connectors.map((connector) => connector.id), ...this.model.pages.map((page) => page.id), ...this.model.layers.map((layer) => layer.id)]);
    let id = command.group?.id;
    if (id && taken.has(id)) {
      return refuse('The group id is taken.', 'duplicate-id');
    }
    if (!id) {
      id = 'group';
      for (let suffix = 2; taken.has(id); suffix += 1) {
        id = `group-${suffix}`;
      }
    }
    const container = command.group?.container ?? { padding: 12 };
    const padding = container.padding ?? 12;
    const parentWorld = this.worldOf(parentId);
    const toParent = invertDiagramMatrix(parentWorld) ?? DIAGRAM_IDENTITY;
    const corners = roots.flatMap((root) => {
      const entry = this.cache.scene.nodes.get(root);
      const box = entry?.worldBounds as DiagramBounds;
      return [
        transformDiagramPoint(toParent, { x: box.x, y: box.y }),
        transformDiagramPoint(toParent, { x: box.x + box.width, y: box.y + box.height }),
        transformDiagramPoint(toParent, { x: box.x + box.width, y: box.y }),
        transformDiagramPoint(toParent, { x: box.x, y: box.y + box.height }),
      ];
    });
    const union = unionDiagramBounds(corners.map((point) => ({ x: point.x, y: point.y, width: 0, height: 0 }))) as DiagramBounds;
    const group: DiagramNode = {
      type: 'container',
      ports: [],
      labels: [],
      ...command.group,
      id,
      pageId: first.pageId,
      layerId: first.layerId,
      ...(parentId ? { parentId } : {}),
      bounds: command.group?.bounds ?? { x: union.x - padding, y: union.y - padding, width: union.width + padding * 2, height: union.height + padding * 2 },
      rotation: command.group?.rotation ?? 0,
      container,
    };
    const index = Math.min(...roots.map((root) => this.model.nodes.findIndex((node) => node.id === root)));
    const commands: DiagramCommand[] = [{ kind: 'add', collection: 'nodes', record: group, index }];
    const before = this.worldOf(parentId);
    const after = transformDiagramPoint(before, { x: group.bounds.x, y: group.bounds.y });
    for (const root of roots) {
      const node = this.node(root) as DiagramNode;
      const centre = transformDiagramPoint(before, { x: node.bounds.x + node.bounds.width / 2, y: node.bounds.y + node.bounds.height / 2 });
      const groupWorld = { a: before.a, b: before.b, c: before.c, d: before.d, e: after.x, f: after.y };
      const local = transformDiagramPoint(invertDiagramMatrix(groupWorld) ?? DIAGRAM_IDENTITY, centre);
      commands.push({
        kind: 'update',
        collection: 'nodes',
        id: root,
        changes: { parentId: id, bounds: { ...node.bounds, x: local.x - node.bounds.width / 2, y: local.y - node.bounds.height / 2 }, attachment: undefined },
      });
    }
    return { commands, createdIds: [id] };
  }

  private ungroup(id: string): Plan {
    const group = this.node(id);
    if (!group?.container || group.pool || group.laneOf) {
      return refuse('Only a plain container can be ungrouped.', 'invalid-reference');
    }
    const blocked = this.editor.blocked(id, 'delete');
    if (blocked) {
      return { diagnostics: [blocked] };
    }
    if (this.model.connectors.some((connector) => [connector.source, connector.target].some((end) => end.kind === 'node' && end.nodeId === id))) {
      return refuse('Connectors end at the group.');
    }
    if (this.model.nodes.some((node) => node.link?.nodeId === id || node.attachment?.nodeId === id)) {
      return refuse('Links or attached nodes point at the group.');
    }
    const children = this.model.nodes.filter((node) => node.parentId === id).map((node) => node.id);
    const moved = children.length > 0 ? this.reparentCommands(children, group.parentId ?? null, group.pageId, group.layerId) : { commands: [], createdIds: [] };
    if ('diagnostics' in moved) {
      return moved;
    }
    const connectorMoves: DiagramCommand[] = this.model.connectors
      .filter((connector) => connector.parentId === id)
      .map((connector) => ({ kind: 'update', collection: 'connectors', id: connector.id, changes: { parentId: group.parentId } }));
    return { commands: [...moved.commands, ...connectorMoves, { kind: 'remove', collection: 'nodes', id }], createdIds: children };
  }

  private pagesAndLayers(command: Exclude<DiagramStructureCommand, { kind: 'group' | 'ungroup' | 'reparent' | 'container' }>): Plan {
    const model = this.model;
    const ids = new Set([...model.pages.map((page) => page.id), ...model.layers.map((layer) => layer.id), ...model.nodes.map((node) => node.id), ...model.connectors.map((connector) => connector.id)]);
    switch (command.kind) {
      case 'page-add':
        if (ids.has(command.page.id) || ids.has(command.layer.id) || command.page.id === command.layer.id) {
          return refuse('The page or layer id is taken.', 'duplicate-id');
        }
        return {
          commands: [
            { kind: 'add', collection: 'pages', record: { id: command.page.id, name: command.page.name } },
            { kind: 'add', collection: 'layers', record: { id: command.layer.id, name: command.layer.name, pageId: command.page.id } },
          ],
          createdIds: [command.page.id],
        };
      case 'page-update':
        return model.pages.some((page) => page.id === command.id)
          ? { commands: [{ kind: 'update', collection: 'pages', id: command.id, changes: { name: command.name } }], createdIds: [] }
          : refuse('The page does not exist.', 'invalid-reference');
      case 'page-remove': {
        if (!model.pages.some((page) => page.id === command.id)) {
          return refuse('The page does not exist.', 'invalid-reference');
        }
        const nodes = model.nodes.filter((node) => node.pageId === command.id);
        const connectors = model.connectors.filter((connector) => connector.pageId === command.id);
        if ((nodes.length > 0 || connectors.length > 0) && !command.cascade) {
          return refuse('The page has content; remove it with cascade.');
        }
        if (model.nodes.some((node) => node.pageId !== command.id && node.link?.pageId === command.id)) {
          return refuse('Links on other pages point at this page.');
        }
        return {
          commands: [
            ...connectors.map((connector): DiagramCommand => ({ kind: 'remove', collection: 'connectors', id: connector.id })),
            ...[...nodes].reverse().map((node): DiagramCommand => ({ kind: 'remove', collection: 'nodes', id: node.id })),
            ...model.layers.filter((layer) => layer.pageId === command.id).map((layer): DiagramCommand => ({ kind: 'remove', collection: 'layers', id: layer.id })),
            { kind: 'remove', collection: 'pages', id: command.id },
          ],
          createdIds: [],
        };
      }
      case 'layer-add':
        if (ids.has(command.layer.id)) {
          return refuse('The layer id is taken.', 'duplicate-id');
        }
        if (!model.pages.some((page) => page.id === command.layer.pageId)) {
          return refuse('The page does not exist.', 'invalid-reference');
        }
        return { commands: [{ kind: 'add', collection: 'layers', record: { ...command.layer }, ...(command.index === undefined ? {} : { index: this.layerIndex(command.layer.pageId, command.index) }) }], createdIds: [command.layer.id] };
      case 'layer-update': {
        if (!model.layers.some((layer) => layer.id === command.id)) {
          return refuse('The layer does not exist.', 'invalid-reference');
        }
        const changes: Partial<DiagramLayer> = {};
        if (command.name !== undefined) {
          Object.assign(changes, { name: command.name });
        }
        if (command.visible !== undefined) {
          Object.assign(changes, { visible: command.visible ? undefined : false });
        }
        if (command.locked !== undefined) {
          Object.assign(changes, { locked: command.locked ? true : undefined });
        }
        return { commands: [{ kind: 'update', collection: 'layers', id: command.id, changes }], createdIds: [] };
      }
      case 'layer-order': {
        const current = model.layers.filter((layer) => layer.pageId === command.pageId).map((layer) => layer.id);
        if (current.length !== command.ids.length || !current.every((id) => command.ids.includes(id))) {
          return refuse('List every layer of the page once.');
        }
        const queue = [...command.ids];
        const ordered = model.layers.map((layer) => (layer.pageId === command.pageId ? (queue.shift() as string) : layer.id));
        return { commands: [{ kind: 'reorder', collection: 'layers', ids: ordered }], createdIds: [] };
      }
      default:
        return this.removeLayer(command);
    }
  }

  private layerIndex(pageId: string, index: number): number {
    const layers = this.model.layers;
    const own = layers.map((layer, position) => ({ layer, position })).filter((entry) => entry.layer.pageId === pageId);
    if (own.length === 0) {
      return layers.length;
    }
    const clamped = Math.max(0, Math.min(index, own.length));
    return clamped < own.length ? own[clamped].position : own[own.length - 1].position + 1;
  }

  private removeLayer(command: Extract<DiagramStructureCommand, { kind: 'layer-remove' }>): Plan {
    const model = this.model;
    const layer = model.layers.find((candidate) => candidate.id === command.id);
    if (!layer) {
      return refuse('The layer does not exist.', 'invalid-reference');
    }
    const nodes = model.nodes.filter((node) => node.layerId === layer.id);
    const connectors = model.connectors.filter((connector: DiagramConnector) => connector.layerId === layer.id);
    if (nodes.length === 0 && connectors.length === 0) {
      return { commands: [{ kind: 'remove', collection: 'layers', id: layer.id }], createdIds: [] };
    }
    const destination = command.relocateTo ? model.layers.find((candidate) => candidate.id === command.relocateTo) : undefined;
    if (!destination || destination.pageId !== layer.pageId || destination.id === layer.id) {
      return refuse('A layer with content needs another layer of its page to take it.');
    }
    return {
      commands: [
        ...nodes.map((node): DiagramCommand => ({ kind: 'update', collection: 'nodes', id: node.id, changes: { layerId: destination.id } })),
        ...connectors.map((connector): DiagramCommand => ({ kind: 'update', collection: 'connectors', id: connector.id, changes: { layerId: destination.id } })),
        { kind: 'remove', collection: 'layers', id: layer.id },
      ],
      createdIds: [],
    };
  }
}
