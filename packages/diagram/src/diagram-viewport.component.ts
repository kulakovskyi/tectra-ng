import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  ViewEncapsulation,
  afterNextRender,
  booleanAttribute,
  forwardRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { injectPassThrough, injectTokens, injectUnstyled, type TxPassThrough, type TxPassThroughOptions } from '@tectra-ng/core/config';
import { formatMessage, injectTranslations } from '@tectra-ng/core/i18n';
import { optionalBoolean } from '@tectra-ng/core/utils';
import {
  type DiagramBounds,
  type DiagramConnectionHandle,
  type DiagramGuide,
  type DiagramNode,
  type DiagramPoint,
  type DiagramScene,
  type DiagramSceneConnector,
  type DiagramSceneNode,
  diagramLabelPlacement,
  transformDiagramPoint,
  unionDiagramBounds,
} from '@tectra-ng/diagram/model';
import { type TectraDeepPartial, type TectraDiagramTokens, toStyleObject } from '@tectra-ng/themes';
import { TxDiagramConnectorView } from './diagram-connector.component';
import { TxDiagramInput, type TxDiagramHandle } from './diagram-input';
import { TxDiagramNodeView } from './diagram-node.component';
import { TX_DIAGRAM_PORT_HOST, type TxDiagramPortHost } from './diagram-ports.directive';
import { TxDiagram } from './diagram.component';
import { DIAGRAM_THEME } from './diagram.theme';
import type { TxDiagramEdgeLayer, TxDiagramPart } from './diagram.types';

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
  providers: [{ provide: TX_DIAGRAM_PORT_HOST, useExisting: forwardRef(() => TxDiagramViewport) }],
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
    '[attr.data-tool]': 'state()?.tool',
    '[attr.data-connecting]': 'connectionPreview() ? true : null',
    '(pointerdown)': 'input.pointerDown($event)',
    '(pointermove)': 'input.pointerMove($event)',
    '(pointerup)': 'input.pointerUp($event)',
    '(pointercancel)': 'input.cancel()',
    '(lostpointercapture)': 'input.pointerUp($event)',
    '(pointerleave)': 'input.leave()',
    '(keydown)': 'input.keydown($event)',
    '(dblclick)': 'input.doubleClick($event)',
    '(keyup)': 'input.keyup($event)',
    '(copy)': 'clipboardEvent($event, false)',
    '(cut)': 'clipboardEvent($event, true)',
    '(paste)': 'pasteEvent($event)',
  },
})
export class TxDiagramViewport implements TxDiagramPortHost {
  private readonly diagramTheme = injectTokens(DIAGRAM_THEME);
  private readonly root = inject(TxDiagram);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly translations = injectTranslations();

  readonly label = input<string | undefined>(undefined);
  readonly autoFit = input<boolean, unknown>(false, { transform: booleanAttribute });
  readonly grid = input<boolean, unknown>(true, { transform: booleanAttribute });
  readonly edgeLayer = input<TxDiagramEdgeLayer>('below');
  readonly portHitRadius = input(22);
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
  readonly rulers = computed(() => {
    if (!this.root.aidOptions().rulers) {
      return null;
    }
    const { x, y, zoom } = this.viewport();
    const size = this.state()?.size ?? { width: 0, height: 0 };
    const step = rulerStep(zoom);
    return { x: rulerTicks(x, zoom, size.width, step), y: rulerTicks(y, zoom, size.height, step) };
  });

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

  readonly marquee = signal<{ x: number; y: number; width: number; height: number } | null>(null);

  readonly guides = signal<readonly DiagramGuide[]>([]);
  readonly draft = signal<DiagramBounds | null>(null);
  readonly editing = signal<{ id: string; labelId: string | null; text: string; box: DiagramBounds; multiline: boolean } | null>(null);
  private readonly injector = inject(Injector);

  readonly input = new TxDiagramInput({
    session: () => this.root.session(),
    editor: () => this.root.editor(),
    aids: () => this.root.aidOptions(),
    element: this.host.nativeElement,
    setMarquee: (rect) => this.marquee.set(rect),
    setGuides: (guides) => this.guides.set(guides),
    setDraft: (rect) => this.draft.set(rect),
    editText: (id) => this.openEditor(id),
    connections: () => this.root.connections(),
    commands: () => this.root.commandRegistry(),
    connectionType: () => this.root.connectionType(),
    portRadius: () => this.portHitRadius(),
  });

  readonly connectionPreview = computed(() => this.root.connection()?.preview ?? null);

