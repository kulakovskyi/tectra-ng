import type { DiagramConnections } from './connections';
import { type DiagramDiagnostic, diagnostic } from './diagnostics';
import type { DiagramAvailability, DiagramEditCommand, DiagramEditor } from './editor';
import type { DiagramSession } from './session';

/** What the clipboard commands call; the canvas provides it. */
export interface DiagramClipboardHost {
  /** Copies the selection. */
  copy(): Promise<boolean> | boolean;
  /** Copies the selection and deletes it once the copy is written. */
  cut(): Promise<boolean> | boolean;
  /** Pastes the clipboard content. */
  paste(): Promise<boolean> | boolean;
}

/** What a command can read and change. */
export interface DiagramCommandContext {
  /** Camera, selection, focus and tools of the canvas. */
  readonly session: DiagramSession;
  /** Policy-aware edits. */
  readonly editor: DiagramEditor;
  /** Connection editing. */
  readonly connections: DiagramConnections | null;
  /** Clipboard of the canvas, when it has one. */
  readonly clipboard: DiagramClipboardHost | null;
}

/** A command of a diagram: a button, a menu entry or a shortcut runs it. */
export interface DiagramCommandDefinition {
  /** Unique id, used by `txDiagramCommand`. */
  readonly id: string;
  /** Short name for menus and tooltips. */
  readonly label: string;
  /** Key combinations: `Mod+D`, `Shift+Mod+Z`, `Alt+ArrowLeft`, `Delete`; `Mod` is ⌘ on Apple systems and Ctrl elsewhere. */
  readonly shortcuts?: readonly string[];
  /** Whether it can run now and why not; the edit policy still applies when it runs. */
  availability?(context: DiagramCommandContext): DiagramAvailability;
  /** Pressed state of a toggle (a tool). */
  pressed?(context: DiagramCommandContext): boolean;
  /** Runs the command. */
  run(context: DiagramCommandContext): unknown;
}

/** State of a command for a button or a menu entry. */
export interface DiagramCommandState {
  /** Command id. */
  readonly id: string;
  /** Short name. */
  readonly label: string;
  /** Key combinations in use. */
  readonly shortcuts: readonly string[];
  /** Whether it can run now. */
  readonly available: boolean;
  /** First reason it cannot, or `null`. */
  readonly reason: string | null;
  /** Pressed state of a toggle, `null` for ordinary commands. */
  readonly pressed: boolean | null;
}

/** A key press as the shortcut matcher reads it. */
export interface DiagramKeyInput {
  /** `KeyboardEvent.key`. */
  readonly key: string;
  /** Ctrl held. */
  readonly ctrlKey?: boolean;
  /** ⌘ held. */
  readonly metaKey?: boolean;
  /** Shift held. */
  readonly shiftKey?: boolean;
  /** Alt / ⌥ held. */
  readonly altKey?: boolean;
}

const UNKNOWN: DiagramAvailability = { available: false, diagnostics: [diagnostic('invalid-command', '', 'The command does not exist.')] };
const READY: DiagramAvailability = { available: true, diagnostics: [] };

function blocked(message: string): DiagramAvailability {
  return { available: false, diagnostics: [diagnostic('invalid-command', '', message)] };
}

function normalizeKey(key: string): string {
  if (key === ' ') {
    return 'Space';
  }
  if (key === '®') {
    return 'R';
  }
  return key.length === 1 ? key.toUpperCase() : key;
}

/** Normal form of a shortcut: `Mod+Alt+Shift+Key`, letters upper case. */
export function normalizeDiagramShortcut(shortcut: string): string {
  if (shortcut.trim() === '') {
    return 'Space';
  }
  const parts = shortcut.split('+').map((part) => part.trim());
  const key = parts.pop() ?? '';
  const flags = new Set(parts.map((part) => part.toLowerCase()));
  const mod = flags.has('mod') || flags.has('ctrl') || flags.has('cmd') || flags.has('meta');
  return [mod ? 'Mod' : '', flags.has('alt') ? 'Alt' : '', flags.has('shift') ? 'Shift' : '', normalizeKey(key === '' ? '+' : key)].filter(Boolean).join('+');
}

/** The shortcut a key press makes. */
export function diagramShortcutOf(input: DiagramKeyInput): string {
  const mod = !!(input.ctrlKey || input.metaKey);
  const symbol = input.key.length === 1 && !/[a-z0-9]/i.test(input.key);
  return [mod ? 'Mod' : '', input.altKey ? 'Alt' : '', input.shiftKey && !symbol ? 'Shift' : '', normalizeKey(input.key)].filter(Boolean).join('+');
}

function selection(context: DiagramCommandContext): readonly string[] {
  return context.session.state.selectedIds;
}

