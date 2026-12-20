import { type DiagramAidOptions, DiagramEditor, type DiagramGuide, DiagramSceneCache, DiagramSession, createDiagramStore } from '@tectra-ng/diagram/model';
import { TxDiagramInput } from './diagram-input';

function setup() {
  const created = createDiagramStore({
    nodes: [
      { id: 'a', type: 'rectangle', bounds: { x: 0, y: 0, width: 100, height: 100 } },
      { id: 'b', type: 'rectangle', bounds: { x: 300, y: 0, width: 100, height: 100 } },
      { id: 'c', type: 'rectangle', bounds: { x: 0, y: 300, width: 100, height: 100 } },
    ],
    connectors: [{ id: 'ab', type: 'straight', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'b' } }],
  });
  if (!created.ok) {
    throw new Error('fixture');
  }
  const cache = new DiagramSceneCache(created.value, 'page');
  const session = new DiagramSession(cache);
  const editor = new DiagramEditor(created.value, () => cache.scene);
  session.resize(800, 600);
  const element = document.createElement('div');
  Object.defineProperty(element, 'clientHeight', { value: 600 });
  element.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0, toJSON: () => ({}) });
  const marquees: unknown[] = [];
  const guides: (readonly DiagramGuide[])[] = [];
  const drafts: unknown[] = [];
  const texts: string[] = [];
  let aids: DiagramAidOptions = { snap: false };
  const input = new TxDiagramInput({
    session: () => session,
    editor: () => editor,
    aids: () => aids,
    element,
    setMarquee: (rect) => marquees.push(rect),
    setGuides: (list) => guides.push(list),
    setDraft: (rect) => drafts.push(rect),
    editText: (id) => texts.push(id),
  });
  return { session, input, element, marquees, guides, drafts, texts, editor, cache, store: created.value, setAids: (next: DiagramAidOptions) => (aids = next) };
}

type Fake = Partial<PointerEvent> & { preventDefault?: () => void };
const pointer = (x: number, y: number, extra: Fake = {}) =>
  ({ clientX: x, clientY: y, pointerId: 1, button: 0, pointerType: 'mouse', shiftKey: false, metaKey: false, ctrlKey: false, target: null, preventDefault: () => undefined, stopPropagation: () => undefined, ...extra }) as PointerEvent;
const key = (name: string, extra: Partial<KeyboardEvent> = {}) => {
  const event = { key: name, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, target: null, defaultPrevented: false, ...extra } as KeyboardEvent & { defaultPrevented: boolean };
  (event as { preventDefault: () => void }).preventDefault = () => ((event as { defaultPrevented: boolean }).defaultPrevented = true);
  return event;
};

