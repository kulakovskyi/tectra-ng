import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  booleanAttribute,
  computed,
  inject,
  input,
} from '@angular/core';
import { injectPassThrough, injectTokens, injectUnstyled, type TxPassThrough, type TxPassThroughOptions } from '@tectra-ng/core/config';
import { formatMessage, injectTranslations } from '@tectra-ng/core/i18n';
import { optionalBoolean } from '@tectra-ng/core/utils';
import type { DiagramNode, DiagramScene, DiagramSceneConnector, DiagramSceneNode } from '@tectra-ng/diagram/model';
import { type TectraDeepPartial, type TectraDiagramTokens, toStyleObject } from '@tectra-ng/themes';
import { TxDiagramConnectorView } from './diagram-connector.component';
import { TxDiagramNodeView } from './diagram-node.component';
import { TxDiagram } from './diagram.component';
import { DIAGRAM_THEME } from './diagram.theme';
import type { TxDiagramEdgeLayer, TxDiagramPart } from './diagram.types';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { DIAGRAM_ICON_DEFAULTS } from './diagram.icons';

const GRID_SIZE = 20;

/** Name of a node for assistive technology: its `data.title`, its first label or its id. */
export function diagramNodeName(node: DiagramNode): string {
  const title = node.data?.['title'];
  if (typeof title === 'string' && title.trim()) {
    return title.trim();
  }
  const label = node.labels.find((item) => item.text.trim());
  return label ? label.text.trim() : node.id;
}

interface Painted<T> {
  readonly entry: T;
  readonly z: number;
}

/** The canvas of a `tx-diagram`: grid, nodes, connectors and labels under a camera. Give it a height. */
@Component({
  selector: 'tx-diagram-viewport',
  exportAs: 'txDiagramViewport',
  imports: [TxDiagramNodeView, TxDiagramConnectorView],
  templateUrl: './diagram-viewport.component.html',
  styleUrl: './diagram-viewport.component.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'tx-diagram-viewport',
    role: 'region',
    tabindex: '0',
    '[class]': 'passThrough().root?.class',
    '[style]': 'hostStyle()',
    '[attr.data-styled]': '!isUnstyled() || null',
    '[attr.data-edge-layer]': 'edgeLayer()',
    '[attr.aria-label]': 'label() || texts().diagramLabel',
    '[attr.aria-description]': 'texts().diagramInstructions',
  },
  viewProviders: [provideTxIconDefaults(DIAGRAM_ICON_DEFAULTS)],
})
export class TxDiagramViewport {
  private readonly diagramTheme = injectTokens(DIAGRAM_THEME);
  private readonly root = inject(TxDiagram);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly translations = injectTranslations();

  readonly label = input<string | undefined>(undefined);
  readonly autoFit = input<boolean, unknown>(false, { transform: booleanAttribute });
  readonly grid = input<boolean, unknown>(true, { transform: booleanAttribute });
  readonly edgeLayer = input<TxDiagramEdgeLayer>('below');
  readonly dt = input<TectraDeepPartial<TectraDiagramTokens> | undefined>(undefined);
  readonly pt = input<TxPassThrough<TxDiagramPart, TxDiagramViewport> | undefined>(undefined);
  readonly ptOptions = input<TxPassThroughOptions | undefined>(undefined);
  readonly unstyled = input<boolean | undefined, unknown>(undefined, { transform: optionalBoolean });

  readonly isUnstyled = injectUnstyled(this.unstyled);
  readonly passThrough = injectPassThrough('diagram', this, this.pt, this.ptOptions);
  readonly hostStyle = computed(() => ({ ...toStyleObject(this.dt(), '--tx-diagram'), ...this.passThrough().root?.style }));
  readonly texts = computed(() => ({ ...this.translations(), ...this.root.text() }));

  readonly scene = computed<DiagramScene | null>(() => this.root.scene());
  readonly state = computed(() => this.root.interaction());
  readonly viewport = computed(() => this.state()?.viewport ?? { x: 0, y: 0, zoom: 1 });
  readonly worldTransform = computed(() => {
    const { x, y, zoom } = this.viewport();
    return `matrix(${zoom}, 0, 0, ${zoom}, ${x}, ${y})`;
  });
  readonly gridSize = computed(() => GRID_SIZE * this.viewport().zoom);
  readonly gridId = `tx-diagram-grid-${Math.random().toString(36).slice(2, 10)}`;

  readonly selected = computed(() => new Set(this.state()?.selectedIds ?? []));

