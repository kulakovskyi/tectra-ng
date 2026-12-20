import type { DiagramBounds, DiagramPoint } from './model.types';
import type { DiagramSceneCache } from './scene-cache';
import { diagramSceneExtent } from './scene';

/** Camera of a canvas: CSS pixel translation and a unitless zoom. */
export interface DiagramViewport {
  /** Horizontal translation in CSS pixels. */
  readonly x: number;
  /** Vertical translation in CSS pixels. */
  readonly y: number;
  /** Scale of world units to CSS pixels. */
  readonly zoom: number;
}

/** Limits of the camera. */
export interface DiagramNavigationOptions {
  /** Smallest zoom, 0.1 by default. */
  readonly minZoom?: number;
  /** Largest zoom, 4 by default. */
  readonly maxZoom?: number;
  /** Largest zoom a fit uses; `maxZoom` when omitted. */
  readonly fitMaxZoom?: number;
  /** World area the camera stays over: centred when smaller than the canvas, clamped when larger. */
  readonly scrollBounds?: DiagramBounds;
}

/** Pointer tool of a canvas. */
export type DiagramTool = 'select' | 'pan' | 'connect';

/** How `select` combines ids with the current selection. */
export type DiagramSelectMode = 'replace' | 'add' | 'toggle';

/** Interaction state of one canvas; never saved and never in the history. */
export interface DiagramSessionState {
  /** Camera. */
  readonly viewport: DiagramViewport;
  /** Size of the canvas in CSS pixels. */
  readonly size: { readonly width: number; readonly height: number };
  /** Selected node and connector ids. */
  readonly selectedIds: readonly string[];
  /** Record with the keyboard focus. */
  readonly focusedId: string | null;
  /** Record under the pointer. */
  readonly hoveredId: string | null;
  /** Pointer tool. */
  readonly tool: DiagramTool;
}

/** Zoom factor of one zoom-in or zoom-out step. */
export const DIAGRAM_ZOOM_STEP = 1.2;

const DEFAULT_NAVIGATION = { minZoom: 0.1, maxZoom: 4 };

/**
 * The interaction state of a canvas over a scene: camera, size, selection, focus, hover and tool. It writes
 * nothing to the model; listeners hear every change.
 */
export class DiagramSession {
  private current: DiagramSessionState = {
    viewport: { x: 0, y: 0, zoom: 1 },
    size: { width: 0, height: 0 },
    selectedIds: [],
    focusedId: null,
    hoveredId: null,
    tool: 'select',
  };
  private navigation: Required<Pick<DiagramNavigationOptions, 'minZoom' | 'maxZoom'>> & DiagramNavigationOptions = DEFAULT_NAVIGATION;
  private readonly listeners = new Set<(state: DiagramSessionState) => void>();
  private readonly stop: () => void;

  constructor(
    /** Scene of the page the session shows. */
    readonly scene: DiagramSceneCache,
    navigation: DiagramNavigationOptions = {},
  ) {
    this.configureNavigation(navigation);
    this.stop = scene.subscribe(() => this.reconcile());
  }

  /** The current state. */
  get state(): DiagramSessionState {
    return this.current;
  }

