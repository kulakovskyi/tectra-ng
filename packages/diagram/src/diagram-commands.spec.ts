import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { DiagramCommandDefinition, DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxDiagram } from './diagram.component';
import { TxDiagramCommand } from './diagram-command.directive';
import { TxDiagramViewport } from './diagram-viewport.component';
import type { TxDiagramClipboardTransport } from './diagram.types';

const MODEL: DiagramModelInput = {
  nodes: [
    { id: 'a', type: 'rectangle', bounds: { x: 0, y: 0, width: 100, height: 60 } },
    { id: 'b', type: 'rectangle', bounds: { x: 300, y: 0, width: 100, height: 60 } },
  ],
  connectors: [{ id: 'ab', type: 'straight', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'b' } }],
};

@Component({
  imports: [TxDiagram, TxDiagramViewport, TxDiagramCommand, TxButton],
  template: `
    <tx-diagram #diagram [value]="model" [commands]="commands()" [commandShortcuts]="shortcuts()" [clipboardTransport]="transport()">
      <button type="button" class="undo" txDiagramCommand="undo">Undo</button>
      <button type="button" class="connect" txDiagramCommand="connect">Connect</button>
      <button type="button" class="stamp" txDiagramCommand="stamp">Stamp</button>
      <tx-diagram-viewport style="width: 600px; height: 300px" />
    </tx-diagram>
    <button txButton class="outside" label="Delete" txDiagramCommand="delete" [txDiagramCommandFor]="diagram" #remove="txDiagramCommand" [disabled]="!remove.available()"></button>
    <button type="button" class="orphan" txDiagramCommand="fit">Fit</button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly diagram = viewChild.required(TxDiagram);
  readonly viewport = viewChild.required(TxDiagramViewport);
  readonly model = MODEL;
  readonly stamped = signal(0);
  readonly commands = signal<readonly DiagramCommandDefinition[]>([{ id: 'stamp', label: 'Stamp', shortcuts: ['S'], run: () => this.stamped.update((value) => value + 1) }]);
  readonly shortcuts = signal<ReadonlyMap<string, readonly string[] | null> | null>(null);
  readonly transport = signal<TxDiagramClipboardTransport | null>(null);
}

function render() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const host = fixture.componentInstance;
  host.diagram().session()?.resize(600, 300);
  fixture.detectChanges();
  const one = (selector: string) => element.querySelector(selector) as HTMLButtonElement;
  return { fixture, host, element, one };
}

function clipboardEvent(type: string, text = '') {
  const store = new Map<string, string>([['text/plain', text]]);
  const event = new Event(type, { bubbles: true, cancelable: true }) as ClipboardEvent;
  Object.defineProperty(event, 'clipboardData', { value: { setData: (kind: string, value: string) => store.set(kind, value), getData: (kind: string) => store.get(kind) ?? '' } });
  return { event, store };
}

describe('diagram commands and clipboard', () => {
  it('binds command buttons to availability, reasons and pressed state', () => {
    const { fixture, host, one } = render();
    expect(one('.undo').disabled).toBe(true);
    expect(one('.undo').getAttribute('title')).toBe('Nothing to undo.');
    expect(one('.undo').getAttribute('aria-keyshortcuts')).toBe('Control+Z');
    expect(one('.connect').getAttribute('aria-pressed')).toBe('false');
    one('.connect').click();
    fixture.detectChanges();
    expect(one('.connect').getAttribute('aria-pressed')).toBe('true');
    expect(one('.outside').disabled).toBe(true);
    host.diagram().session()?.select(['a']);
    fixture.detectChanges();
    expect(one('.outside').disabled).toBe(false);
    one('.outside').click();
    fixture.detectChanges();
    expect(host.diagram().activeStore()?.getRecord('nodes', 'a')).toBeUndefined();
    expect(one('.undo').disabled).toBe(false);
    one('.undo').click();
    expect(host.diagram().activeStore()?.getRecord('nodes', 'a')).toBeDefined();
    one('.stamp').click();
    expect(host.stamped()).toBe(1);
    expect(one('.orphan').disabled).toBe(true);
    one('.orphan').click();
    const blocked = new MouseEvent('click', { cancelable: true });
    one('.orphan').dispatchEvent(blocked);
    expect(blocked.defaultPrevented).toBe(true);
  });

  it('runs custom commands from their shortcuts and remaps built-ins', () => {
    const { fixture, host, element } = render();
    const canvas = element.querySelector('tx-diagram-viewport') as HTMLElement;
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true, cancelable: true }));
    expect(host.stamped()).toBe(1);
    host.shortcuts.set(new Map([['stamp', ['Mod+K']]]));
    fixture.detectChanges();
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true }));
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
    expect(host.stamped()).toBe(2);
    host.commands.set([]);
    fixture.detectChanges();
    expect(host.diagram().commandRegistry()?.has('stamp')).toBe(false);
  });

  it('copies, cuts and pastes through native clipboard events', () => {
    const { fixture, host, element } = render();
    const canvas = element.querySelector('tx-diagram-viewport') as HTMLElement;
    const empty = clipboardEvent('copy');
    canvas.dispatchEvent(empty.event);
    expect(empty.event.defaultPrevented).toBe(false);
    host.diagram().session()?.select(['a', 'b']);
    fixture.detectChanges();
    const copy = clipboardEvent('copy');
    canvas.dispatchEvent(copy.event);
    expect(copy.event.defaultPrevented).toBe(true);
    const text = copy.store.get('text/plain') as string;
    expect(JSON.parse(text).connectors).toHaveLength(1);
    const paste = clipboardEvent('paste', text);
    canvas.dispatchEvent(paste.event);
    expect(host.diagram().interaction()?.selectedIds).toEqual(['a-copy', 'b-copy', 'ab-copy']);
    expect(host.diagram().activeStore()?.getRecord('nodes', 'a-copy')?.bounds).toMatchObject({ x: 24, y: 24 });
    const cut = clipboardEvent('cut');
    canvas.dispatchEvent(cut.event);
    expect(host.diagram().activeStore()?.getRecord('nodes', 'a-copy')).toBeUndefined();
    const junk = clipboardEvent('paste', 'hello');
    canvas.dispatchEvent(junk.event);
    expect(junk.event.defaultPrevented).toBe(false);
    const field = document.createElement('input');
    canvas.appendChild(field);
    const typed = clipboardEvent('paste', text);
    field.dispatchEvent(typed.event);
    expect(typed.event.defaultPrevented).toBe(false);
  });

  it('copies and pastes through a transport and keeps a failed cut', async () => {
    const { fixture, host } = render();
    let stored = '';
    let failing = false;
    host.transport.set({
      write: async (text) => {
        if (failing) {
          throw new Error('denied');
        }
        stored = text;
      },
      read: async () => stored,
    });
    fixture.detectChanges();
    const registry = host.diagram().commandRegistry();
    host.diagram().session()?.select(['a']);
    expect(await host.diagram().clipboard.copy()).toBe(true);
    expect(JSON.parse(stored).nodes[0].id).toBe('a');
    expect(await host.diagram().clipboard.paste()).toBe(true);
    expect(await host.diagram().clipboard.paste()).toBe(true);
    expect(host.diagram().activeStore()?.getRecord('nodes', 'a-copy-2')?.bounds).toMatchObject({ x: 48, y: 48 });
    failing = true;
    host.diagram().session()?.select(['b']);
    expect(await host.diagram().clipboard.cut()).toBe(false);
    expect(host.diagram().activeStore()?.getRecord('nodes', 'b')).toBeDefined();
    expect(await host.diagram().clipboard.copy()).toBe(true);
    failing = false;
    expect(await host.diagram().clipboard.cut()).toBe(true);
    expect(host.diagram().activeStore()?.getRecord('nodes', 'b')).toBeUndefined();
    host.diagram().session()?.select([]);
    expect(await host.diagram().clipboard.copy()).toBe(false);
    stored = 'not a diagram';
    expect(await host.diagram().clipboard.paste()).toBe(true);
    host.transport.set({ write: async () => undefined, read: async () => Promise.reject(new Error('denied')) });
    fixture.detectChanges();
    expect(await host.diagram().clipboard.paste()).toBe(true);
    expect(registry?.state('paste').available).toBe(true);
  });

  it('uses the system clipboard when there is no transport', async () => {
    const { host } = render();
    let stored = '';
    vi.stubGlobal('navigator', { clipboard: { writeText: async (text: string) => void (stored = text), readText: async () => stored } });
    host.diagram().session()?.select(['a']);
    expect(await host.diagram().clipboard.copy()).toBe(true);
    expect(stored).toContain('tectra.diagram.fragment');
    expect(await host.diagram().clipboard.paste()).toBe(true);
    vi.stubGlobal('navigator', {});
    expect(await host.diagram().clipboard.copy()).toBe(true);
    expect(await host.diagram().clipboard.paste()).toBe(true);
    vi.unstubAllGlobals();
  });
});