  /** Handles of the one selected connector in canvas pixels. */
  readonly connectorHandles = computed(() => {
    const scene = this.scene();
    const state = this.state();
    const connections = this.root.connections();
    const editor = this.root.editor();
    this.root.editingOptions();
    if (!scene || !state || !connections || !editor || editor.editing.readOnly || this.editing() || state.drawing || state.selectedIds.length !== 1) {
      return null;
    }
    const id = state.selectedIds[0];
    if (!scene.connectors.has(id) || editor.blocked(id, 'move')) {
      return null;
    }
    const { x, y, zoom } = state.viewport;
    const toScreen = (point: DiagramPoint) => ({ x: point.x * zoom + x, y: point.y * zoom + y });
    const t = this.texts();
    const label = (handle: DiagramConnectionHandle) => {
      switch (handle.kind) {
        case 'source':
          return t.diagramHandleSource;
        case 'target':
          return t.diagramHandleTarget;
        case 'waypoint':
          return formatMessage(t.diagramHandleBend, { index: handle.index + 1 });
        case 'insert':
          return t.diagramHandleInsert;
        case 'segment':
          return formatMessage(t.diagramHandleSegment, { index: handle.index });
        default:
          return handle.kind === 'control1' ? t.diagramHandleControl1 : t.diagramHandleControl2;
      }
    };
    const handles = connections.handles(id).map((handle) => ({ handle, point: toScreen(handle.point), anchor: handle.anchor ? toScreen(handle.anchor) : null, label: label(handle) }));
    return { id, handles };
  });

  /** Port buttons of the focused node while connecting from the keyboard, in canvas pixels. */
  readonly portButtons = computed(() => {
    const scene = this.scene();
    const state = this.state();
    const focused = state?.focusedId;
    const node = focused ? scene?.nodes.get(focused) : undefined;
    const active = state?.tool === 'connect' || !!this.root.connection()?.preview;
    if (!state || !node || node.hidden || !active || this.root.editor()?.editing.readOnly || this.portsTemplateFor(node)) {
      return [];
    }
    const { x, y, zoom } = state.viewport;
    return node.ports.map((port) => ({ nodeId: node.id, portId: port.id, point: { x: port.world.x * zoom + x, y: port.world.y * zoom + y }, label: this.portLabel(node.id, port.id) }));
  });

  /** Frame and handles of the selection in canvas pixels. */
  readonly frame = computed(() => {
    const scene = this.scene();
    const state = this.state();
    const editor = this.root.editor();
    this.root.editingOptions();
    if (!scene || !state || !editor || editor.editing.readOnly || this.editing() || state.drawing) {
      return null;
    }
    const roots = editor.roots(state.selectedIds).filter((id) => scene.nodes.get(id)?.hidden === null);
    if (roots.length === 0) {
      return null;
    }
    const toScreen = (point: DiagramPoint) => {
      const { x, y, zoom } = state.viewport;
      return { x: point.x * zoom + x, y: point.y * zoom + y };
    };
    let corners: DiagramPoint[];
    if (roots.length === 1) {
      const node = scene.nodes.get(roots[0]) as DiagramSceneNode;
      const box = node.localBounds;
      corners = [
        { x: box.x, y: box.y },
        { x: box.x + box.width, y: box.y },
        { x: box.x + box.width, y: box.y + box.height },
        { x: box.x, y: box.y + box.height },
      ].map((point) => toScreen(transformDiagramPoint(node.transform, point)));
    } else {
      const box = unionDiagramBounds(roots.map((id) => (scene.nodes.get(id) as DiagramSceneNode).worldBounds)) as DiagramBounds;
      corners = [
        { x: box.x, y: box.y },
        { x: box.x + box.width, y: box.y },
        { x: box.x + box.width, y: box.y + box.height },
        { x: box.x, y: box.y + box.height },
      ].map(toScreen);
    }
    const centre = { x: corners.reduce((sum, point) => sum + point.x, 0) / 4, y: corners.reduce((sum, point) => sum + point.y, 0) / 4 };
    const se = corners[2];
    const out = Math.hypot(se.x - centre.x, se.y - centre.y) || 1;
    const rotate = { x: se.x + ((se.x - centre.x) / out) * 20, y: se.y + ((se.y - centre.y) / out) * 20 };
    const single = roots.length === 1;
    const id = roots[0];
    const canResize = single && editor.blocked(id, 'resize') === null;
    const canRotate = roots.every((root) => editor.blocked(root, 'rotate') === null);
    const handles: { id: TxDiagramHandle; point: DiagramPoint; label: string }[] = [];
    if (canResize) {
      const t = this.texts();
      handles.push(
        { id: 'nw', point: corners[0], label: t.diagramResizeNw },
        { id: 'ne', point: corners[1], label: t.diagramResizeNe },
        { id: 'se', point: corners[2], label: t.diagramResizeSe },
        { id: 'sw', point: corners[3], label: t.diagramResizeSw },
      );
    }
    if (canRotate) {
      handles.push({ id: 'rotate', point: rotate, label: this.texts().diagramRotate });
    }
    return { outline: single ? null : corners.map((point) => `${point.x},${point.y}`).join(' '), handles };
  });