  /** Called with every new state. Returns a function that unsubscribes. */
  subscribe(listener: (state: DiagramSessionState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Replaces the camera limits and applies them to the current camera. */
  configureNavigation(options: DiagramNavigationOptions): void {
    const minZoom = options.minZoom !== undefined && Number.isFinite(options.minZoom) && options.minZoom > 0 ? options.minZoom : DEFAULT_NAVIGATION.minZoom;
    const maxZoom = options.maxZoom !== undefined && Number.isFinite(options.maxZoom) && options.maxZoom >= minZoom ? options.maxZoom : Math.max(DEFAULT_NAVIGATION.maxZoom, minZoom);
    this.navigation = { ...options, minZoom, maxZoom };
    this.setViewport(this.current.viewport);
  }

  /** Tells the session the canvas size in CSS pixels. */
  resize(width: number, height: number): void {
    if (width === this.current.size.width && height === this.current.size.height) {
      return;
    }
    this.update({ size: { width, height } });
    this.setViewport(this.current.viewport);
  }

  /** World point under a canvas point (CSS pixels from the canvas top-left). */
  screenToWorld(point: DiagramPoint): DiagramPoint {
    const { x, y, zoom } = this.current.viewport;
    return { x: (point.x - x) / zoom, y: (point.y - y) / zoom };
  }

  /** Canvas point (CSS pixels) of a world point. */
  worldToScreen(point: DiagramPoint): DiagramPoint {
    const { x, y, zoom } = this.current.viewport;
    return { x: point.x * zoom + x, y: point.y * zoom + y };
  }

  /** Moves the camera by CSS pixels. */
  panBy(dx: number, dy: number): void {
    const { x, y, zoom } = this.current.viewport;
    this.setViewport({ x: x + dx, y: y + dy, zoom });
  }

  /** Sets the zoom, keeping the world point under `anchor` (the canvas centre by default) in place. */
  zoomAt(zoom: number, anchor?: DiagramPoint): void {
    const point = anchor ?? { x: this.current.size.width / 2, y: this.current.size.height / 2 };
    const world = this.screenToWorld(point);
    const next = this.clampZoom(zoom);
    this.setViewport({ x: point.x - world.x * next, y: point.y - world.y * next, zoom: next });
  }

  /** Zooms one step in (`1`) or out (`-1`) at the canvas centre. */
  zoomBy(direction: 1 | -1): void {
    this.zoomAt(this.current.viewport.zoom * (direction > 0 ? DIAGRAM_ZOOM_STEP : 1 / DIAGRAM_ZOOM_STEP));
  }

  /** Fits the visible scene, or the given records, into the canvas with a padding in CSS pixels. Returns `false` when there is nothing to fit. */
  fit(ids?: readonly string[], padding = 32): boolean {
    const bounds = diagramSceneExtent(this.scene.scene, ids);
    const { width, height } = this.current.size;
    if (!bounds || width <= 0 || height <= 0) {
      return false;
    }
    const room = { width: Math.max(1, width - padding * 2), height: Math.max(1, height - padding * 2) };
    const scale = Math.min(room.width / Math.max(bounds.width, 1e-6), room.height / Math.max(bounds.height, 1e-6));
    const zoom = this.clampZoom(Math.min(scale, this.navigation.fitMaxZoom ?? this.navigation.maxZoom));
    this.setViewport({
      x: width / 2 - (bounds.x + bounds.width / 2) * zoom,
      y: height / 2 - (bounds.y + bounds.height / 2) * zoom,
      zoom,
    });
    return true;
  }

  /** Centres a record at the current zoom (a hidden record shows its collapsed owner). Returns `false` for unknown or hidden records. */
  reveal(id: string): boolean {
    const target = this.visibleTarget(id);
    if (!target) {
      return false;
    }
    const { zoom } = this.current.viewport;
    this.setViewport({ x: this.current.size.width / 2 - (target.x + target.width / 2) * zoom, y: this.current.size.height / 2 - (target.y + target.height / 2) * zoom, zoom });
    return true;
  }

  /** Fits a record, but never below `minZoom` (0.9): readable detail around it. */
  frame(id: string, options: { minZoom?: number; padding?: number } = {}): boolean {
    const target = this.visibleTarget(id);
    if (!target || target.width <= 0 || target.height <= 0 || this.current.size.width <= 0) {
      return false;
    }
    this.fit([this.resolveVisible(id) as string], options.padding ?? 16);
    const minimum = options.minZoom ?? 0.9;
    if (this.current.viewport.zoom < minimum) {
      this.zoomAt(minimum, this.worldToScreen({ x: target.x + target.width / 2, y: target.y + target.height / 2 }));
      this.reveal(id);
    }
    return true;
  }

  /** Changes the selection; unknown and hidden ids are left out. */
  select(ids: readonly string[], mode: DiagramSelectMode = 'replace'): void {
    const valid = ids.filter((id) => this.isSelectable(id));
    let next: string[];
    if (mode === 'replace') {
      next = [...new Set(valid)];
    } else if (mode === 'add') {
      next = [...new Set([...this.current.selectedIds, ...valid])];
    } else {
      const set = new Set(this.current.selectedIds);
      for (const id of valid) {
        if (set.has(id)) {
          set.delete(id);
        } else {
          set.add(id);
        }
      }
      next = [...set];
    }
    if (next.length !== this.current.selectedIds.length || next.some((id, index) => id !== this.current.selectedIds[index])) {
      this.update({ selectedIds: next });
    }
  }

  /** Moves the keyboard focus to a record, or clears it with `null`. */
  focus(id: string | null): void {
    const next = id && this.isSelectable(id) ? id : null;
    if (next !== this.current.focusedId) {
      this.update({ focusedId: next });
    }
  }

  /** Marks the record under the pointer. */
  hover(id: string | null): void {
    if (id !== this.current.hoveredId) {
      this.update({ hoveredId: id });
    }
  }

  /** Switches the pointer tool. */
  setTool(tool: DiagramTool): void {
    if (tool !== this.current.tool) {
      this.update({ tool });
    }
  }

  /** Stops following the scene. */
  dispose(): void {
    this.stop();
    this.listeners.clear();
  }

  private clampZoom(zoom: number): number {
    if (!Number.isFinite(zoom) || zoom <= 0) {
      return this.current.viewport.zoom;
    }
    return Math.min(this.navigation.maxZoom, Math.max(this.navigation.minZoom, zoom));
  }

  private setViewport(viewport: DiagramViewport): void {
    const zoom = this.clampZoom(viewport.zoom);
    let { x, y } = viewport;
    const bounds = this.navigation.scrollBounds;
    const { width, height } = this.current.size;
    if (bounds && width > 0 && height > 0) {
      x = this.clampAxis(x, bounds.x, bounds.width, width, zoom);
      y = this.clampAxis(y, bounds.y, bounds.height, height, zoom);
    }
    const current = this.current.viewport;
    if (current.x !== x || current.y !== y || current.zoom !== zoom) {
      this.update({ viewport: { x, y, zoom } });
    }
  }

  private clampAxis(offset: number, start: number, length: number, room: number, zoom: number): number {
    const span = length * zoom;
    if (span <= room) {
      return (room - span) / 2 - start * zoom || 0;
    }
    return Math.min(-start * zoom, Math.max(room - (start + length) * zoom, offset)) || 0;
  }

  private resolveVisible(id: string): string | null {
    const node = this.scene.scene.nodes.get(id);
    if (node) {
      if (node.hidden === 'collapse' && node.collapsedBy) {
        return node.collapsedBy;
      }
      return node.hidden ? null : id;
    }
    const connector = this.scene.scene.connectors.get(id);
    return connector && connector.hidden === null ? id : null;
  }

  private visibleTarget(id: string): DiagramBounds | null {
    const resolved = this.resolveVisible(id);
    return resolved ? diagramSceneExtent(this.scene.scene, [resolved]) : null;
  }

  private isSelectable(id: string): boolean {
    const node = this.scene.scene.nodes.get(id);
    if (node) {
      return node.hidden === null;
    }
    const connector = this.scene.scene.connectors.get(id);
    return !!connector && connector.hidden === null;
  }

  private reconcile(): void {
    const selectedIds = this.current.selectedIds.filter((id) => this.isSelectable(id));
    const focusedId = this.current.focusedId && this.isSelectable(this.current.focusedId) ? this.current.focusedId : null;
    const hoveredId = this.current.hoveredId && this.isSelectable(this.current.hoveredId) ? this.current.hoveredId : null;
    if (selectedIds.length !== this.current.selectedIds.length || focusedId !== this.current.focusedId || hoveredId !== this.current.hoveredId) {
      this.update({ selectedIds, focusedId, hoveredId });
    }
  }

  private update(changes: Partial<DiagramSessionState>): void {
    this.current = { ...this.current, ...changes };
    for (const listener of [...this.listeners]) {
      listener(this.current);
    }
  }
}
