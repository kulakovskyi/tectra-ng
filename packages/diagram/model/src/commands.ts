import { type DiagramDiagnostic, type DiagramResult, diagnostic, failure, success } from './diagnostics';
import { deepEqual, deepFreeze, isPlainObject, withoutUndefined } from './json';
import type { DiagramCollection, DiagramCollectionRecords, DiagramJsonObject, DiagramModel, DiagramModelInput } from './model.types';
import { createDiagramModel } from './normalize';
import { validateDiagramModel } from './validate';

/** A change to the records of one collection. */
export type DiagramCollectionCommand<C extends DiagramCollection> =
  | { readonly kind: 'add'; readonly collection: C; readonly record: DiagramCollectionRecords[C]; readonly index?: number }
  | { readonly kind: 'replace'; readonly collection: C; readonly record: DiagramCollectionRecords[C] }
  | { readonly kind: 'update'; readonly collection: C; readonly id: string; readonly changes: Partial<Omit<DiagramCollectionRecords[C], 'id'>> }
  | { readonly kind: 'remove'; readonly collection: C; readonly id: string }
  | { readonly kind: 'reorder'; readonly collection: C; readonly ids: readonly string[] };

/** Model-level fields a command can change. */
export interface DiagramModelChanges {
  /** Application data of the document. */
  readonly data?: DiagramJsonObject;
  /** Data of extensions on the document. */
  readonly extensions?: DiagramJsonObject;
}

/**
 * One step of a transaction. `add` inserts at `index` (the end when omitted), `replace` swaps a whole record,
 * `update` merges fields (a field set to `undefined` is removed), `reorder` lists every id of the collection once,
 * `replace-model` swaps the document, `model-update` changes the document's `data` / `extensions`.
 */
export type DiagramCommand =
  | DiagramCollectionCommand<'pages'>
  | DiagramCollectionCommand<'layers'>
  | DiagramCollectionCommand<'nodes'>
  | DiagramCollectionCommand<'connectors'>
  | { readonly kind: 'replace-model'; readonly model: DiagramModelInput | DiagramModel }
  | { readonly kind: 'model-update'; readonly changes: DiagramModelChanges };

/** A recorded change: enough to apply it again or to reverse it. */
export type DiagramPatch =
  | {
      readonly kind: 'record';
      readonly collection: DiagramCollection;
      readonly id: string;
      readonly before: DiagramCollectionRecords[DiagramCollection] | null;
      readonly after: DiagramCollectionRecords[DiagramCollection] | null;
      readonly index: number;
    }
  | { readonly kind: 'order'; readonly collection: DiagramCollection; readonly before: readonly string[]; readonly after: readonly string[] }
  | { readonly kind: 'metadata'; readonly before: DiagramModelChanges; readonly after: DiagramModelChanges }
  | { readonly kind: 'model'; readonly before: DiagramModel; readonly after: DiagramModel };

/** A model with the patches that led to it from the previous one. */
export interface DiagramChange {
  /** The new, validated and frozen model. */
  readonly model: DiagramModel;
  /** Patches in the order they were applied; empty when nothing changed. */
  readonly patches: readonly DiagramPatch[];
}

const COLLECTIONS: readonly DiagramCollection[] = ['pages', 'layers', 'nodes', 'connectors'];

type AnyRecord = DiagramCollectionRecords[DiagramCollection];

class WorkingCollection {
  private items: AnyRecord[] | null = null;
  private positions: Map<string, number> | null = null;

  constructor(private readonly source: readonly AnyRecord[]) {}

  get list(): readonly AnyRecord[] {
    return this.items ?? this.source;
  }

  get changed(): boolean {
    return this.items !== null;
  }

  indexOf(id: string): number {
    if (!this.positions) {
      this.positions = new Map(this.list.map((record, index) => [record.id, index]));
    }
    return this.positions.get(id) ?? -1;
  }

  private writable(): AnyRecord[] {
    if (!this.items) {
      this.items = [...this.source];
    }
    return this.items;
  }

  set(index: number, record: AnyRecord): void {
    this.writable()[index] = record;
  }

  insert(index: number, record: AnyRecord): void {
    this.writable().splice(index, 0, record);
    this.positions = null;
  }

  removeAt(index: number): void {
    this.writable().splice(index, 1);
    this.positions = null;
  }

  replaceAll(records: AnyRecord[]): void {
    this.items = records;
    this.positions = null;
  }
}

function modelChanges(model: DiagramModel): DiagramModelChanges {
  return withoutUndefined({ data: model.data, extensions: model.extensions });
}

function copyRecord(value: unknown): AnyRecord {
  return JSON.parse(JSON.stringify(value)) as AnyRecord;
}

