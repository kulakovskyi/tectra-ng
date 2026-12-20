import {
  ChangeDetectionStrategy,
  Component,
  ErrorHandler,
  computed,
  contentChildren,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  untracked,
} from '@angular/core';
import {
  type DiagramCommit,
  type DiagramContentAvailability,
  type DiagramModel,
  type DiagramModelInput,
  type DiagramNavigationOptions,
  DiagramSceneCache,
  DiagramSession,
  type DiagramSessionState,
  type DiagramStore,
  createDiagramStore,
  inspectDiagramRecovery,
} from '@tectra-ng/diagram/model';
import { TxDiagramNodeComponent } from './diagram-node-component.directive';
import { TxDiagramNodeTemplate } from './diagram-node-template.directive';
import type { TxDiagramText } from './diagram.types';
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

  readonly value = input<DiagramModelInput | DiagramModel | undefined>(undefined);
  readonly store = input<DiagramStore | undefined>(undefined);
  readonly pageId = input<string | undefined>(undefined);
  readonly navigationOptions = input<DiagramNavigationOptions>({});
  readonly contentAvailability = input<DiagramContentAvailability | null>(null);
  readonly text = input<Partial<TxDiagramText>>({});
  readonly commit = output<DiagramCommit>();

  private readonly templates = contentChildren(TxDiagramNodeTemplate, { descendants: true });
  private readonly components = contentChildren(TxDiagramNodeComponent, { descendants: true });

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
    return store && pageId ? new DiagramSceneCache(store, pageId) : null;
  });

  /** Interaction session of the shown page. */
  readonly session = computed<DiagramSession | null>(() => {
    const cache = this.sceneCache();
    return cache ? new DiagramSession(cache, untracked(this.navigationOptions)) : null;
  });

  /** The scene of the shown page. */
  readonly scene = linkedSignal(() => this.sceneCache()?.scene ?? null);

  /** Interaction state: camera, size, selection, focus, hover, tool. */
  readonly interaction = linkedSignal<DiagramSessionState | null>(() => this.session()?.state ?? null);

  /** Ids of nodes the application cannot render (by `contentAvailability`); they show a placeholder. */
  readonly unavailableIds = computed<ReadonlySet<string>>(() => {
    const availability = this.contentAvailability();
    const model = this.model();
    if (!availability || !model) {
      return new Set();
    }
    const ids = inspectDiagramRecovery(model, availability)
      .filter((item) => item.code === 'unavailable-node' || item.code === 'unavailable-symbol')
      .map((item) => model.nodes[Number(item.path.split('/')[2])]?.id)
      .filter((id): id is string => !!id);
    return new Set(ids);
  });

  /** Node templates by type; `''` is the template for every other type. */
  readonly nodeTemplates = computed(() => new Map(this.templates().map((template) => [template.type() ?? '', template.template])));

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
  }
}