function edit(id: string, label: string, command: DiagramEditCommand, shortcuts?: readonly string[]): DiagramCommandDefinition {
  return {
    id,
    label,
    shortcuts,
    availability: (context) => context.editor.availability(command, selection(context)),
    run: (context) => {
      const result = context.editor.edit(command, selection(context));
      if (result.createdIds.length > 0) {
        context.session.select(result.createdIds);
      }
      return result;
    },
  };
}

function tool(id: 'select' | 'pan' | 'connect', label: string, shortcuts: readonly string[]): DiagramCommandDefinition {
  return {
    id,
    label,
    shortcuts,
    availability: (context) => (id === 'connect' && context.editor.editing.readOnly ? blocked('The diagram is read-only.') : READY),
    pressed: (context) => context.session.state.tool === id && !context.session.state.drawing,
    run: (context) => {
      context.connections?.cancel();
      context.session.setTool(id === 'connect' && context.session.state.tool === 'connect' ? 'select' : id);
    },
  };
}

let historyCounter = 0;

function history(direction: 'undo' | 'redo', label: string, shortcuts: readonly string[]): DiagramCommandDefinition {
  return {
    id: direction,
    label,
    shortcuts,
    availability: (context) => {
      if (context.editor.editing.readOnly) {
        return blocked('The diagram is read-only.');
      }
      const store = context.editor.store;
      return (direction === 'undo' ? store.canUndo : store.canRedo) ? READY : blocked(direction === 'undo' ? 'Nothing to undo.' : 'Nothing to redo.');
    },
    run: (context) => {
      historyCounter += 1;
      const id = `tx-diagram-${direction}-${historyCounter}-${Date.now().toString(36)}`;
      return direction === 'undo' ? context.editor.store.undo(id) : context.editor.store.redo(id);
    },
  };
}

function clipboard(id: 'copy' | 'cut' | 'paste', label: string): DiagramCommandDefinition {
  return {
    id,
    label,
    availability: (context) => {
      if (!context.clipboard) {
        return blocked('The canvas has no clipboard.');
      }
      if (id !== 'copy' && context.editor.editing.readOnly) {
        return blocked('The diagram is read-only.');
      }
      return id === 'paste' || selection(context).length > 0 ? READY : blocked('Nothing is selected.');
    },
    run: (context) => context.clipboard?.[id](),
  };
}

function view(id: string, label: string, shortcuts: readonly string[], run: (session: DiagramSession) => unknown, needsSelection = false): DiagramCommandDefinition {
  return {
    id,
    label,
    shortcuts,
    availability: (context) => (needsSelection && selection(context).length === 0 ? blocked('Nothing is selected.') : READY),
    run: (context) => run(context.session),
  };
}

/** The built-in commands: history, editing, arrangement, view, tools, clipboard and nudges. */
export function createDiagramCommands(): DiagramCommandDefinition[] {
  const nudges = (['left', 'right', 'up', 'down'] as const).flatMap((direction) => {
    const key = `Arrow${direction[0].toUpperCase()}${direction.slice(1)}`;
    const vector = (step: number) => ({ x: direction === 'left' ? -step : direction === 'right' ? step : 0, y: direction === 'up' ? -step : direction === 'down' ? step : 0 });
    return [
      edit(`nudge-${direction}`, `Nudge ${direction}`, { kind: 'move', delta: vector(1) }, [`Alt+${key}`]),
      edit(`nudge-${direction}-10`, `Nudge ${direction} by 10`, { kind: 'move', delta: vector(10) }, [`Alt+Shift+${key}`]),
    ];
  });
  return [
    history('undo', 'Undo', ['Mod+Z']),
    history('redo', 'Redo', ['Mod+Shift+Z', 'Mod+Y']),
    edit('delete', 'Delete', { kind: 'delete' }, ['Delete', 'Backspace']),
    edit('duplicate', 'Duplicate', { kind: 'duplicate' }, ['Mod+D']),
    edit('rotate', 'Rotate', { kind: 'rotate', degrees: 15 }, ['Alt+R']),
    edit('rotate-back', 'Rotate back', { kind: 'rotate', degrees: -15 }, ['Alt+Shift+R']),
    edit('front', 'Bring to front', { kind: 'order', direction: 'front' }, ['Mod+}']),
    edit('back', 'Send to back', { kind: 'order', direction: 'back' }, ['Mod+{']),
    edit('forward', 'Bring forward', { kind: 'order', direction: 'forward' }, ['Mod+]']),
    edit('backward', 'Send backward', { kind: 'order', direction: 'backward' }, ['Mod+[']),
    edit('align-left', 'Align left', { kind: 'align', axis: 'x', edge: 'start' }),
    edit('align-x', 'Align centres horizontally', { kind: 'align', axis: 'x', edge: 'center' }),
    edit('align-right', 'Align right', { kind: 'align', axis: 'x', edge: 'end' }),
    edit('align-top', 'Align top', { kind: 'align', axis: 'y', edge: 'start' }),
    edit('align-y', 'Align centres vertically', { kind: 'align', axis: 'y', edge: 'center' }),
    edit('align-bottom', 'Align bottom', { kind: 'align', axis: 'y', edge: 'end' }),
    edit('distribute-x', 'Distribute horizontally', { kind: 'distribute', axis: 'x' }),
    edit('distribute-y', 'Distribute vertically', { kind: 'distribute', axis: 'y' }),
    view('fit', 'Fit the diagram', ['Home'], (session) => session.fit()),
    view('fit-selection', 'Fit the selection', ['End'], (session) => session.fit(session.state.selectedIds), true),
    view('zoom-in', 'Zoom in', ['+', '='], (session) => session.zoomBy(1)),
    view('zoom-out', 'Zoom out', ['-', '_'], (session) => session.zoomBy(-1)),
    view('select-all', 'Select all', ['Mod+A'], (session) => session.selectAll()),
    tool('select', 'Select', ['V']),
    tool('pan', 'Pan', ['H']),
    tool('connect', 'Connect', ['C']),
    clipboard('copy', 'Copy'),
    clipboard('cut', 'Cut'),
    clipboard('paste', 'Paste'),
    ...nudges,
  ];
}

