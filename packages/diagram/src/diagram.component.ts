import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ErrorHandler,
  afterNextRender,
  afterRenderEffect,
  computed,
  contentChildren,
  effect,
  inject,
  input,
  linkedSignal,
  model as modelSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  type DiagramClipboardHost,
  type DiagramCommandDefinition,
  DiagramCommandRegistry,
  type DiagramCommit,
  type DiagramConnectionOptions,
  type DiagramConnectionSnapshot,
  DiagramConnections,
  type DiagramConnectorType,
  type DiagramDrawingSpec,
  type DiagramEditResult,
  type DiagramPoint,
  type DiagramAidOptions,
  type DiagramContentAvailability,
  DiagramEditor,
  type DiagramEditingOptions,
  type DiagramModel,
  type DiagramModelInput,
  type DiagramNavigationOptions,
  DiagramSceneCache,
  DiagramStructure,
  DiagramSwimlanes,
  type DiagramPageReference,
  type DiagramSceneSettings,
  type DiagramSymbolDefinition,
  type DiagramSymbolRegistry,
  resolveDiagramSymbol,
  DiagramSession,
  type DiagramSessionState,
  type DiagramStore,
  createDiagramStore,
  captureDiagramClipboard,
  createDiagramCommands,
  inspectDiagramRecovery,
  parseDiagramClipboard,
  planDiagramPaste,
  serializeDiagramClipboard,
} from '@tectra-ng/diagram/model';
import { TxDiagramNodeComponent } from './diagram-node-component.directive';
import { TxDiagramNodePorts } from './diagram-ports.directive';
import { drawingBoundsAt } from './diagram-drawing';
import { TxDiagramNodeTemplate } from './diagram-node-template.directive';
import type { TxDiagramClipboardTransport, TxDiagramText } from './diagram.types';
import { injectTokens } from '@tectra-ng/core/config';
import { DIAGRAM_THEME } from './diagram.theme';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { DIAGRAM_ICON_DEFAULTS } from './diagram.icons';

interface OwnedStore {
  readonly source: DiagramModelInput | DiagramModel | undefined;
  readonly store: DiagramStore | null;
}

/**
 * Root of a diagram: owns the store (from `value`) or borrows one (`store`), and holds the scene and the interaction
 * session of the shown page for the canvases inside it.
 */
@Component({
  selector: 'tx-diagram',
  exportAs: 'txDiagram',
  template: '<ng-content />',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram' },
  viewProviders: [provideTxIconDefaults(DIAGRAM_ICON_DEFAULTS)],
})
export class TxDiagram {
  private readonly diagramTheme = injectTokens(DIAGRAM_THEME);

  private readonly errors = inject(ErrorHandler);
  private readonly document = inject(DOCUMENT);

  readonly value = input<DiagramModelInput | DiagramModel | undefined>(undefined);
  readonly store = input<DiagramStore | undefined>(undefined);
  readonly pageId = input<string | undefined>(undefined);
  readonly navigationOptions = input<DiagramNavigationOptions>({});
  readonly contentAvailability = input<DiagramContentAvailability | null>(null);
  readonly editingOptions = input<DiagramEditingOptions>({});
  readonly aidOptions = modelSignal<DiagramAidOptions>({ snap: true });
  readonly connectionOptions = input<DiagramConnectionOptions>({});
  readonly sceneOptions = input<DiagramSceneSettings>({});
  readonly symbols = input<DiagramSymbolRegistry | null>(null);
  readonly commands = input<readonly DiagramCommandDefinition[]>([]);
  readonly commandShortcuts = input<ReadonlyMap<string, readonly string[] | null> | null>(null);
  readonly clipboardTransport = input<TxDiagramClipboardTransport | null>(null);
  readonly connectionType = modelSignal<DiagramConnectorType>('polyline');
  readonly text = input<Partial<TxDiagramText>>({});
  readonly commit = output<DiagramCommit>();
  readonly navigatePage = output<DiagramPageReference>();

  private readonly templates = contentChildren(TxDiagramNodeTemplate, { descendants: true });
  private readonly components = contentChildren(TxDiagramNodeComponent, { descendants: true });
  private readonly portControls = contentChildren(TxDiagramNodePorts, { descendants: true });

  private readonly owned = linkedSignal<DiagramModelInput | DiagramModel | undefined, OwnedStore>({
    source: () => (this.store() ? undefined : this.value()),
    computation: (source, previous) => {
      if (source === undefined) {
        return { source, store: null };
      }
      const created = createDiagramStore(source);
      if (created.ok) {
        return { source, store: created.value };
      }
      this.errors.handleError(new Error(`tx-diagram: invalid value — ${created.diagnostics.map((item) => `${item.path || '/'} ${item.message}`).join('; ')}`));
      return previous?.value ?? { source, store: null };
    },
  });

