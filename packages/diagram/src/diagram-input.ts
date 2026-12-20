import type { DiagramBounds, DiagramHit, DiagramPoint, DiagramSession } from '@tectra-ng/diagram/model';

/** What the input controller needs from its canvas. */
export interface TxDiagramInputHost {
  /** The session of the shown page. */
  session(): DiagramSession | null;
  /** The canvas element. */
  readonly element: HTMLElement;
  /** Shows the selection rectangle in canvas pixels, or hides it. */
  setMarquee(rect: DiagramBounds | null): void;
}

type Gesture =
  | { readonly kind: 'pan'; last: DiagramPoint }
  | { readonly kind: 'pinch'; readonly distance: number; readonly zoom: number }
  | { readonly kind: 'press'; readonly start: DiagramPoint; readonly hit: DiagramHit; readonly additive: boolean; moved: boolean }
  | { readonly kind: 'marquee'; readonly start: DiagramPoint; readonly additive: boolean; readonly base: readonly string[]; active: boolean }
  | { readonly kind: 'touch'; readonly start: DiagramPoint; readonly hit: DiagramHit | null; last: DiagramPoint; panning: boolean };

/** Pixels a pointer moves before a press becomes a drag. */
export const TX_DIAGRAM_DRAG_THRESHOLD = 4;

const PICK_TOLERANCE = 6;
const INTERACTIVE = 'input, textarea, select, button, a[href], [contenteditable=""], [contenteditable="true"], [data-diagram-interactive]';
const LINE_HEIGHT = 16;

/** Pointer, wheel and keyboard input of a canvas: picking, selection, the selection rectangle, pan and zoom. */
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
      this.endMarquee();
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
    const hit = this.pick(session, point);
    if (event.pointerType === 'touch') {
      this.gesture = { kind: 'touch', start: point, hit, last: point, panning: false };
      return;
    }
    this.gesture = hit ? { kind: 'press', start: point, hit, additive, moved: false } : { kind: 'marquee', start: point, additive, base: additive ? session.state.selectedIds : [], active: false };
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
        }
        break;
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
    if (gesture.kind === 'press' && !gesture.moved) {
      if (gesture.additive) {
        session.select([gesture.hit.id], 'toggle');
      } else {
        session.select([gesture.hit.id]);
      }
      session.focus(gesture.hit.id);
    } else if (gesture.kind === 'touch' && !gesture.panning) {
      session.select(gesture.hit ? [gesture.hit.id] : []);
      session.focus(gesture.hit?.id ?? null);
    } else if (gesture.kind === 'marquee') {
      if (!gesture.active && !gesture.additive) {
        session.select([]);
      }
      this.endMarquee();
    }
  }

  cancel(): void {
    this.pointers.clear();
    if (this.gesture?.kind === 'marquee') {
      this.host.session()?.select(this.gesture.base);
    }
    this.gesture = null;
    this.endMarquee();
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
    const modifier = event.metaKey || event.ctrlKey;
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
        if (session.state.selectedIds.length > 0) {
          session.fit(session.state.selectedIds);
        }
        break;
      case 'PageUp':
      case 'PageDown':
        session.panBy(0, (event.key === 'PageUp' ? 1 : -1) * this.host.element.clientHeight * 0.8);
        break;
      case 'Enter':
        if (!session.state.focusedId) {
          this.focusAndShow(session, session.navigate('next'));
        } else {
          handled = false;
        }
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'ArrowUp':
      case 'ArrowDown':
        if (event.altKey) {
          handled = false;
          break;
        }
        this.focusAndShow(session, session.navigate(event.key.slice(5).toLowerCase() as 'left' | 'right' | 'up' | 'down'));
        break;
      case 'Escape':
        if (this.gesture) {
          this.cancel();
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

  private endMarquee(): void {
    this.host.setMarquee(null);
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