class Applier {
  readonly patches: DiagramPatch[] = [];
  readonly issues: DiagramDiagnostic[] = [];
  private collections: Record<DiagramCollection, WorkingCollection>;
  private metadata: DiagramModelChanges;
  private base: DiagramModel;

  constructor(model: DiagramModel) {
    this.base = model;
    this.collections = this.open(model);
    this.metadata = modelChanges(model);
  }

  private open(model: DiagramModel): Record<DiagramCollection, WorkingCollection> {
    return {
      pages: new WorkingCollection(model.pages),
      layers: new WorkingCollection(model.layers),
      nodes: new WorkingCollection(model.nodes),
      connectors: new WorkingCollection(model.connectors),
    };
  }

  apply(command: DiagramCommand, path: string): void {
    if (!isPlainObject(command)) {
      this.issues.push(diagnostic('invalid-command', path, 'A command must be an object.'));
      return;
    }
    switch (command.kind) {
      case 'replace-model':
        return this.replaceModel(command.model, path);
      case 'model-update':
        return this.updateModel(command.changes, path);
      case 'add':
      case 'replace':
      case 'update':
      case 'remove':
      case 'reorder':
        if (!COLLECTIONS.includes(command.collection)) {
          this.issues.push(diagnostic('invalid-command', `${path}/collection`, 'The collection must be pages, layers, nodes or connectors.'));
          return;
        }
        return this.collectionCommand(command, path);
      default:
        this.issues.push(diagnostic('invalid-command', `${path}/kind`, 'Unknown command kind.'));
    }
  }

  private collectionCommand(command: DiagramCollectionCommand<DiagramCollection>, path: string): void {
    const collection = this.collections[command.collection];
    if (command.kind === 'reorder') {
      return this.reorder(command.collection, collection, command.ids, path);
    }
    if (command.kind === 'add' || command.kind === 'replace') {
      if (!isPlainObject(command.record) || typeof command.record.id !== 'string') {
        this.issues.push(diagnostic('invalid-command', `${path}/record`, 'The record must be an object with an id.'));
        return;
      }
    }
    const id = command.kind === 'add' || command.kind === 'replace' ? command.record.id : command.id;
    const index = collection.indexOf(id);
    if (command.kind === 'add') {
      if (index >= 0) {
        this.issues.push(diagnostic('duplicate-id', `${path}/record/id`, 'A record with this id already exists.'));
        return;
      }
      const at = command.index ?? collection.list.length;
      if (!Number.isInteger(at) || at < 0 || at > collection.list.length) {
        this.issues.push(diagnostic('invalid-command', `${path}/index`, 'The index is outside the collection.'));
        return;
      }
      const record = copyRecord(command.record);
      collection.insert(at, record);
      this.patches.push({ kind: 'record', collection: command.collection, id, before: null, after: record, index: at });
      return;
    }
    if (index < 0) {
      this.issues.push(diagnostic('invalid-reference', `${path}/id`, 'No record has this id.'));
      return;
    }
    const before = collection.list[index];
    if (command.kind === 'remove') {
      collection.removeAt(index);
      this.patches.push({ kind: 'record', collection: command.collection, id, before, after: null, index });
      return;
    }
    let after: AnyRecord;
    if (command.kind === 'replace') {
      after = copyRecord(command.record);
    } else {
      if (!isPlainObject(command.changes) || 'id' in command.changes) {
        this.issues.push(diagnostic('invalid-command', `${path}/changes`, 'Changes must be an object without an id.'));
        return;
      }
      after = withoutUndefined({ ...before, ...copyRecord(withoutUndefined(command.changes)), ...this.removals(command.changes) }) as AnyRecord;
    }
    if (deepEqual(before, after)) {
      return;
    }
    collection.set(index, after);
    this.patches.push({ kind: 'record', collection: command.collection, id, before, after, index });
  }

  private removals(changes: object): Record<string, undefined> {
    const removed: Record<string, undefined> = {};
    for (const [key, value] of Object.entries(changes)) {
      if (value === undefined) {
        removed[key] = undefined;
      }
    }
    return removed;
  }

  private reorder(name: DiagramCollection, collection: WorkingCollection, ids: readonly string[], path: string): void {
    const current = collection.list.map((record) => record.id);
    const valid = Array.isArray(ids) && ids.length === current.length && new Set(ids).size === ids.length && ids.every((id) => collection.indexOf(id) >= 0);
    if (!valid) {
      this.issues.push(diagnostic('invalid-command', `${path}/ids`, 'A reorder lists every id of the collection exactly once.'));
      return;
    }
    if (ids.every((id, index) => id === current[index])) {
      return;
    }
    collection.replaceAll(ids.map((id) => collection.list[collection.indexOf(id)]));
    this.patches.push({ kind: 'order', collection: name, before: current, after: [...ids] });
  }

