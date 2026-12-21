import { injectDiagramTranslations } from './diagram-translations';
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
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { provideTxIconDefaults, TxIcon } from '@tectra-ng/icons';
import {
  injectPassThrough,
  injectTokens,
  injectUnstyled,
  type TxPassThrough,
  type TxPassThroughOptions,
} from '@tectra-ng/core/config';
import { formatMessage } from '@tectra-ng/core/i18n';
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
  diagramPathData,
  layoutDiagramPool,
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
import type {
  TxDiagramBand,
  TxDiagramEdgeLayer,
  TxDiagramPart,
  TxDiagramVirtualization,
} from './diagram.types';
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
  imports: [TxDiagramNodeView, TxDiagramConnectorView, TxIcon],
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
  viewProviders: [provideTxIconDefaults(DIAGRAM_ICON_DEFAULTS)],
})
export class TxDiagramViewport implements TxDiagramPortHost {
  private readonly diagramTheme = injectTokens(DIAGRAM_THEME);
  readonly root = inject(TxDiagram);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** The canvas element. */
  readonly element: HTMLElement = this.host.nativeElement;
  private readonly translations = injectDiagramTranslations();

  readonly label = input<string | undefined>(undefined);
  readonly autoFit = input<boolean, unknown>(false, { transform: booleanAttribute });
  readonly grid = input<boolean, unknown>(true, { transform: booleanAttribute });
  readonly edgeLayer = input<TxDiagramEdgeLayer>('below');
  readonly virtualization = input<boolean | TxDiagramVirtualization>(true);
  readonly measureNodes = input<boolean | readonly string[]>(false);
  readonly portHitRadius = input(22);
  readonly dt = input<TectraDeepPartial<TectraDiagramTokens> | undefined>(undefined);
  readonly pt = input<TxPassThrough<TxDiagramPart, TxDiagramViewport> | undefined>(undefined);
  readonly ptOptions = input<TxPassThroughOptions | undefined>(undefined);
  readonly unstyled = input<boolean | undefined, unknown>(undefined, {
    transform: optionalBoolean,
  });