/**
 * The commands of a canvas: built-ins and your own, their state for buttons and menus, and their shortcuts.
 * Registering an id that exists needs `replace`; unregistering restores the command it replaced.
 */
export class DiagramCommandRegistry {
  private readonly stacks = new Map<string, DiagramCommandDefinition[]>();
  private overrides: ReadonlyMap<string, readonly string[] | null> | null = null;

  constructor(private readonly context: () => DiagramCommandContext | null) {}

  /** Adds a command; returns the function that removes it. */
  register(definition: DiagramCommandDefinition, replace = false): () => void {
    const stack = this.stacks.get(definition.id) ?? [];
    if (stack.length > 0 && !replace) {
      throw new Error(`A diagram command "${definition.id}" exists; pass replace to override it.`);
    }
    stack.push(definition);
    this.stacks.set(definition.id, stack);
    return () => {
      const current = this.stacks.get(definition.id) ?? [];
      const index = current.lastIndexOf(definition);
      if (index >= 0) {
        current.splice(index, 1);
      }
      if (current.length === 0) {
        this.stacks.delete(definition.id);
      }
    };
  }

  /** Replaces the shortcuts of some commands: a list replaces them, `null` or `[]` turns them off. */
  configureShortcuts(overrides: ReadonlyMap<string, readonly string[] | null> | null): void {
    this.overrides = overrides;
  }

  /** Whether a command exists. */
  has(id: string): boolean {
    return this.stacks.has(id);
  }

  /** Ids of every command. */
  ids(): string[] {
    return [...this.stacks.keys()];
  }

  /** The state of a command for a button or a menu entry. */
  state(id: string): DiagramCommandState {
    const definition = this.definition(id);
    const context = this.context();
    const availability = !definition ? UNKNOWN : !context ? blocked('The diagram is not ready.') : (definition.availability?.(context) ?? READY);
    const reason: DiagramDiagnostic | undefined = availability.diagnostics[0];
    return {
      id,
      label: definition?.label ?? id,
      shortcuts: definition ? this.shortcuts(definition) : [],
      available: availability.available,
      reason: availability.available ? null : (reason?.message ?? null),
      pressed: definition?.pressed && context ? definition.pressed(context) : null,
    };
  }

  /** Runs a command when it is available; returns whether it ran. */
  execute(id: string): boolean {
    const definition = this.definition(id);
    const context = this.context();
    if (!definition || !context || !(definition.availability?.(context) ?? READY).available) {
      return false;
    }
    definition.run(context);
    return true;
  }

  /** The command a key press runs, or `null`. */
  match(input: DiagramKeyInput): string | null {
    const pressed = diagramShortcutOf(input);
    for (const [id] of this.stacks) {
      const definition = this.definition(id) as DiagramCommandDefinition;
      if (this.shortcuts(definition).some((shortcut) => normalizeDiagramShortcut(shortcut) === pressed)) {
        return id;
      }
    }
    return null;
  }

  /** Runs the command of a key press; returns whether a command took the key (even if it could not run now). */
  runShortcut(input: DiagramKeyInput): boolean {
    const id = this.match(input);
    if (!id) {
      return false;
    }
    this.execute(id);
    return true;
  }

  private definition(id: string): DiagramCommandDefinition | undefined {
    const stack = this.stacks.get(id);
    return stack?.[stack.length - 1];
  }

  private shortcuts(definition: DiagramCommandDefinition): readonly string[] {
    if (this.overrides?.has(definition.id)) {
      return this.overrides.get(definition.id) ?? [];
    }
    return definition.shortcuts ?? [];
  }
}