  private replaceModel(input: DiagramModelInput | DiagramModel, path: string): void {
    const result = createDiagramModel(input);
    if (!result.ok) {
      this.issues.push(...result.diagnostics.map((item) => ({ ...item, path: `${path}/model${item.path}` })));
      return;
    }
    const before = this.build();
    if (deepEqual(before, result.value)) {
      return;
    }
    this.base = result.value;
    this.collections = this.open(result.value);
    this.metadata = modelChanges(result.value);
    this.patches.push({ kind: 'model', before, after: result.value });
  }

  private updateModel(changes: DiagramModelChanges, path: string): void {
    if (!isPlainObject(changes) || Object.keys(changes).some((key) => key !== 'data' && key !== 'extensions')) {
      this.issues.push(diagnostic('invalid-command', `${path}/changes`, 'Only data and extensions of the document can change.'));
      return;
    }
    const after = withoutUndefined({ ...this.metadata, ...JSON.parse(JSON.stringify(changes)), ...this.removals(changes) }) as DiagramModelChanges;
    if (deepEqual(this.metadata, after)) {
      return;
    }
    this.patches.push({ kind: 'metadata', before: this.metadata, after });
    this.metadata = after;
  }

  build(): DiagramModel {
    const changed = COLLECTIONS.some((name) => this.collections[name].changed);
    const metadataChanged = !deepEqual(this.metadata, modelChanges(this.base));
    if (!changed && !metadataChanged) {
      return this.base;
    }
    return withoutUndefined({
      schemaVersion: 1,
      id: this.base.id,
      ...this.metadata,
      pages: this.collections.pages.list,
      layers: this.collections.layers.list,
      nodes: this.collections.nodes.list,
      connectors: this.collections.connectors.list,
    }) as DiagramModel;
  }
}

/**
 * Applies commands to a model in order, atomically: the result is the new validated model with its patches,
 * or the diagnostics that stopped it (the model is never half changed).
 */
export function applyDiagramCommands(model: DiagramModel, commands: readonly DiagramCommand[]): DiagramResult<DiagramChange> {
  if (!Array.isArray(commands)) {
    return failure([diagnostic('invalid-command', '/commands', 'Commands must be an array.')]);
  }
  const applier = new Applier(model);
  commands.forEach((command, index) => {
    if (applier.issues.length === 0) {
      applier.apply(command, `/commands/${index}`);
    }
  });
  if (applier.issues.length > 0) {
    return failure(applier.issues);
  }
  if (applier.patches.length === 0) {
    return success({ model, patches: [] });
  }
  const next = applier.build();
  const validation = validateDiagramModel(next);
  if (!validation.ok) {
    return failure(validation.diagnostics);
  }
  return success({ model: deepFreeze(next), patches: deepFreeze(applier.patches) });
}

/** The commands that undo the given patches, in the order to apply them. */
export function invertDiagramPatches(patches: readonly DiagramPatch[]): DiagramCommand[] {
  const commands: DiagramCommand[] = [];
  for (let index = patches.length - 1; index >= 0; index -= 1) {
    const patch = patches[index];
    switch (patch.kind) {
      case 'record':
        if (patch.before === null) {
          commands.push({ kind: 'remove', collection: patch.collection, id: patch.id } as DiagramCommand);
        } else if (patch.after === null) {
          commands.push({ kind: 'add', collection: patch.collection, record: patch.before, index: patch.index } as DiagramCommand);
        } else {
          commands.push({ kind: 'replace', collection: patch.collection, record: patch.before } as DiagramCommand);
        }
        break;
      case 'order':
        commands.push({ kind: 'reorder', collection: patch.collection, ids: patch.before } as DiagramCommand);
        break;
      case 'metadata':
        commands.push({ kind: 'model-update', changes: { data: patch.before.data, extensions: patch.before.extensions } });
        break;
      case 'model':
        commands.push({ kind: 'replace-model', model: patch.before });
        break;
    }
  }
  return commands;
}

/** Ids of the records a list of patches touched (records only; a whole-model patch lists every changed record). */
export function changedDiagramIds(patches: readonly DiagramPatch[]): Set<string> {
  const ids = new Set<string>();
  for (const patch of patches) {
    if (patch.kind === 'record') {
      ids.add(patch.id);
    } else if (patch.kind === 'model') {
      for (const name of COLLECTIONS) {
        const before = new Map<string, AnyRecord>(patch.before[name].map((record) => [record.id, record]));
        for (const record of patch.after[name]) {
          if (before.get(record.id) !== record && !deepEqual(before.get(record.id), record)) {
            ids.add(record.id);
          }
          before.delete(record.id);
        }
        before.forEach((_, id) => ids.add(id));
      }
    }
  }
  return ids;
}