  readonly isUnstyled = injectUnstyled(this.unstyled);
  readonly passThrough = injectPassThrough('diagram', this, this.pt, this.ptOptions);
  readonly hostStyle = computed(() => ({
    ...toStyleObject(this.dt(), '--tx-diagram'),
    ...this.passThrough().root?.style,
  }));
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
      return {
        nodes: [] as Painted<DiagramSceneNode>[],
        connectors: [] as Painted<DiagramSceneConnector>[],
      };
    }
    const visible = [...scene.nodes.values()]
      .filter((node) => node.hidden === null)
      .sort((left, right) => left.order - right.order);
    const zOf = new Map(visible.map((node) => [node.id, node.order * 4 + 4]));
    const layerStart = new Map<number, number>();
    const layerEnd = new Map<number, number>();
    for (const node of visible) {
      layerStart.set(
        node.layerIndex,
        Math.min(layerStart.get(node.layerIndex) ?? Infinity, zOf.get(node.id) as number),
      );
      layerEnd.set(
        node.layerIndex,
        Math.max(layerEnd.get(node.layerIndex) ?? -Infinity, zOf.get(node.id) as number),
      );
    }
    const mode = this.edgeLayer();
    const selected = this.selected();
    const hovered = this.state()?.hoveredId;
    const connectors = [...scene.connectors.values()]
      .filter((connector) => connector.hidden === null)
      .map((connector) => {
        const ends = [connector.source.nodeId, connector.target.nodeId].filter(
          (id): id is string => !!id && zOf.has(id),
        );
        let z: number;
        if (mode === 'above') {
          z = (layerEnd.get(connector.layerIndex) ?? 0) + 2;
        } else if (mode === 'endpoint' && ends.length > 0) {
          z = Math.max(...ends.map((id) => zOf.get(id) as number)) + 2;
        } else {
          const context = this.context(scene, connector);
          z = context
            ? (zOf.get(context) ?? 0) + 2
            : (layerStart.get(connector.layerIndex) ?? 4) - 2;
        }
        if (selected.has(connector.id) || hovered === connector.id) {
          z += 1;
        }
        return { entry: connector, z };
      });
    return {
      nodes: visible.map((node) => ({ entry: node, z: zOf.get(node.id) as number })),
      connectors,
    };
  });

  private mountedBefore = new Set<string>();

  /** Mounts every view while an export reads the canvas. */
  readonly exporting = signal(false);

  /** Views mounted now and the light drawing of everything else. */
  private readonly mounted = computed(() => {
    const painted = this.painted();
    const option = this.virtualization();
    const state = this.state();
    const scene = this.scene();
    const cache = this.root.sceneCache();
    if (option === false || this.exporting() || !state || !scene || !cache) {
      this.mountedBefore = new Set();
      return {
        nodes: painted.nodes,
        connectors: painted.connectors,
        aggregate: null as { nodes: string; connectors: string } | null,
      };
    }
    const settings = {
      nodes: 160,
      connectors: 300,
      overscan: 160,
      hysteresis: 96,
      overviewZoom: 0.35,
      ...(option === true ? {} : option),
    };
    const pinned = new Set<string>([
      ...state.selectedIds,
      ...(state.focusedId ? [state.focusedId] : []),
      ...(state.hoveredId ? [state.hoveredId] : []),
    ]);
    const editing = this.editing();
    if (editing) {
      pinned.add(editing.id);
    }
    const preview = this.root.connection()?.preview;
    for (const end of preview
      ? [preview.connector.source.nodeId, preview.connector.target.nodeId, preview.replaces]
      : []) {
      if (end) {
        pinned.add(end);
      }
    }
    const { x, y, zoom } = state.viewport;
    const { width, height } = state.size;
    if (
      painted.nodes.length <= settings.nodes &&
      painted.connectors.length <= settings.connectors
    ) {
      this.mountedBefore = new Set();
      return { nodes: painted.nodes, connectors: painted.connectors, aggregate: null };
    }
    let wanted: Set<string>;
    if (width === 0 || height === 0) {
      wanted = new Set([
        ...painted.nodes.slice(0, settings.nodes).map((item) => item.entry.id),
        ...painted.connectors.slice(0, settings.connectors).map((item) => item.entry.id),
      ]);
    } else if (zoom < settings.overviewZoom) {
      wanted = new Set();
    } else {
      const rect = (pixels: number) => ({
        x: (-x - pixels) / zoom,
        y: (-y - pixels) / zoom,
        width: (width + pixels * 2) / zoom,
        height: (height + pixels * 2) / zoom,
      });
      const near = cache.query(rect(settings.overscan));
      const keep = cache.query(rect(settings.overscan + settings.hysteresis));
      const keepSet = new Set([...keep.nodes, ...keep.connectors]);
      const centre = { x: (width / 2 - x) / zoom, y: (height / 2 - y) / zoom };
      const distance = (box: DiagramBounds) =>
        Math.hypot(box.x + box.width / 2 - centre.x, box.y + box.height / 2 - centre.y);
      const pick = (
        ids: readonly string[],
        budget: number,
        boxOf: (id: string) => DiagramBounds | undefined,
      ) => {
        const list = [
          ...new Set([
            ...ids,
            ...[...this.mountedBefore].filter((id) => keepSet.has(id) && boxOf(id)),
          ]),
        ];
        return list.length <= budget
          ? list
          : list
              .sort(
                (left, right) =>
                  distance(boxOf(left) as DiagramBounds) - distance(boxOf(right) as DiagramBounds),
              )
              .slice(0, budget);
      };
      wanted = new Set([
        ...pick(near.nodes, settings.nodes, (id) => scene.nodes.get(id)?.worldBounds),
        ...pick(
          near.connectors,
          settings.connectors,
          (id) => scene.connectors.get(id)?.worldBounds,
        ),
      ]);
    }
    pinned.forEach((id) => wanted.add(id));
    this.mountedBefore = wanted;
    const nodes = painted.nodes.filter((item) => wanted.has(item.entry.id));
    const connectors = painted.connectors.filter((item) => wanted.has(item.entry.id));
    let nodePath = '';
    for (const item of painted.nodes) {
      if (!wanted.has(item.entry.id) && !item.entry.node.parentId) {
        const box = item.entry.worldBounds;
        nodePath += `M${box.x} ${box.y}h${box.width}v${box.height}h${-box.width}Z`;
      }
    }
    let connectorPath = '';
    for (const item of painted.connectors) {
      if (!wanted.has(item.entry.id)) {
        connectorPath += diagramPathData(item.entry.path);
      }
    }
    return {
      nodes,
      connectors,
      aggregate: nodePath || connectorPath ? { nodes: nodePath, connectors: connectorPath } : null,
    };
  });

  readonly nodes = computed(() => this.mounted().nodes);
  readonly connectors = computed(() => this.mounted().connectors);
  readonly aggregate = computed(() => this.mounted().aggregate);
  readonly mountedCount = computed(() => ({
    nodes: this.nodes().length,
    connectors: this.connectors().length,
  }));

  /** Whether a node sizes itself from its content. */
  measures(node: DiagramSceneNode): boolean {
    const option = this.measureNodes();
    return option === true || (Array.isArray(option) && option.includes(node.node.type));
  }

  readonly marquee = signal<{ x: number; y: number; width: number; height: number } | null>(null);

  readonly guides = signal<readonly DiagramGuide[]>([]);
  readonly draft = signal<DiagramBounds | null>(null);
  readonly editing = signal<{
    id: string;
    labelId: string | null;
    text: string;
    box: DiagramBounds;
    multiline: boolean;
  } | null>(null);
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
    if (
      !scene ||
      !state ||
      !connections ||
      !editor ||
      editor.editing.readOnly ||
      this.editing() ||
      state.drawing ||
      state.selectedIds.length !== 1
    ) {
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
    const handles = connections
      .handles(id)
      .map((handle) => ({
        handle,
        point: toScreen(handle.point),
        anchor: handle.anchor ? toScreen(handle.anchor) : null,
        label: label(handle),
      }));
    return { id, handles };
  });

  /** Header geometry of pools and lanes by node id. */
  readonly bands = computed(() => {
    const scene = this.scene();
    const bands = new Map<string, TxDiagramBand>();
    if (!scene) {
      return bands;
    }
    for (const entry of scene.nodes.values()) {
      const pool = entry.node.pool;
      if (!pool) {
        continue;
      }
      const layout = layoutDiagramPool(pool);
      const horizontal = pool.orientation === 'horizontal';
      const headerLeft = (pool.headerPosition ?? (horizontal ? 'left' : 'top')) === 'left';
      bands.set(entry.id, {
        header: layout.header,
        title: diagramNodeName(entry.node),
        vertical: headerLeft,
        phases: layout.phases
          .filter((phase) => phase.header)
          .map((phase) => ({
            id: phase.id,
            header: phase.header as DiagramBounds,
            title: pool.phases?.find((item) => item.id === phase.id)?.name ?? phase.id,
          })),
        collapsed: false,
        phaseVertical: !horizontal,
      });
      for (const lane of layout.lanes) {
        const record = pool.lanes.find((item) => item.id === lane.id);
        bands.set(lane.id, {
          header: lane.header,
          title: record?.name ?? lane.id,
          vertical: horizontal,
          phases: [],
          collapsed: lane.collapsed,
        });
      }
    }
    return bands;
  });

  /** Lane dividers and grips of the selected pool or lane, in canvas pixels. */
  readonly laneTools = computed(() => {
    const scene = this.scene();
    const state = this.state();
    const editor = this.root.editor();
    this.root.editingOptions();
    if (
      !scene ||
      !state ||
      !editor ||
      editor.editing.readOnly ||
      state.selectedIds.length !== 1 ||
      this.editing()
    ) {
      return null;
    }
    const selected = scene.nodes.get(state.selectedIds[0]);
    const poolEntry = selected?.node.pool
      ? selected
      : selected?.node.laneOf
        ? scene.nodes.get(selected.node.laneOf)
        : undefined;
    const pool = poolEntry?.node.pool;
    if (!poolEntry || !pool || editor.blocked(poolEntry.id, 'content')) {
      return null;
    }
    const { x, y, zoom } = state.viewport;
    const toScreen = (point: DiagramPoint) => {
      const world = transformDiagramPoint(poolEntry.transform, {
        x: point.x + poolEntry.localBounds.x,
        y: point.y + poolEntry.localBounds.y,
      });
      return { x: world.x * zoom + x, y: world.y * zoom + y };
    };
    const horizontal = pool.orientation === 'horizontal';
    const layout = layoutDiagramPool(pool);
    const t = this.texts();
    const dividers = layout.lanes.map((lane) => {
      const record = pool.lanes.find((item) => item.id === lane.id);
      const b = lane.bounds;
      const point = horizontal
        ? { x: b.x + b.width / 2, y: b.y + b.height }
        : { x: b.x + b.width, y: b.y + b.height / 2 };
      return {
        laneId: lane.id,
        size: record?.size ?? 0,
        min: Math.max(32, record?.minSize ?? 0),
        point: toScreen(point),
        label: formatMessage(t.diagramResizeLane, { name: record?.name ?? lane.id }),
        collapsed: lane.collapsed,
      };
    });
    const grips = layout.lanes.map((lane) => {
      const record = pool.lanes.find((item) => item.id === lane.id);
      const b = lane.bounds;
      return {
        laneId: lane.id,
        point: toScreen({ x: b.x + 12, y: b.y + 12 }),
        label: formatMessage(t.diagramMoveLane, { name: record?.name ?? lane.id }),
      };
    });
    return {
      poolId: poolEntry.id,
      horizontal,
      dividers: dividers.filter((divider) => !divider.collapsed),
      grips,
      zoom,
    };
  });

  /** The link button of the one selected or focused node that has a page link. */
  readonly linkButton = computed(() => {
    const scene = this.scene();
    const state = this.state();
    const id = state?.selectedIds.length === 1 ? state.selectedIds[0] : state?.focusedId;
    const node = id ? scene?.nodes.get(id) : undefined;
    if (!state || !node?.node.link || node.hidden) {
      return null;
    }
    const { x, y, zoom } = state.viewport;
    const box = node.worldBounds;
    return {
      id: node.id,
      point: { x: (box.x + box.width) * zoom + x, y: box.y * zoom + y },
      label: this.texts().diagramOpenLink,
    };
  });

  private laneDrag: {
    poolId: string;
    laneId: string;
    start: number;
    size: number;
    min: number;
    horizontal: boolean;
    pointerId: number;
    mode: 'resize' | 'move';
    last: number;
  } | null = null;

  laneDividerDown(
    event: PointerEvent,
    poolId: string,
    laneId: string,
    size: number,
    min: number,
    horizontal: boolean,
  ): void {
    if (event.button !== 0) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId);
    const position = horizontal ? event.clientY : event.clientX;
    this.laneDrag = {
      poolId,
      laneId,
      start: position,
      size,
      min,
      horizontal,
      pointerId: event.pointerId,
      mode: 'resize',
      last: position,
    };
  }

  laneGripDown(event: PointerEvent, poolId: string, laneId: string, horizontal: boolean): void {
    if (event.button !== 0) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId);
    const position = horizontal ? event.clientY : event.clientX;
    this.laneDrag = {
      poolId,
      laneId,
      start: position,
      size: 0,
      min: 0,
      horizontal,
      pointerId: event.pointerId,
      mode: 'move',
      last: position,
    };
  }

  laneDragMove(event: PointerEvent): void {
    const drag = this.laneDrag;
    if (drag && drag.pointerId === event.pointerId) {
      drag.last = drag.horizontal ? event.clientY : event.clientX;
    }
  }

  laneDragEnd(event: PointerEvent): void {
    const drag = this.laneDrag;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    this.laneDrag = null;
    const zoom = this.viewport().zoom;
    const delta = ((drag.horizontal ? event.clientY : event.clientX) - drag.start) / zoom;
    const swimlanes = this.root.swimlanes();
    if (drag.mode === 'resize') {
      if (Math.abs(delta) >= 1) {
        swimlanes?.execute({
          kind: 'lane-update',
          poolId: drag.poolId,
          laneId: drag.laneId,
          changes: { size: Math.max(drag.min, Math.round(drag.size + delta)) },
        });
      }
      return;
    }
    const pool = this.root.activeStore()?.getRecord('nodes', drag.poolId)?.pool;
    if (!pool) {
      return;
    }
    const ids = pool.lanes.map((lane) => lane.id);
    const from = ids.indexOf(drag.laneId);
    let offset = 0;
    let to = from;
    const sizes = pool.lanes.map((lane) => (lane.collapsed ? 32 : lane.size));
    if (delta > 0) {
      while (to < ids.length - 1 && offset + sizes[to + 1] / 2 < delta) {
        offset += sizes[to + 1];
        to += 1;
      }
    } else {
      while (to > 0 && offset - sizes[to - 1] / 2 > delta) {
        offset -= sizes[to - 1];
        to -= 1;
      }
    }
    if (to !== from) {
      ids.splice(to, 0, ...ids.splice(from, 1));
      swimlanes?.execute({ kind: 'lane-order', poolId: drag.poolId, ids });
    }
  }

  laneDividerKey(
    event: KeyboardEvent,
    poolId: string,
    laneId: string,
    size: number,
    min: number,
    horizontal: boolean,
  ): void {
    const grow = horizontal ? 'ArrowDown' : 'ArrowRight';
    const shrink = horizontal ? 'ArrowUp' : 'ArrowLeft';
    if (event.key !== grow && event.key !== shrink) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const step = (event.shiftKey ? 20 : 5) * (event.key === grow ? 1 : -1);
    this.root
      .swimlanes()
      ?.execute({
        kind: 'lane-update',
        poolId,
        laneId,
        changes: { size: Math.max(min, size + step) },
      });
  }

  laneGripKey(event: KeyboardEvent, poolId: string, laneId: string, horizontal: boolean): void {
    const later = horizontal ? 'ArrowDown' : 'ArrowRight';
    const earlier = horizontal ? 'ArrowUp' : 'ArrowLeft';
    if (event.key !== later && event.key !== earlier) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const pool = this.root.activeStore()?.getRecord('nodes', poolId)?.pool;
    const ids = pool ? pool.lanes.map((lane) => lane.id) : [];
    const from = ids.indexOf(laneId);
    const to = from + (event.key === later ? 1 : -1);
    if (from >= 0 && to >= 0 && to < ids.length) {
      ids.splice(to, 0, ...ids.splice(from, 1));
      this.root.swimlanes()?.execute({ kind: 'lane-order', poolId, ids });
    }
  }

  /** Port buttons of the focused node while connecting from the keyboard, in canvas pixels. */
  readonly portButtons = computed(() => {
    const scene = this.scene();
    const state = this.state();
    const focused = state?.focusedId;
    const node = focused ? scene?.nodes.get(focused) : undefined;
    const active = state?.tool === 'connect' || !!this.root.connection()?.preview;
    if (
      !state ||
      !node ||
      node.hidden ||
      !active ||
      this.root.editor()?.editing.readOnly ||
      this.portsTemplateFor(node)
    ) {
      return [];
    }
    const { x, y, zoom } = state.viewport;
    return node.ports.map((port) => ({
      nodeId: node.id,
      portId: port.id,
      point: { x: port.world.x * zoom + x, y: port.world.y * zoom + y },
      label: this.portLabel(node.id, port.id),
    }));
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
    const roots = editor
      .roots(state.selectedIds)
      .filter((id) => scene.nodes.get(id)?.hidden === null);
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
      const box = unionDiagramBounds(
        roots.map((id) => (scene.nodes.get(id) as DiagramSceneNode).worldBounds),
      ) as DiagramBounds;
      corners = [
        { x: box.x, y: box.y },
        { x: box.x + box.width, y: box.y },
        { x: box.x + box.width, y: box.y + box.height },
        { x: box.x, y: box.y + box.height },
      ].map(toScreen);
    }
    const centre = {
      x: corners.reduce((sum, point) => sum + point.x, 0) / 4,
      y: corners.reduce((sum, point) => sum + point.y, 0) / 4,
    };
    const se = corners[2];
    const out = Math.hypot(se.x - centre.x, se.y - centre.y) || 1;
    const rotate = {
      x: se.x + ((se.x - centre.x) / out) * 20,
      y: se.y + ((se.y - centre.y) / out) * 20,
    };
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
    return {
      outline: single ? null : corners.map((point) => `${point.x},${point.y}`).join(' '),
      handles,
    };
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

  private readonly measured = signal(false);
  private fittedSession: unknown = null;

  private measure(): void {
    const session = this.root.session();
    const element = this.host.nativeElement;
    if (!session) {
      return;
    }
    session.resize(element.clientWidth, element.clientHeight);
    if (
      this.autoFit() &&
      this.fittedSession !== session &&
      element.clientWidth > 0 &&
      element.clientHeight > 0 &&
      session.fit()
    ) {
      this.fittedSession = session;
    }
  }

  constructor() {
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(this.root.registerViewport(this.host.nativeElement, this));
    effect(() => {
      this.root.session();
      if (this.measured()) {
        untracked(() => this.measure());
      }
    });
    afterNextRender(() => {
      const element = this.host.nativeElement;
      const measure = () => this.measure();
      measure();
      this.measured.set(true);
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
      this.editing.set({
        id,
        labelId: label?.id ?? null,
        text: label?.text ?? '',
        multiline: true,
        box: {
          x: box.x * zoom + x,
          y: box.y * zoom + y,
          width: box.width * zoom,
          height: box.height * zoom,
        },
      });
    } else {
      const connector = scene.connectors.get(id);
      if (!connector) {
        return;
      }
      const label = connector.connector.labels[0];
      const point = label
        ? diagramLabelPlacement(connector.path, label).point
        : diagramLabelPlacement(connector.path, { id: '', text: '', position: { x: 0, y: 0 } })
            .point;
      this.editing.set({
        id,
        labelId: label?.id ?? null,
        text: label?.text ?? '',
        multiline: false,
        box: { x: point.x * zoom + x - 80, y: point.y * zoom + y - 16, width: 160, height: 32 },
      });
    }
    afterNextRender(
      () => {
        const field =
          this.host.nativeElement.querySelector<HTMLTextAreaElement>('.tx-diagram-text-editor');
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
    return formatMessage(this.texts().diagramConnectPort, {
      name: typeof title === 'string' && title ? title : portId,
      node: node ? diagramNodeName(node.node) : nodeId,
    });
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
    const name = formatMessage(this.texts().diagramConnection, {
      source: end(connector.source.nodeId),
      target: end(connector.target.nodeId),
    });
    return this.selected().has(connector.id)
      ? formatMessage(this.texts().diagramSelected, { name })
      : name;
  }

  templateFor(node: DiagramSceneNode) {
    const templates = this.root.nodeTemplates();
    return (
      templates.get(node.node.type) ??
      (this.root.nodeComponents().has(node.node.type) ? null : templates.get('')) ??
      null
    );
  }

  componentFor(node: DiagramSceneNode) {
    const components = this.root.nodeComponents();
    return (
      components.get(node.node.type) ??
      (this.root.nodeTemplates().has(node.node.type) ? null : components.get('')) ??
      null
    );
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

function rulerTicks(
  offset: number,
  zoom: number,
  length: number,
  step: number,
): { readonly at: number; readonly label: string; readonly major: boolean }[] {
  const minor = step / 5;
  const first = Math.ceil(-offset / zoom / minor) * minor;
  const ticks = [];
  for (let world = first; world * zoom + offset <= length; world += minor) {
    const value = Math.round(world / minor) * minor;
    const major = Math.abs(Math.round(value / step) * step - value) < minor / 2;
    ticks.push({
      at: Math.round(value * zoom + offset) + 0.5,
      label: major ? String(Math.round(value)) : '',
      major,
    });
  }
  return ticks;
}
