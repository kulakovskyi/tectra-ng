import { DiagramCommandRegistry, createDiagramCommands, diagramShortcutOf, normalizeDiagramShortcut } from './command-registry';
import { DiagramConnections } from './connections';
import { DiagramEditor } from './editor';
import { DiagramSceneCache } from './scene-cache';
import { DiagramSession } from './session';
import { createDiagramStore } from './store';

function setup(clipboard = true) {
  const created = createDiagramStore({
    nodes: [
      { id: 'a', type: 'rectangle', bounds: { x: 0, y: 0, width: 100, height: 60 } },
      { id: 'b', type: 'rectangle', bounds: { x: 200, y: 30, width: 100, height: 60 } },
      { id: 'c', type: 'rectangle', bounds: { x: 500, y: 90, width: 100, height: 60 } },
    ],
  });
  if (!created.ok) {
    throw new Error('fixture');
  }
  const store = created.value;
  const cache = new DiagramSceneCache(store, 'page');
  const session = new DiagramSession(cache);
  session.resize(800, 600);
  const editor = new DiagramEditor(store, () => cache.scene);
  const connections = new DiagramConnections(cache, editor);
  const calls: string[] = [];
  const host = { copy: () => calls.push('copy') > 0, cut: () => calls.push('cut') > 0, paste: () => calls.push('paste') > 0 };
  let ready = true;
  const registry = new DiagramCommandRegistry(() => (ready ? { session, editor, connections, clipboard: clipboard ? host : null } : null));
  createDiagramCommands().forEach((definition) => registry.register(definition));
  return { store, session, editor, registry, calls, setReady: (value: boolean) => (ready = value) };
}

describe('DiagramCommandRegistry', () => {
  it('normalizes shortcuts and key presses', () => {
    expect(normalizeDiagramShortcut('shift+ctrl+z')).toBe('Mod+Shift+Z');
    expect(normalizeDiagramShortcut('Cmd+Alt+arrowLeft')).toBe('Mod+Alt+arrowLeft');
    expect(normalizeDiagramShortcut('Meta++')).toBe('Mod++');
    expect(normalizeDiagramShortcut(' ')).toBe('Space');
    expect(diagramShortcutOf({ key: 'z', metaKey: true, shiftKey: true })).toBe('Mod+Shift+Z');
    expect(diagramShortcutOf({ key: '+', shiftKey: true })).toBe('+');
    expect(diagramShortcutOf({ key: '®', altKey: true })).toBe('Alt+R');
    expect(diagramShortcutOf({ key: ' ' })).toBe('Space');
  });

  it('runs built-in commands and reports their state', () => {
    const { registry, session, store } = setup();
    expect(registry.ids()).toContain('align-x');
    expect(registry.state('delete')).toMatchObject({ available: false, reason: 'Nothing to edit.', shortcuts: ['Delete', 'Backspace'], pressed: null });
    expect(registry.state('undo')).toMatchObject({ available: false, reason: 'Nothing to undo.' });
    session.select(['a', 'b', 'c']);
    expect(registry.execute('align-top')).toBe(true);
    expect(store.getRecord('nodes', 'c')?.bounds.y).toBe(0);
    expect(registry.execute('distribute-x')).toBe(true);
    expect(registry.state('undo').available).toBe(true);
    expect(registry.execute('undo')).toBe(true);
    expect(registry.execute('redo')).toBe(true);
    expect(registry.state('redo').reason).toBe('Nothing to redo.');
    session.select(['a']);
    expect(registry.execute('duplicate')).toBe(true);
    expect(session.state.selectedIds).toEqual(['a-copy']);
    expect(registry.runShortcut({ key: 'ArrowRight', altKey: true, shiftKey: true })).toBe(true);
    expect(store.getRecord('nodes', 'a-copy')?.bounds.x).toBe(34);
    expect(registry.runShortcut({ key: 'Delete' })).toBe(true);
    expect(store.getRecord('nodes', 'a-copy')).toBeUndefined();
    expect(registry.runShortcut({ key: 'q' })).toBe(false);
    expect(registry.execute('fit-selection')).toBe(false);
    session.select(['b']);
    expect(registry.execute('fit-selection')).toBe(true);
    for (const id of ['fit', 'zoom-in', 'zoom-out', 'select-all', 'front', 'back', 'forward', 'backward', 'rotate', 'rotate-back']) {
      expect(registry.execute(id)).toBe(true);
    }
    expect(registry.execute('missing')).toBe(false);
    expect(registry.state('missing')).toMatchObject({ available: false, reason: 'The command does not exist.', label: 'missing' });
  });

  it('switches tools and runs the clipboard', () => {
    const { registry, session, calls, editor } = setup();
    expect(registry.state('select').pressed).toBe(true);
    expect(registry.runShortcut({ key: 'c' })).toBe(true);
    expect(session.state.tool).toBe('connect');
    expect(registry.state('connect').pressed).toBe(true);
    registry.execute('connect');
    expect(session.state.tool).toBe('select');
    registry.execute('pan');
    expect(session.state.tool).toBe('pan');
    expect(registry.state('copy')).toMatchObject({ available: false, reason: 'Nothing is selected.' });
    expect(registry.execute('paste')).toBe(true);
    session.select(['a']);
    registry.execute('copy');
    registry.execute('cut');
    expect(calls).toEqual(['paste', 'copy', 'cut']);
    editor.configure({ readOnly: true });
    expect(registry.state('cut').reason).toBe('The diagram is read-only.');
    expect(registry.state('copy').available).toBe(true);
    expect(registry.state('connect').reason).toBe('The diagram is read-only.');
    expect(registry.state('undo').reason).toBe('The diagram is read-only.');
    expect(setup(false).registry.state('paste').reason).toBe('The canvas has no clipboard.');
  });

  it('registers, replaces, unregisters and remaps shortcuts', () => {
    const { registry, setReady } = setup();
    const ran: string[] = [];
    expect(() => registry.register({ id: 'undo', label: 'Mine', run: () => undefined })).toThrow(/exists/);
    const restore = registry.register({ id: 'undo', label: 'My undo', shortcuts: ['Mod+U'], run: () => ran.push('mine') }, true);
    expect(registry.state('undo')).toMatchObject({ label: 'My undo', available: true });
    expect(registry.runShortcut({ key: 'u', ctrlKey: true })).toBe(true);
    expect(ran).toEqual(['mine']);
    restore();
    restore();
    expect(registry.state('undo').label).toBe('Undo');
    const drop = registry.register({ id: 'stamp', label: 'Stamp', shortcuts: ['S'], pressed: () => true, run: () => ran.push('stamp') });
    expect(registry.state('stamp').pressed).toBe(true);
    registry.configureShortcuts(new Map([['stamp', ['Mod+K']], ['delete', null]]));
    expect(registry.match({ key: 's' })).toBeNull();
    expect(registry.match({ key: 'k', metaKey: true })).toBe('stamp');
    expect(registry.match({ key: 'Delete' })).toBeNull();
    expect(registry.state('delete').shortcuts).toEqual([]);
    registry.configureShortcuts(null);
    expect(registry.match({ key: 'Delete' })).toBe('delete');
    drop();
    expect(registry.has('stamp')).toBe(false);
    setReady(false);
    expect(registry.state('fit')).toMatchObject({ available: false, reason: 'The diagram is not ready.', pressed: null });
    expect(registry.execute('fit')).toBe(false);
  });
});