  /** The store in use: the borrowed `store`, or the one created from `value`. */
  readonly activeStore = computed<DiagramStore | null>(() => this.store() ?? this.owned().store);

  private readonly revision = linkedSignal(() => this.activeStore()?.revision ?? 0);

  /** The current model of the store. */
  readonly model = computed<DiagramModel | null>(() => {
    this.revision();
    return this.activeStore()?.getSnapshot() ?? null;
  });

  /** The page shown: `pageId`, or the first page while it exists. */
  readonly activePageId = computed<string | null>(() => {
    const model = this.model();
    const requested = this.pageId();
    if (!model) {
      return null;
    }
    if (requested) {
      return model.pages.some((page) => page.id === requested) ? requested : null;
    }
    return model.pages[0]?.id ?? null;
  });

  /** Scene cache of the shown page. */
  readonly sceneCache = computed<DiagramSceneCache | null>(() => {
    const store = this.activeStore();
    const pageId = this.activePageId();
    if (!store || !pageId) {
      return null;
    }
    return new DiagramSceneCache(store, pageId, untracked(this.sceneOptions));
  });

  /** Interaction session of the shown page. */
  readonly session = computed<DiagramSession | null>(() => {
    const cache = this.sceneCache();
    return cache ? new DiagramSession(cache, untracked(this.navigationOptions)) : null;
  });

  /** Policy-aware editing of the shown page. */
  readonly editor = computed<DiagramEditor | null>(() => {
    const cache = this.sceneCache();
    if (!cache) {
      return null;
    }
    const editor = new DiagramEditor(cache.store, () => cache.scene);
    editor.configure(untracked(this.editingOptions));
    return editor;
  });

  /** Connection editing of the shown page: rules, gestures, handles and the approval lane. */
  readonly connections = computed<DiagramConnections | null>(() => {
    const cache = this.sceneCache();
    const editor = this.editor();
    if (!cache || !editor) {
      return null;
    }
    const connections = new DiagramConnections(cache, editor);
    connections.configure(untracked(this.connectionOptions));
    return connections;
  });

  private clipboardMemory = '';
  private pasteCount = 0;

  /** The clipboard of this diagram: copies through `clipboardTransport` or the system clipboard, with an in-memory fallback. */
  readonly clipboard: DiagramClipboardHost = {
    copy: () => this.copySelection(false),
    cut: () => this.copySelection(true),
    paste: () => this.pasteClipboard(),
  };

  /** Commands and shortcuts: the built-ins and `commands`; `state(id)`, `execute(id)`, `register(definition, replace)`. */
  readonly commandRegistry = computed<DiagramCommandRegistry | null>(() => {
    const session = this.session();
    const editor = this.editor();
    if (!session || !editor) {
      return null;
    }
    const registry = new DiagramCommandRegistry(() => ({ session, editor, connections: untracked(this.connections), clipboard: this.clipboard }));
    createDiagramCommands().forEach((definition) => registry.register(definition));
    return registry;
  });

  /** Structure editing: group, ungroup, reparent, containers, pages and layers. */
  readonly structure = computed<DiagramStructure | null>(() => {
    const cache = this.sceneCache();
    const editor = this.editor();
    return cache && editor ? new DiagramStructure(cache, editor) : null;
  });

  /** Swimlane editing: pools, lanes, phases and transfer of content. */
  readonly swimlanes = computed<DiagramSwimlanes | null>(() => {
    const editor = this.editor();
    return editor ? new DiagramSwimlanes(editor.store, editor) : null;
  });

  private readonly pendingReveal = signal<DiagramPageReference | null>(null);

  /** State of connection editing: stage, preview, request waiting for the host. */
  readonly connection = linkedSignal<DiagramConnectionSnapshot | null>(() => this.connections()?.getSnapshot() ?? null);

  /** The scene of the shown page. */
  readonly scene = linkedSignal(() => this.sceneCache()?.scene ?? null);

  /** Interaction state: camera, size, selection, focus, hover, tool. */
  readonly interaction = linkedSignal<DiagramSessionState | null>(() => this.session()?.state ?? null);

  private readonly symbolsVersion = signal(0);
  /** Bumped to measure node content again (`invalidateMeasurements`, fonts loaded). */
  readonly measurementEpoch = signal(0);
  private readonly viewports = new Set<Element>();
  private readonly views = signal<readonly object[]>([]);
  /** The canvases of this diagram, in the order they appeared. */
  readonly canvases = this.views.asReadonly();

