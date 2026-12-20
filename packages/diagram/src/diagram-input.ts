import {
  type DiagramAidOptions,
  type DiagramBounds,
  DiagramEditor,
  type DiagramEditPlan,
  type DiagramGuide,
  type DiagramHit,
  type DiagramNode,
  type DiagramPoint,
  type DiagramResizeAnchor,
  type DiagramScene,
  type DiagramSession,
  invertDiagramMatrix,
  snapDiagramBox,
  snapDiagramPoint,
  transformDiagramPoint,
  unionDiagramBounds,
} from '@tectra-ng/diagram/model';
import { TEXT_DRAWING_TYPES, drawingBoundsAt } from './diagram-drawing';

/** A handle of the selection frame. */
export type TxDiagramHandle = 'nw' | 'ne' | 'se' | 'sw' | 'rotate';

/** What the input controller needs from its canvas. */
export interface TxDiagramInputHost {
  /** The session of the shown page. */
  session(): DiagramSession | null;
  /** The editor of the shown page. */
  editor(): DiagramEditor | null;
  /** Snapping and grid options. */
  aids(): DiagramAidOptions;
  /** The canvas element. */
  readonly element: HTMLElement;
  /** Shows the selection rectangle in canvas pixels, or hides it. */
  setMarquee(rect: DiagramBounds | null): void;
  /** Shows snap guides (world units). */
  setGuides(guides: readonly DiagramGuide[]): void;
  /** Shows the outline of a node being drawn (world units), or hides it. */
  setDraft(rect: DiagramBounds | null): void;
  /** Opens the inline text editor of a node or connector. */
  editText(id: string): void;
}

type Gesture =
  | { readonly kind: 'pan'; last: DiagramPoint }
  | { readonly kind: 'pinch'; readonly distance: number; readonly zoom: number }
  | { readonly kind: 'press'; readonly start: DiagramPoint; readonly hit: DiagramHit; readonly additive: boolean; moved: boolean }
  | { readonly kind: 'marquee'; readonly start: DiagramPoint; readonly additive: boolean; readonly base: readonly string[]; active: boolean }
  | { readonly kind: 'touch'; readonly start: DiagramPoint; readonly hit: DiagramHit | null; last: DiagramPoint; panning: boolean }
  | { readonly kind: 'move'; readonly start: DiagramPoint; readonly roots: readonly string[]; readonly box: DiagramBounds; readonly editor: DiagramEditor; plan: DiagramEditPlan | null }
  | { readonly kind: 'resize'; readonly id: string; readonly corner: Exclude<TxDiagramHandle, 'rotate'>; readonly scene: DiagramScene; readonly editor: DiagramEditor; plan: DiagramEditPlan | null }
  | { readonly kind: 'rotate'; readonly roots: readonly string[]; readonly pivot: DiagramPoint; readonly from: number; readonly editor: DiagramEditor; plan: DiagramEditPlan | null }
  | { readonly kind: 'draw'; readonly start: DiagramPoint; readonly screen: DiagramPoint; rect: DiagramBounds | null };

/** Pixels a pointer moves before a press becomes a drag. */
export const TX_DIAGRAM_DRAG_THRESHOLD = 4;

const PICK_TOLERANCE = 6;
const INTERACTIVE = 'input, textarea, select, button, a[href], [contenteditable=""], [contenteditable="true"], [data-diagram-interactive]';
const LINE_HEIGHT = 16;
const OPPOSITE: Record<Exclude<TxDiagramHandle, 'rotate'>, DiagramResizeAnchor> = { nw: 'se', ne: 'sw', se: 'nw', sw: 'ne' };

let sequence = 0;
const nextId = (kind: string) => `tx-diagram-${kind}-${(sequence += 1)}-${Date.now().toString(36)}`;

/** Pointer, wheel and keyboard input of a canvas: picking, selection, pan and zoom, and every editing gesture. */
export class TxDiagramInput {
  private readonly pointers = new Map<number, DiagramPoint>();
  private gesture: Gesture | null = null;
  private spaceHeld = false;

  constructor(private readonly host: TxDiagramInputHost) {}