  readonly status = computed(() => {
    const focused = this.state()?.focusedId;
    const scene = this.scene();
    const node = focused ? scene?.nodes.get(focused) : undefined;
    const connector = focused && !node ? scene?.connectors.get(focused) : undefined;
    const name = node ? diagramNodeName(node.node) : connector ? this.connectorName(connector) : '';
    const count = formatMessage(this.texts().diagramStatus, { count: this.selected().size });
    return name ? `${name}. ${count}` : count;
  });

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
      const wheel = (event: WheelEvent) => this.input.wheel(event);
      element.addEventListener('wheel', wheel, { passive: false });
      destroyRef.onDestroy(() => element.removeEventListener('wheel', wheel));
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        destroyRef.onDestroy(() => observer.disconnect());
      }
    });
  }

  closeEditor(commit: boolean, value?: string): void {
    const editing = this.editing();
    this.editing.set(null);
    if (editing && commit && value !== undefined && value !== editing.text) {
      this.root.editor()?.editLabel(editing.id, editing.labelId, value);
    }
    this.host.nativeElement.focus();
  }

  editorKeydown(event: KeyboardEvent, value: string): void {
    event.stopPropagation();
    if (event.isComposing) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeEditor(false);
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.closeEditor(true, value);
    }
  }

  private openEditor(id: string): void {
    const scene = this.scene();
    const state = this.state();
    if (!scene || !state) {
      return;
    }
    const { x, y, zoom } = state.viewport;
    const node = scene.nodes.get(id);
    if (node) {
      const label = node.node.labels[0];
      const box = node.worldBounds;
      this.editing.set({ id, labelId: label?.id ?? null, text: label?.text ?? '', multiline: true, box: { x: box.x * zoom + x, y: box.y * zoom + y, width: box.width * zoom, height: box.height * zoom } });
    } else {
      const connector = scene.connectors.get(id);
      if (!connector) {
        return;
      }
      const label = connector.connector.labels[0];
      const point = label ? diagramLabelPlacement(connector.path, label).point : diagramLabelPlacement(connector.path, { id: '', text: '', position: { x: 0, y: 0 } }).point;
      this.editing.set({ id, labelId: label?.id ?? null, text: label?.text ?? '', multiline: false, box: { x: point.x * zoom + x - 80, y: point.y * zoom + y - 16, width: 160, height: 32 } });
    }
    afterNextRender(
      () => {
        const field = this.host.nativeElement.querySelector<HTMLTextAreaElement>('.tx-diagram-text-editor');
        field?.focus();
        field?.select();
      },
      { injector: this.injector },
    );
  }

  portDown(event: PointerEvent, nodeId: string, portId: string): void {
    this.input.portDown(event, nodeId, portId);
  }

  portKey(event: KeyboardEvent, nodeId: string, portId: string): void {
    this.input.portKey(event, nodeId, portId);
  }

  clipboardEvent(event: ClipboardEvent, cut: boolean): void {
    if (this.input.isInteractive(event.target) || !event.clipboardData) {
      return;
    }
    const ids = this.state()?.selectedIds ?? [];
    const text = this.root.clipboardText();
    if (!text) {
      return;
    }
    event.preventDefault();
    event.clipboardData.setData('text/plain', text);
    if (cut) {
      this.root.removeCut(ids);
    }
  }

  pasteEvent(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData('text/plain');
    if (this.input.isInteractive(event.target) || !text) {
      return;
    }
    if (this.root.pasteText(text)) {
      event.preventDefault();
    }
  }

  portButtonKey(event: KeyboardEvent, nodeId: string, portId: string): void {
    if (event.key === 'Enter' || event.key === ' ') {
      this.input.portKey(event, nodeId, portId);
    }
  }

  measurePort(nodeId: string, portId: string, point: DiagramPoint | null): void {
    this.root.sceneCache()?.setPortMeasurement(portId, nodeId, point);
  }

  portLabel(nodeId: string, portId: string): string {
    const node = this.scene()?.nodes.get(nodeId);
    const port = node?.node.ports.find((candidate) => candidate.id === portId);
    const title = port?.data?.['title'];
    return formatMessage(this.texts().diagramConnectPort, { name: typeof title === 'string' && title ? title : portId, node: node ? diagramNodeName(node.node) : nodeId });
  }

  portsTemplateFor(node: DiagramSceneNode) {
    const templates = this.root.portTemplates();
    return templates.get(node.node.type) ?? templates.get('') ?? null;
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

const RULER_STEPS = [1, 2, 5];

function rulerStep(zoom: number): number {
  for (let power = 0; ; power += 1) {
    for (const base of RULER_STEPS) {
      const step = base * 10 ** power;
      if (step * zoom >= 64) {
        return step;
      }
    }
  }
}

function rulerTicks(offset: number, zoom: number, length: number, step: number): { readonly at: number; readonly label: string; readonly major: boolean }[] {
  const minor = step / 5;
  const first = Math.ceil(-offset / zoom / minor) * minor;
  const ticks = [];
  for (let world = first; world * zoom + offset <= length; world += minor) {
    const value = Math.round(world / minor) * minor;
    const major = Math.abs(Math.round(value / step) * step - value) < minor / 2;
    ticks.push({ at: Math.round(value * zoom + offset) + 0.5, label: major ? String(Math.round(value)) : '', major });
  }
  return ticks;
}