  /** Symbol definitions of the symbol nodes of the model, by node id. */
  readonly nodeSymbols = computed(() => {
    this.symbolsVersion();
    const registry = this.symbols();
    const model = this.model();
    const map = new Map<string, DiagramSymbolDefinition | null>();
    for (const node of model?.nodes ?? []) {
      if (node.type === 'symbol') {
        map.set(node.id, resolveDiagramSymbol(node, registry));
      }
    }
    return map;
  });

  /** Ids of nodes the application cannot render (by `contentAvailability`, or a symbol that is neither registered nor embedded); they show a placeholder. */
  readonly unavailableIds = computed<ReadonlySet<string>>(() => {
    const availability = this.contentAvailability();
    const model = this.model();
    const missing = [...this.nodeSymbols()].filter(([, definition]) => !definition).map(([id]) => id);
    if (!availability || !model) {
      return new Set(missing);
    }
    const ids = inspectDiagramRecovery(model, availability)
      .filter((item) => item.code === 'unavailable-node' || item.code === 'unavailable-symbol')
      .map((item) => model.nodes[Number(item.path.split('/')[2])]?.id)
      .filter((id): id is string => !!id);
    return new Set([...ids, ...missing]);
  });

  /** Node templates by type; `''` is the template for every other type. */
  readonly nodeTemplates = computed(() => new Map(this.templates().map((template) => [template.type() ?? '', template.template])));

  /** Templates of custom port controls by node type; `''` serves every other type. */
  readonly portTemplates = computed(() => new Map(this.portControls().map((entry) => [entry.type() ?? '', entry.template])));

  /** Node components by type; `''` is the component for every other type. */
  readonly nodeComponents = computed(() => new Map(this.components().map((entry) => [entry.nodeType() ?? '', entry.component()])));

  constructor() {
    effect((onCleanup) => {
      const store = this.owned().store;
      onCleanup(() => store?.dispose());
    });
    effect((onCleanup) => {
      const store = this.activeStore();
      if (!store) {
        return;
      }
      const stop = store.subscribeCommits((commit) => {
        this.revision.set(commit.revision);
        this.commit.emit(commit);
      });
      onCleanup(stop);
    });
    effect((onCleanup) => {
      const cache = this.sceneCache();
      if (!cache) {
        return;
      }
      const stop = cache.subscribe((scene) => this.scene.set(scene));
      onCleanup(() => {
        stop();
        cache.dispose();
      });
    });
    effect((onCleanup) => {
      const session = this.session();
      if (!session) {
        return;
      }
      const stop = session.subscribe((state) => this.interaction.set(state));
      onCleanup(() => {
        stop();
        session.dispose();
      });
    });
    effect(() => {
      const options = this.navigationOptions();
      untracked(this.session)?.configureNavigation(options);
    });
    effect(() => {
      const options = this.editingOptions();
      untracked(this.editor)?.configure(options);
    });
    effect((onCleanup) => {
      const connections = this.connections();
      if (!connections) {
        return;
      }
      const stop = connections.subscribe((snapshot) => this.connection.set(snapshot));
      onCleanup(() => {
        stop();
        connections.dispose();
      });
    });
    effect(() => {
      const settings = this.sceneOptions();
      const cache = untracked(this.sceneCache);
      if (cache && cache.sceneSettings !== settings) {
        cache.setSceneSettings(settings);
      }
    });
    afterRenderEffect(() => {
      const pageId = this.activePageId();
      const session = this.session();
      const target = this.pendingReveal();
      if (!target || !session || target.pageId !== pageId || !this.interaction()?.size.width) {
        return;
      }
      this.pendingReveal.set(null);
      if (target.nodeId && session.scene.scene.nodes.has(target.nodeId)) {
        session.reveal(target.nodeId);
        session.focus(target.nodeId);
      } else {
        session.fit();
      }
    });
    afterNextRender(() => {
      const fonts = (this.document as Document & { fonts?: { ready: Promise<unknown> } }).fonts;
      void fonts?.ready.then(() => this.invalidateMeasurements());
    });
    afterRenderEffect(() => {
      this.scene();
      const cache = untracked(this.sceneCache);
      if (cache?.routingPending) {
        cache.settleRouting();
      }
    });
    effect((onCleanup) => {
      const symbols = this.symbols();
      if (symbols) {
        onCleanup(symbols.subscribe(() => this.symbolsVersion.update((value) => value + 1)));
      }
    });
    effect((onCleanup) => {
      const registry = this.commandRegistry();
      const definitions = this.commands();
      if (!registry) {
        return;
      }
      const removers = definitions.map((definition) => registry.register(definition, true));
      onCleanup(() => removers.forEach((remove) => remove()));
    });
    effect(() => {
      const shortcuts = this.commandShortcuts();
      this.commandRegistry()?.configureShortcuts(shortcuts);
    });
    effect(() => {
      const options = this.connectionOptions();
      untracked(this.connections)?.configure(options);
    });
    effect(() => {
      this.connectionType();
      const connections = untracked(this.connections);
      if (connections?.active?.kind === 'create') {
        connections.cancel();
      }
    });
  }