describe('TxDiagramInput', () => {
  it('selects by click, toggles with modifiers and clears on empty canvas', () => {
    const { session, input } = setup();
    input.pointerDown(pointer(50, 50));
    input.pointerUp(pointer(50, 50));
    expect(session.state.selectedIds).toEqual(['a']);
    expect(session.state.focusedId).toBe('a');
    input.pointerDown(pointer(350, 50, { shiftKey: true }));
    input.pointerUp(pointer(350, 50));
    expect(session.state.selectedIds).toEqual(['a', 'b']);
    input.pointerDown(pointer(200, 50, { metaKey: true }));
    input.pointerUp(pointer(200, 50));
    expect(session.state.selectedIds).toEqual(['a', 'b', 'ab']);
    input.pointerDown(pointer(50, 50, { ctrlKey: true }));
    input.pointerMove(pointer(70, 70));
    input.pointerUp(pointer(70, 70));
    expect(session.state.selectedIds).toEqual(['a', 'b', 'ab']);
    input.pointerDown(pointer(600, 500));
    input.pointerUp(pointer(600, 500));
    expect(session.state.selectedIds).toEqual([]);
    input.pointerDown(pointer(600, 500, { button: 2 }));
    input.pointerUp(pointer(600, 500));
  });

  it('selects with a rectangle, extends it with a modifier and restores on cancel', () => {
    const { session, input, marquees } = setup();
    input.pointerDown(pointer(-20, -20));
    input.pointerMove(pointer(-19, -19));
    expect(marquees).toEqual([]);
    input.pointerMove(pointer(150, 150));
    expect(session.state.selectedIds).toEqual(['a', 'ab']);
    input.pointerUp(pointer(150, 150));
    expect(marquees[marquees.length - 1]).toBeNull();
    input.pointerDown(pointer(-10, 250, { shiftKey: true }));
    input.pointerMove(pointer(150, 450));
    expect(session.state.selectedIds).toEqual(['a', 'ab', 'c']);
    input.cancel();
    expect(session.state.selectedIds).toEqual(['a', 'ab']);
    input.pointerDown(pointer(600, 500, { shiftKey: true }));
    input.pointerUp(pointer(600, 500));
    expect(session.state.selectedIds).toEqual(['a', 'ab']);
  });

  it('pans with the middle button, the pan tool, Space and touch, and pinches to zoom', () => {
    const { session, input } = setup();
    input.pointerDown(pointer(10, 10, { button: 1 }));
    input.pointerMove(pointer(30, 40));
    input.pointerUp(pointer(30, 40));
    expect(session.state.viewport).toMatchObject({ x: 20, y: 30 });
    session.setTool('pan');
    input.pointerDown(pointer(0, 0));
    input.pointerMove(pointer(10, 0));
    input.pointerUp(pointer(10, 0));
    expect(session.state.viewport.x).toBe(30);
    session.setTool('select');
    input.keydown(key(' '));
    input.pointerDown(pointer(0, 0));
    input.pointerMove(pointer(0, 10));
    input.pointerUp(pointer(0, 10));
    input.keyup(key(' '));
    input.keyup(key('a'));
    expect(session.state.viewport.y).toBe(40);
    input.pointerDown(pointer(700, 500, { pointerType: 'touch' }));
    input.pointerMove(pointer(701, 500, { pointerType: 'touch' }));
    input.pointerMove(pointer(720, 500, { pointerType: 'touch' }));
    input.pointerUp(pointer(720, 500, { pointerType: 'touch' }));
    expect(session.state.viewport.x).toBe(49);
    input.pointerDown(pointer(80, 90, { pointerType: 'touch' }));
    input.pointerUp(pointer(80, 90, { pointerType: 'touch' }));
    expect(session.state.selectedIds).toEqual(['a']);
    input.pointerDown(pointer(700, 500, { pointerType: 'touch' }));
    input.pointerUp(pointer(700, 500, { pointerType: 'touch' }));
    expect(session.state.selectedIds).toEqual([]);
    input.pointerDown(pointer(100, 100, { pointerId: 1, pointerType: 'touch' }));
    input.pointerDown(pointer(200, 100, { pointerId: 2, pointerType: 'touch' }));
    input.pointerDown(pointer(300, 100, { pointerId: 3, pointerType: 'touch' }));
    input.pointerMove(pointer(300, 100, { pointerId: 2, pointerType: 'touch' }));
    expect(session.state.viewport.zoom).toBe(2);
    input.pointerUp(pointer(300, 100, { pointerId: 3 }));
    input.pointerUp(pointer(300, 100, { pointerId: 2 }));
    input.pointerUp(pointer(100, 100, { pointerId: 1 }));
    input.pointerMove(pointer(10, 10, { pointerId: 9 }));
  });

  it('hovers with the mouse and leaves', () => {
    const { session, input } = setup();
    input.pointerMove(pointer(50, 50));
    expect(session.state.hoveredId).toBe('a');
    input.pointerMove(pointer(50, 50, { pointerType: 'touch' }));
    input.leave();
    expect(session.state.hoveredId).toBeNull();
    input.pointerDown(pointer(50, 50));
    input.leave();
    input.pointerUp(pointer(50, 50));
  });

  it('pans and zooms with the wheel', () => {
    const { session, input } = setup();
    const wheel = (extra: Partial<WheelEvent>) => input.wheel({ deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, metaKey: false, shiftKey: false, clientX: 400, clientY: 300, target: null, preventDefault: () => undefined, ...extra } as WheelEvent);
    wheel({ deltaX: 10, deltaY: 20 });
    expect(session.state.viewport).toMatchObject({ x: -10, y: -20 });
    wheel({ deltaY: 2, deltaMode: 1 });
    expect(session.state.viewport.y).toBe(-52);
    wheel({ deltaY: 1, deltaMode: 2 });
    expect(session.state.viewport.y).toBe(-652);
    wheel({ deltaY: 30, shiftKey: true });
    expect(session.state.viewport.x).toBe(-40);
    wheel({ deltaY: -300, ctrlKey: true });
    expect(session.state.viewport.zoom).toBeCloseTo(Math.E);
    const area = document.createElement('textarea');
    const host = document.createElement('div');
    host.appendChild(area);
    wheel({ deltaY: 50, target: area });
    expect(session.state.viewport.zoom).toBeCloseTo(Math.E);
  });

  it('navigates, selects, zooms and fits from the keyboard', () => {
    const { session, input } = setup();
    const press = (name: string, extra: Partial<KeyboardEvent> = {}) => {
      const event = key(name, extra);
      input.keydown(event);
      return event.defaultPrevented;
    };
    expect(press('Enter')).toBe(true);
    expect(session.state.focusedId).toBe('a');
    expect(press('Enter')).toBe(true);
    press('ArrowRight');
    expect(session.state.focusedId).toBe('b');
    press(' ');
    expect(session.state.selectedIds).toEqual(['b']);
    press('ArrowLeft');
    press(' ', { shiftKey: true });
    expect(session.state.selectedIds).toEqual(['b', 'a']);
    press('ArrowDown');
    expect(session.state.focusedId).toBe('c');
    press('ArrowUp');
    expect(press('ArrowUp', { altKey: true })).toBe(true);
    press('a', { metaKey: true });
    expect(session.state.selectedIds).toEqual(['a', 'b', 'c', 'ab']);
    expect(press('a')).toBe(false);
    press('+');
    expect(session.state.viewport.zoom).toBeCloseTo(1.2);
    press('-');
    press('=');
    press('_');
    expect(session.state.viewport.zoom).toBeCloseTo(1);
    press('Home');
    press('End');
    session.select([]);
    press('End');
    const before = session.state.viewport.y;
    press('PageDown');
    expect(session.state.viewport.y).toBe(before - 480);
    press('PageUp');
    press('Escape');
    expect(session.state.focusedId).toBeNull();
    expect(press('x')).toBe(false);
    session.zoomAt(4);
    session.panBy(-5000, 0);
    press('Enter');
    expect(session.state.focusedId).toBe('a');
    const field = document.createElement('input');
    const wrapper = document.createElement('div');
    wrapper.appendChild(field);
    expect(press('ArrowRight', { target: field })).toBe(false);
  });

  it('ignores pointers on interactive content and works without a session', () => {
    const { input, session, element } = setup();
    const button = document.createElement('button');
    element.appendChild(button);
    input.pointerDown(pointer(50, 50, { target: button }));
    input.pointerUp(pointer(50, 50));
    expect(session.state.selectedIds).toEqual([]);
    input.pointerMove(pointer(50, 50, { target: button }));
    const idle = new TxDiagramInput({ session: () => null, editor: () => null, aids: () => ({}), element, setMarquee: () => undefined, setGuides: () => undefined, setDraft: () => undefined, editText: () => undefined });
    idle.pointerDown(pointer(1, 1));
    idle.pointerMove(pointer(1, 1));
    idle.pointerUp(pointer(1, 1));
    idle.wheel({ deltaY: 1 } as WheelEvent);
    idle.keydown(key('Enter'));
  });

  it('moves the selection by dragging with snapping, previews and one commit', () => {
    const { session, input, store, guides, cache, setAids } = setup();
    setAids({ snap: true });
    input.pointerDown(pointer(50, 50));
    input.pointerMove(pointer(52, 50));
    input.pointerMove(pointer(153, 50));
    expect(cache.scene.nodes.get('a')?.worldBounds.x).toBe(100);
    expect(store.getRecord('nodes', 'a')?.bounds.x).toBe(0);
    expect(guides.at(-1)?.length).toBeGreaterThanOrEqual(0);
    input.pointerUp(pointer(153, 50));
    expect(store.getRecord('nodes', 'a')?.bounds.x).toBe(100);
    expect(store.historySize).toBe(1);
    expect(session.state.selectedIds).toEqual(['a']);
    input.pointerDown(pointer(350, 50, { shiftKey: true }));
    input.pointerMove(pointer(360, 60));
    expect(session.state.selectedIds).toEqual(['a', 'b']);
    input.cancel();
    expect(cache.scene.nodes.get('b')?.worldBounds.x).toBe(300);
    input.pointerDown(pointer(250, 50));
    input.pointerMove(pointer(290, 50));
    input.pointerUp(pointer(290, 50));
    expect(store.historySize).toBe(1);
    expect(session.state.selectedIds).toEqual(['ab']);
  });

  it('resizes and rotates with handles and their keys', () => {
    const { session, input, store, cache } = setup();
    session.select(['a']);
    input.handleDown(pointer(100, 100), 'se');
    input.pointerMove(pointer(200, 150));
    expect(cache.scene.nodes.get('a')?.localBounds.width).toBe(200);
    input.pointerUp(pointer(200, 150));
    expect(store.getRecord('nodes', 'a')?.bounds).toEqual({ x: 0, y: 0, width: 200, height: 150 });
    input.handleDown(pointer(0, 0), 'nw');
    input.pointerMove(pointer(-50, 0, { shiftKey: true }));
    input.pointerUp(pointer(-50, 0));
    expect(store.getRecord('nodes', 'a')?.bounds.width).toBeCloseTo(250);
    for (const corner of ['ne', 'sw'] as const) {
      input.handleDown(pointer(0, 0), corner);
      input.pointerMove(pointer(10, 10));
      input.pointerUp(pointer(10, 10));
    }
    const before = store.historySize;
    input.handleDown(pointer(260, 160), 'rotate');
    input.pointerMove(pointer(120, 300, { shiftKey: true }));
    input.pointerUp(pointer(120, 300));
    expect(store.historySize).toBe(before + 1);
    expect((store.getRecord('nodes', 'a')?.rotation ?? 0) % 15).toBe(0);
    const key = (name: string) => ({ key: name, preventDefault: () => undefined, stopPropagation: () => undefined }) as unknown as KeyboardEvent;
    input.handleKey(key('Enter'), 'se');
    input.handleKey(key(' '), 'rotate');
    input.handleKey(key('x'), 'rotate');
    expect(store.historySize).toBe(before + 3);
    session.select(['a', 'b']);
    input.handleDown(pointer(0, 0), 'se');
    input.pointerMove(pointer(5, 5));
    input.pointerUp(pointer(5, 5));
    input.handleDown(pointer(0, 0, { button: 2 }), 'rotate');
    session.select([]);
    input.handleDown(pointer(0, 0), 'rotate');
    input.pointerMove(pointer(5, 5));
  });

  it('draws with a drawing tool and opens the text editor', () => {
    const { session, input, store, drafts, texts } = setup();
    session.setDrawingTool({ type: 'note' });
    input.pointerDown(pointer(500, 400));
    input.pointerMove(pointer(501, 401));
    input.pointerMove(pointer(600, 480));
    expect(drafts.at(-1)).toEqual({ x: 500, y: 400, width: 100, height: 80 });
    input.pointerUp(pointer(600, 480));
    const id = session.state.selectedIds[0];
    expect(store.getRecord('nodes', id)?.bounds).toEqual({ x: 500, y: 400, width: 100, height: 80 });
    expect(texts).toEqual([id]);
    input.pointerDown(pointer(700, 100));
    input.pointerUp(pointer(700, 100));
    expect(store.getRecord('nodes', session.state.selectedIds[0])?.bounds).toEqual({ x: 610, y: 10, width: 180, height: 180 });
    session.setDrawingTool({ type: 'card' });
    input.pointerDown(pointer(100, 500));
    input.pointerUp(pointer(100, 500));
    expect(texts).toHaveLength(2);
    input.keydown(key('Escape'));
    expect(session.state.drawing).toBeNull();
  });

  it('edits text on double click and from the keyboard', () => {
    const { session, input, texts, editor } = setup();
    input.doubleClick(pointer(50, 50) as unknown as MouseEvent);
    expect(texts).toEqual(['a']);
    input.doubleClick(pointer(600, 500) as unknown as MouseEvent);
    session.focus('b');
    input.keydown(key('F2'));
    expect(texts).toEqual(['a', 'b']);
    session.focus(null);
    input.keydown(key('F2'));
    editor.configure({ readOnly: true });
    session.focus('b');
    input.keydown(key('Enter'));
    input.doubleClick(pointer(50, 50) as unknown as MouseEvent);
    expect(texts).toEqual(['a', 'b']);
  });

  it('runs editing keys: move, delete, duplicate, undo, redo, rotate', () => {
    const { session, input, store, editor } = setup();
    session.select(['a']);
    input.keydown(key('ArrowRight', { altKey: true }));
    input.keydown(key('ArrowDown', { altKey: true, shiftKey: true }));
    expect(store.getRecord('nodes', 'a')?.bounds).toMatchObject({ x: 1, y: 10 });
    input.keydown(key('d', { metaKey: true }));
    expect(session.state.selectedIds).toEqual(['a-copy']);
    expect(input.keydown(key('d')) ?? undefined).toBeUndefined();
    input.keydown(key('Delete'));
    expect(store.getRecord('nodes', 'a-copy')).toBeUndefined();
    input.keydown(key('z', { ctrlKey: true }));
    expect(store.getRecord('nodes', 'a-copy')).toBeDefined();
    input.keydown(key('z', { ctrlKey: true, shiftKey: true }));
    expect(store.getRecord('nodes', 'a-copy')).toBeUndefined();
    input.keydown(key('z', { ctrlKey: true }));
    input.keydown(key('y', { ctrlKey: true }));
    input.keydown(key('Z'));
    input.keydown(key('y'));
    session.select(['b']);
    input.keydown(key('r', { altKey: true }));
    expect(store.getRecord('nodes', 'b')?.rotation).toBe(15);
    input.keydown(key('r'));
    session.select([]);
    input.keydown(key('Backspace'));
    input.keydown(key('d', { ctrlKey: true }));
    editor.configure({ readOnly: true });
    const size = store.historySize;
    input.keydown(key('z', { ctrlKey: true }));
    expect(store.historySize).toBe(size);
  });
});