  pointerDown(event: PointerEvent): void {
    const session = this.host.session();
    if (!session || this.isInteractive(event.target)) {
      return;
    }
    const point = this.point(event);
    this.pointers.set(event.pointerId, point);
    this.host.element.setPointerCapture?.(event.pointerId);
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.cancelGesture();
      this.gesture = { kind: 'pinch', distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), zoom: session.state.viewport.zoom };
      return;
    }
    if (this.pointers.size > 2) {
      return;
    }
    const additive = event.shiftKey || event.metaKey || event.ctrlKey;
    if (event.button === 1 || session.state.tool === 'pan' || this.spaceHeld) {
      event.preventDefault();
      this.gesture = { kind: 'pan', last: point };
      return;
    }
    if (event.button !== 0) {
      return;
    }
    if (session.state.drawing && this.host.editor()) {
      const start = this.snapPoint(session, session.screenToWorld(point));
      this.gesture = { kind: 'draw', start, screen: point, rect: null };
      return;
    }
    const hit = this.pick(session, point);
    if (event.pointerType === 'touch') {
      this.gesture = { kind: 'touch', start: point, hit, last: point, panning: false };
      return;
    }
    this.gesture = hit ? { kind: 'press', start: point, hit, additive, moved: false } : { kind: 'marquee', start: point, additive, base: additive ? session.state.selectedIds : [], active: false };
  }

  handleDown(event: PointerEvent, handle: TxDiagramHandle): void {
    const session = this.host.session();
    const editor = this.host.editor();
    if (!session || !editor || event.button !== 0) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    this.host.element.setPointerCapture?.(event.pointerId);
    this.pointers.set(event.pointerId, this.point(event));
    const scene = session.scene.scene;
    const roots = editor.roots(session.state.selectedIds);
    const frozen = this.freeze(editor, scene);
    if (handle === 'rotate') {
      const union = unionDiagramBounds(roots.map((id) => scene.nodes.get(id)?.worldBounds).filter((box): box is DiagramBounds => !!box));
      if (!union) {
        return;
      }
      const pivot = { x: union.x + union.width / 2, y: union.y + union.height / 2 };
      const world = session.screenToWorld(this.point(event));
      this.gesture = { kind: 'rotate', roots, pivot, from: Math.atan2(world.y - pivot.y, world.x - pivot.x), editor: frozen, plan: null };
    } else if (roots.length === 1) {
      this.gesture = { kind: 'resize', id: roots[0], corner: handle, scene, editor: frozen, plan: null };
    }
  }

  handleKey(event: KeyboardEvent, handle: TxDiagramHandle): void {
    const session = this.host.session();
    const editor = this.host.editor();
    if (!session || !editor || (event.key !== 'Enter' && event.key !== ' ')) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const ids = session.state.selectedIds;
    if (handle === 'rotate') {
      editor.edit({ kind: 'rotate', degrees: 15 }, ids);
    } else {
      editor.edit({ kind: 'resize', scaleX: 1.1, scaleY: 1.1, anchor: OPPOSITE[handle] }, ids);
    }
  }

  pointerMove(event: PointerEvent): void {
    const session = this.host.session();
    if (!session) {
      return;
    }
    const point = this.point(event);
    if (this.pointers.has(event.pointerId)) {
      this.pointers.set(event.pointerId, point);
    }
    const gesture = this.gesture;
    if (!gesture) {
      if (event.pointerType !== 'touch' && !this.isInteractive(event.target)) {
        session.hover(this.pick(session, point)?.id ?? null);
      }
      return;
    }
    switch (gesture.kind) {
      case 'pan':
        session.panBy(point.x - gesture.last.x, point.y - gesture.last.y);
        gesture.last = point;
        break;
      case 'pinch': {
        const [a, b] = [...this.pointers.values()];
        const distance = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
        session.zoomAt(gesture.zoom * (distance / gesture.distance), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        break;
      }
      case 'touch':
        if (!gesture.panning && Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) >= TX_DIAGRAM_DRAG_THRESHOLD) {
          gesture.panning = true;
        }
        if (gesture.panning) {
          session.panBy(point.x - gesture.last.x, point.y - gesture.last.y);
        }
        gesture.last = point;
        break;
      case 'press':
        if (Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) >= TX_DIAGRAM_DRAG_THRESHOLD) {
          gesture.moved = true;
          this.startMove(session, gesture, point);
        }
        break;
      case 'move':
        this.updateMove(session, gesture, point);
        break;
      case 'resize':
        this.updateResize(session, gesture, point, event.shiftKey);
        break;
      case 'rotate':
        this.updateRotate(session, gesture, point, event.shiftKey);
        break;
      case 'draw': {
        if (Math.hypot(point.x - gesture.screen.x, point.y - gesture.screen.y) < TX_DIAGRAM_DRAG_THRESHOLD) {
          return;
        }
        const end = this.snapPoint(session, session.screenToWorld(point));
        gesture.rect = { x: Math.min(gesture.start.x, end.x), y: Math.min(gesture.start.y, end.y), width: Math.abs(end.x - gesture.start.x), height: Math.abs(end.y - gesture.start.y) };
        this.host.setDraft(gesture.rect);
        break;
      }
      case 'marquee': {
        if (!gesture.active && Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) < TX_DIAGRAM_DRAG_THRESHOLD) {
          return;
        }
        gesture.active = true;
        const rect = { x: Math.min(gesture.start.x, point.x), y: Math.min(gesture.start.y, point.y), width: Math.abs(point.x - gesture.start.x), height: Math.abs(point.y - gesture.start.y) };
        this.host.setMarquee(rect);
        const topLeft = session.screenToWorld({ x: rect.x, y: rect.y });
        const bottomRight = session.screenToWorld({ x: rect.x + rect.width, y: rect.y + rect.height });
        const found = session.scene.area({ x: topLeft.x, y: topLeft.y, width: bottomRight.x - topLeft.x, height: bottomRight.y - topLeft.y });
        session.select([...gesture.base, ...found.nodes, ...found.connectors]);
        break;
      }
    }
  }

  pointerUp(event: PointerEvent): void {
    const session = this.host.session();
    const gesture = this.gesture;
    this.pointers.delete(event.pointerId);
    if (!session || !gesture) {
      return;
    }
    if (gesture.kind === 'pinch') {
      if (this.pointers.size === 0) {
        this.gesture = null;
      }
      return;
    }
    this.gesture = null;
    switch (gesture.kind) {
      case 'press':
        if (gesture.additive) {
          session.select([gesture.hit.id], 'toggle');
        } else {
          session.select([gesture.hit.id]);
        }
        session.focus(gesture.hit.id);
        break;
      case 'touch':
        if (!gesture.panning) {
          session.select(gesture.hit ? [gesture.hit.id] : []);
          session.focus(gesture.hit?.id ?? null);
        }
        break;
      case 'marquee':
        if (!gesture.active && !gesture.additive) {
          session.select([]);
        }
        this.host.setMarquee(null);
        break;
      case 'move':
      case 'resize':
      case 'rotate':
        this.finish(session, gesture.plan);
        break;
      case 'draw':
        this.finishDraw(session, gesture);
        break;
    }
  }

  doubleClick(event: MouseEvent): void {
    const session = this.host.session();
    if (!session || this.isInteractive(event.target)) {
      return;
    }
    const hit = this.pick(session, this.point(event));
    if (hit && this.host.editor()?.blocked(hit.id, 'labels') === null) {
      session.select([hit.id]);
      session.focus(hit.id);
      this.host.editText(hit.id);
    }
  }

  cancel(): void {
    this.pointers.clear();
    this.cancelGesture();
  }

  leave(): void {
    if (!this.gesture) {
      this.host.session()?.hover(null);
    }
  }

  wheel(event: WheelEvent): void {
    const session = this.host.session();
    if (!session || this.isScrollable(event.target)) {
      return;
    }
    event.preventDefault();
    const scale = event.deltaMode === 1 ? LINE_HEIGHT : event.deltaMode === 2 ? this.host.element.clientHeight : 1;
    const dx = event.deltaX * scale;
    const dy = event.deltaY * scale;
    if (event.ctrlKey || event.metaKey) {
      session.zoomAt(session.state.viewport.zoom * Math.exp(-dy / 300), this.point(event));
    } else if (event.shiftKey && dx === 0) {
      session.panBy(-dy, 0);
    } else {
      session.panBy(-dx, -dy);
    }
  }

  keydown(event: KeyboardEvent): void {
    const session = this.host.session();
    if (!session || this.isInteractive(event.target)) {
      return;
    }
    const editor = this.host.editor();
    const modifier = event.metaKey || event.ctrlKey;
    const selected = session.state.selectedIds;
    let handled = true;
    switch (event.key) {
      case ' ':
        if (session.state.focusedId) {
          session.select([session.state.focusedId], event.shiftKey ? 'toggle' : 'replace');
        } else {
          this.spaceHeld = true;
        }
        break;
      case '+':
      case '=':
        session.zoomBy(1);
        break;
      case '-':
      case '_':
        session.zoomBy(-1);
        break;
      case 'Home':
        session.fit();
        break;
      case 'End':
        if (selected.length > 0) {
          session.fit(selected);
        }
        break;
      case 'PageUp':
      case 'PageDown':
        session.panBy(0, (event.key === 'PageUp' ? 1 : -1) * this.host.element.clientHeight * 0.8);
        break;
      case 'Enter':
      case 'F2':
        if (!session.state.focusedId) {
          handled = event.key === 'Enter';
          if (handled) {
            this.focusAndShow(session, session.navigate('next'));
          }
        } else if (editor?.blocked(session.state.focusedId, 'labels') === null) {
          this.host.editText(session.state.focusedId);
        } else {
          handled = false;
        }
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'ArrowUp':
      case 'ArrowDown': {
        const direction = event.key.slice(5).toLowerCase() as 'left' | 'right' | 'up' | 'down';
        if (event.altKey) {
          const step = event.shiftKey ? 10 : 1;
          const delta = { x: direction === 'left' ? -step : direction === 'right' ? step : 0, y: direction === 'up' ? -step : direction === 'down' ? step : 0 };
          editor?.edit({ kind: 'move', delta }, selected);
        } else {
          this.focusAndShow(session, session.navigate(direction));
        }
        break;
      }
      case 'Delete':
      case 'Backspace':
        if (editor && selected.length > 0) {
          editor.edit({ kind: 'delete' }, selected);
        }
        break;
      case 'Escape':
        if (this.gesture) {
          this.cancel();
        } else if (session.state.drawing) {
          session.setDrawingTool(null);
        } else {
          session.focus(null);
        }
        break;
      case 'a':
      case 'A':
        handled = modifier;
        if (modifier) {
          session.selectAll();
        }
        break;
      case 'd':
      case 'D':
        handled = modifier;
        if (modifier && editor) {
          const result = editor.edit({ kind: 'duplicate' }, selected);
          if (result.createdIds.length > 0) {
            session.select(result.createdIds);
          }
        }
        break;
      case 'z':
      case 'Z':
        handled = modifier;
        if (modifier) {
          this.history(event.shiftKey ? 'redo' : 'undo');
        }
        break;
      case 'y':
      case 'Y':
        handled = modifier;
        if (modifier) {
          this.history('redo');
        }
        break;
      case 'r':
      case 'R':
      case '®':
        handled = event.altKey;
        if (event.altKey && editor) {
          editor.edit({ kind: 'rotate', degrees: 15 }, selected);
        }
        break;
      default:
        handled = false;
    }
    if (handled) {
      event.preventDefault();
    }
  }

  keyup(event: KeyboardEvent): void {
    if (event.key === ' ') {
      this.spaceHeld = false;
    }
  }

  private history(direction: 'undo' | 'redo'): void {
    const editor = this.host.editor();
    if (!editor || editor.editing.readOnly) {
      return;
    }
    if (direction === 'undo') {
      editor.store.undo(nextId('undo'));
    } else {
      editor.store.redo(nextId('redo'));
    }
  }

  private freeze(editor: DiagramEditor, scene: DiagramScene): DiagramEditor {
    const frozen = new DiagramEditor(editor.store, () => scene);
    frozen.configure(editor.editing);
    return frozen;
  }

  private startMove(session: DiagramSession, press: Extract<Gesture, { kind: 'press' }>, point: DiagramPoint): void {
    const editor = this.host.editor();
    if (!editor || press.hit.kind !== 'node' || editor.blocked(press.hit.id, 'move')) {
      return;
    }
    if (!session.state.selectedIds.includes(press.hit.id)) {
      session.select([press.hit.id], press.additive ? 'add' : 'replace');
    }
    session.focus(press.hit.id);
    const roots = editor.roots(session.state.selectedIds);
    const scene = session.scene.scene;
    const box = unionDiagramBounds(roots.map((id) => scene.nodes.get(id)?.worldBounds).filter((item): item is DiagramBounds => !!item));
    if (!box) {
      return;
    }
    this.gesture = { kind: 'move', start: press.start, roots, box, editor: this.freeze(editor, scene), plan: null };
    this.updateMove(session, this.gesture, point);
  }

  private updateMove(session: DiagramSession, gesture: Extract<Gesture, { kind: 'move' }>, point: DiagramPoint): void {
    const zoom = session.state.viewport.zoom;
    const raw = { x: (point.x - gesture.start.x) / zoom, y: (point.y - gesture.start.y) / zoom };
    const exclude = this.excluded(session, gesture.roots);
    const snap = snapDiagramBox(session.scene, { ...gesture.box, x: gesture.box.x + raw.x, y: gesture.box.y + raw.y }, exclude, this.host.aids(), zoom);
    const plan = gesture.editor.plan({ kind: 'move', delta: { x: raw.x + snap.dx, y: raw.y + snap.dy } }, gesture.roots);
    if ('diagnostics' in plan) {
      return;
    }
    gesture.plan = plan;
    this.preview(session, plan);
    this.host.setGuides(snap.guides);
  }

  private updateResize(session: DiagramSession, gesture: Extract<Gesture, { kind: 'resize' }>, point: DiagramPoint, keepRatio: boolean): void {
    const entry = gesture.scene.nodes.get(gesture.id);
    const node = gesture.editor.store.getRecord('nodes', gesture.id) as DiagramNode | undefined;
    const inverse = entry ? invertDiagramMatrix(entry.transform) : null;
    if (!entry || !node || !inverse) {
      return;
    }
    let world = session.screenToWorld(point);
    const snap = snapDiagramPoint(session.scene, world, this.excluded(session, [gesture.id]), this.host.aids(), session.state.viewport.zoom);
    if (node.rotation === 0) {
      world = { x: world.x + snap.dx, y: world.y + snap.dy };
    }
    const local = transformDiagramPoint(inverse, world);
    const { width: w, height: h } = node.bounds;
    let width = gesture.corner === 'ne' || gesture.corner === 'se' ? local.x : w - local.x;
    let height = gesture.corner === 'sw' || gesture.corner === 'se' ? local.y : h - local.y;
    if (keepRatio) {
      const scale = Math.max(width / w, height / h);
      width = w * scale;
      height = h * scale;
    }
    const bounds = gesture.editor.resizedBounds(node, { kind: 'size', width: Math.max(1, width), height: Math.max(1, height), anchor: OPPOSITE[gesture.corner] }, true);
    if ('message' in bounds) {
      return;
    }
    gesture.plan = { commands: [{ kind: 'update', collection: 'nodes', id: node.id, changes: { bounds } }], createdIds: [] };
    this.preview(session, gesture.plan);
    this.host.setGuides(node.rotation === 0 ? snap.guides : []);
  }

  private updateRotate(session: DiagramSession, gesture: Extract<Gesture, { kind: 'rotate' }>, point: DiagramPoint, snap: boolean): void {
    const world = session.screenToWorld(point);
    let degrees = ((Math.atan2(world.y - gesture.pivot.y, world.x - gesture.pivot.x) - gesture.from) * 180) / Math.PI;
    if (snap) {
      degrees = Math.round(degrees / 15) * 15;
    }
    const plan = gesture.editor.plan({ kind: 'rotate', degrees, center: gesture.pivot }, gesture.roots);
    if ('diagnostics' in plan) {
      return;
    }
    gesture.plan = plan;
    this.preview(session, plan);
  }

  private preview(session: DiagramSession, plan: DiagramEditPlan): void {
    const previews = new Map<string, { bounds: DiagramBounds; rotation: number }>();
    for (const command of plan.commands) {
      if (command.kind === 'update' && command.collection === 'nodes') {
        const node = session.scene.store.getRecord('nodes', command.id);
        const changes = command.changes as Partial<DiagramNode>;
        if (node) {
          previews.set(command.id, { bounds: changes.bounds ?? node.bounds, rotation: changes.rotation ?? node.rotation });
        }
      }
    }
    session.scene.setPreviews(previews);
  }

  private finish(session: DiagramSession, plan: DiagramEditPlan | null): void {
    session.scene.clearPreviews();
    this.host.setGuides([]);
    if (plan) {
      this.host.editor()?.commit(plan);
    }
  }

  private finishDraw(session: DiagramSession, gesture: Extract<Gesture, { kind: 'draw' }>): void {
    this.host.setDraft(null);
    this.host.setGuides([]);
    const spec = session.state.drawing;
    const editor = this.host.editor();
    if (!spec || !editor) {
      return;
    }
    const bounds = gesture.rect && gesture.rect.width >= 4 && gesture.rect.height >= 4 ? gesture.rect : drawingBoundsAt(spec.type, gesture.start);
    const result = editor.draw(spec, bounds);
    const id = result.createdIds[0];
    if (id) {
      session.select([id]);
      session.focus(id);
      if (TEXT_DRAWING_TYPES.has(spec.type)) {
        this.host.editText(id);
      }
    }
  }

  private cancelGesture(): void {
    const session = this.host.session();
    const gesture = this.gesture;
    if (gesture?.kind === 'marquee') {
      session?.select(gesture.base);
    }
    if (gesture?.kind === 'move' || gesture?.kind === 'resize' || gesture?.kind === 'rotate') {
      session?.scene.clearPreviews();
    }
    this.gesture = null;
    this.host.setMarquee(null);
    this.host.setGuides([]);
    this.host.setDraft(null);
  }

  private snapPoint(session: DiagramSession, world: DiagramPoint): DiagramPoint {
    const snap = snapDiagramPoint(session.scene, world, new Set(), this.host.aids(), session.state.viewport.zoom);
    return { x: world.x + snap.dx, y: world.y + snap.dy };
  }

  private excluded(session: DiagramSession, roots: readonly string[]): Set<string> {
    const scene = session.scene.scene;
    const set = new Set(roots);
    for (const node of scene.nodes.values()) {
      let parent = node.node.parentId;
      while (parent) {
        if (set.has(parent)) {
          set.add(node.id);
          break;
        }
        parent = scene.nodes.get(parent)?.node.parentId;
      }
    }
    return set;
  }

  private focusAndShow(session: DiagramSession, id: string | null): void {
    if (!id) {
      return;
    }
    const scene = session.scene.scene;
    const box = scene.nodes.get(id)?.worldBounds ?? scene.connectors.get(id)?.worldBounds;
    if (!box) {
      return;
    }
    const topLeft = session.worldToScreen({ x: box.x, y: box.y });
    const bottomRight = session.worldToScreen({ x: box.x + box.width, y: box.y + box.height });
    const { width, height } = session.state.size;
    if (topLeft.x < 0 || topLeft.y < 0 || bottomRight.x > width || bottomRight.y > height) {
      session.reveal(id);
    }
  }

  private pick(session: DiagramSession, point: DiagramPoint): DiagramHit | null {
    return session.scene.pick(session.screenToWorld(point), PICK_TOLERANCE / session.state.viewport.zoom);
  }

  private point(event: MouseEvent): DiagramPoint {
    const rect = this.host.element.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private isInteractive(target: EventTarget | null): boolean {
    return target instanceof Element && target !== this.host.element && !!target.closest(INTERACTIVE);
  }

  private isScrollable(target: EventTarget | null): boolean {
    return target instanceof Element && target !== this.host.element && !!target.closest('textarea, [data-diagram-scroll]');
  }
}