  insert(spec: DiagramDrawingSpec, at?: DiagramPoint): DiagramEditResult | null {
    const session = this.session();
    const editor = this.editor();
    if (!session || !editor) {
      return null;
    }
    const size = session.state.size;
    const centre = at ?? session.screenToWorld({ x: size.width / 2, y: size.height / 2 });
    const result = editor.draw(spec, drawingBoundsAt(spec.type, centre));
    if (result.createdIds.length) {
      session.select(result.createdIds);
      session.focus(result.createdIds[0]);
    }
    return result;
  }

  /** Text of the selection for the clipboard, or `null` when nothing is selected. */
  clipboardText(): string | null {
    const model = this.model();
    const scene = this.scene();
    const ids = this.interaction()?.selectedIds ?? [];
    const fragment = model && scene ? captureDiagramClipboard(model, scene, ids) : null;
    if (!fragment) {
      return null;
    }
    const text = serializeDiagramClipboard(fragment);
    this.clipboardMemory = text;
    this.pasteCount = 0;
    return text;
  }

  /** Pastes clipboard text: new ids, references kept inside the content, each paste shifted by 24 more. */
  pasteText(text: string): boolean {
    const model = this.model();
    const scene = this.scene();
    const editor = this.editor();
    const session = this.session();
    const parsed = parseDiagramClipboard(text);
    if (!model || !scene || !editor || !session || !parsed.ok || editor.editing.readOnly) {
      return false;
    }
    this.pasteCount += 1;
    const step = 24 * this.pasteCount;
    const plan = planDiagramPaste(model, scene, parsed.value, { pageId: scene.pageId, offset: { x: step, y: step } });
    if (!plan.ok) {
      return false;
    }
    const result = editor.commit(plan.value);
    if (result.createdIds.length > 0) {
      session.select(result.createdIds);
    }
    return result.status === 'committed' || result.status === 'pending';
  }

  /** Removes what was cut once its copy is written. */
  removeCut(ids: readonly string[]): void {
    this.editor()?.edit({ kind: 'delete' }, ids);
  }

  private async copySelection(cut: boolean): Promise<boolean> {
    const ids = this.interaction()?.selectedIds ?? [];
    const text = this.clipboardText();
    if (!text) {
      return false;
    }
    const write = this.clipboardTransport()?.write ?? ((value: string) => (typeof navigator !== 'undefined' && navigator.clipboard ? navigator.clipboard.writeText(value) : Promise.resolve()));
    try {
      await write(text);
    } catch {
      if (cut) {
        return false;
      }
    }
    if (cut) {
      this.removeCut(ids);
    }
    return true;
  }

  private async pasteClipboard(): Promise<boolean> {
    const read = this.clipboardTransport()?.read ?? (() => (typeof navigator !== 'undefined' && navigator.clipboard ? navigator.clipboard.readText() : Promise.resolve('')));
    let text = '';
    try {
      text = await read();
    } catch {
      text = '';
    }
    return this.pasteText(parseDiagramClipboard(text).ok ? text : this.clipboardMemory);
  }

  /** Follows the page link of a node: emits `navigatePage` and, once the host shows that page, reveals the target. Returns whether the node has a link. */
  followLink(nodeId: string): boolean {
    const link = this.activeStore()?.getRecord('nodes', nodeId)?.link;
    if (!link) {
      return false;
    }
    this.pendingReveal.set(link);
    this.navigatePage.emit(link);
    return true;
  }

  /** Whether a canvas element belongs to this diagram. */
  owns(element: Element): boolean {
    return this.viewports.has(element);
  }

  /** Called by each canvas of this diagram. */
  registerViewport(element: Element, view?: object): () => void {
    this.viewports.add(element);
    if (view) {
      this.views.update((list) => [...list, view]);
    }
    return () => {
      this.viewports.delete(element);
      if (view) {
        this.views.update((list) => list.filter((entry) => entry !== view));
      }
    };
  }

  /** Measures the content of measured nodes again, for example after their data changed outside the model. */
  invalidateMeasurements(): void {
    this.measurementEpoch.update((value) => value + 1);
  }
}