  private readonly painted = computed(() => {
    const scene = this.scene();
    if (!scene) {
      return { nodes: [] as Painted<DiagramSceneNode>[], connectors: [] as Painted<DiagramSceneConnector>[] };
    }
    const visible = [...scene.nodes.values()].filter((node) => node.hidden === null).sort((left, right) => left.order - right.order);
    const zOf = new Map(visible.map((node) => [node.id, node.order * 4 + 4]));
    const layerStart = new Map<number, number>();
    const layerEnd = new Map<number, number>();
    for (const node of visible) {
      layerStart.set(node.layerIndex, Math.min(layerStart.get(node.layerIndex) ?? Infinity, zOf.get(node.id) as number));
      layerEnd.set(node.layerIndex, Math.max(layerEnd.get(node.layerIndex) ?? -Infinity, zOf.get(node.id) as number));
    }
    const mode = this.edgeLayer();
    const selected = this.selected();
    const hovered = this.state()?.hoveredId;
    const connectors = [...scene.connectors.values()]
      .filter((connector) => connector.hidden === null)
      .map((connector) => {
        const ends = [connector.source.nodeId, connector.target.nodeId].filter((id): id is string => !!id && zOf.has(id));
        let z: number;
        if (mode === 'above') {
          z = (layerEnd.get(connector.layerIndex) ?? 0) + 2;
        } else if (mode === 'endpoint' && ends.length > 0) {
          z = Math.max(...ends.map((id) => zOf.get(id) as number)) + 2;
        } else {
          const context = this.context(scene, connector);
          z = context ? (zOf.get(context) ?? 0) + 2 : (layerStart.get(connector.layerIndex) ?? 4) - 2;
        }
        if (selected.has(connector.id) || hovered === connector.id) {
          z += 1;
        }
        return { entry: connector, z };
      });
    return { nodes: visible.map((node) => ({ entry: node, z: zOf.get(node.id) as number })), connectors };
  });

  readonly nodes = computed(() => this.painted().nodes);
  readonly connectors = computed(() => this.painted().connectors);

  readonly status = computed(() => formatMessage(this.texts().diagramStatus, { count: this.selected().size }));

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const element = this.host.nativeElement;
      let fitted = false;
      const measure = () => {
        const session = this.root.session();
        if (!session) {
          return;
        }
        session.resize(element.clientWidth, element.clientHeight);
        if (this.autoFit() && !fitted && element.clientWidth > 0 && element.clientHeight > 0) {
          fitted = session.fit();
        }
      };
      measure();
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        destroyRef.onDestroy(() => observer.disconnect());
      }
    });
  }

  nodeName(node: DiagramSceneNode): string {
    return diagramNodeName(node.node);
  }

  connectorName(connector: DiagramSceneConnector): string {
    const scene = this.scene();
    const end = (nodeId: string | undefined) => {
      const node = nodeId ? scene?.nodes.get(nodeId) : undefined;
      return node ? diagramNodeName(node.node) : this.texts().diagramFreePoint;
    };
    const name = formatMessage(this.texts().diagramConnection, { source: end(connector.source.nodeId), target: end(connector.target.nodeId) });
    return this.selected().has(connector.id) ? formatMessage(this.texts().diagramSelected, { name }) : name;
  }

  templateFor(node: DiagramSceneNode) {
    const templates = this.root.nodeTemplates();
    return templates.get(node.node.type) ?? (this.root.nodeComponents().has(node.node.type) ? null : templates.get('')) ?? null;
  }

  componentFor(node: DiagramSceneNode) {
    const components = this.root.nodeComponents();
    return components.get(node.node.type) ?? (this.root.nodeTemplates().has(node.node.type) ? null : components.get('')) ?? null;
  }

  isUnavailable(node: DiagramSceneNode): boolean {
    return this.root.unavailableIds().has(node.id);
  }

  private context(scene: DiagramScene, connector: DiagramSceneConnector): string | null {
    if (connector.connector.parentId) {
      return scene.nodes.has(connector.connector.parentId) ? connector.connector.parentId : null;
    }
    const chain = (nodeId: string | undefined): string[] => {
      const ids: string[] = [];
      let current = nodeId ? scene.nodes.get(nodeId) : undefined;
      while (current?.node.parentId) {
        const parent = scene.nodes.get(current.node.parentId);
        if (!parent) {
          break;
        }
        if (parent.node.container || parent.node.pool || parent.node.laneOf) {
          ids.push(parent.id);
        }
        current = parent;
      }
      return ids;
    };
    const source = chain(connector.source.nodeId);
    const target = new Set(chain(connector.target.nodeId));
    if (!connector.source.nodeId || !connector.target.nodeId) {
      return null;
    }
    return source.find((id) => target.has(id)) ?? null;
  }
}
