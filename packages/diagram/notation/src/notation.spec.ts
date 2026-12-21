import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgModel } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import { DiagramErEditor, createDiagramErModule, createDiagramErNotation } from '@tectra-ng/diagram/er';
import { type DiagramStore, createDiagramStore } from '@tectra-ng/diagram/model';
import { commitDiagramNotationEdit, freeDiagramNotationId } from './edit';
import { TxDiagramNotationInspector } from './notation-inspector.component';
import type { DiagramNotationDefinition } from './notation.types';

function schema(): DiagramStore {
  const created = createDiagramStore({ nodes: [] }, { notationModules: [createDiagramErModule()] });
  if (!created.ok) {
    throw new Error('store');
  }
  const editor = new DiagramErEditor(created.value);
  editor.addEntity({ id: 'users', name: 'users', x: 0, y: 0, fields: [{ id: 'id', name: 'id', key: 'primary' }, { id: 'bio', name: 'bio' }] });
  return created.value;
}

@Component({
  imports: [TxDiagram, TxDiagramViewport, TxDiagramNotationInspector],
  template: `
    <tx-diagram [store]="store" [editingOptions]="{ readOnly: readOnly() }">
      <tx-diagram-viewport style="width: 400px; height: 300px" />
      <tx-diagram-notation-inspector [notation]="notation()" [recordId]="recordId()" />
    </tx-diagram>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly store = schema();
  readonly notation = signal<DiagramNotationDefinition>(createDiagramErNotation());
  readonly recordId = signal<string | undefined>(undefined);
  readonly readOnly = signal(false);
  readonly inspector = viewChild.required(TxDiagramNotationInspector);
  readonly diagram = viewChild.required(TxDiagram);
}

@Component({
  imports: [TxDiagram, TxDiagramViewport],
  template: `
    <tx-diagram [value]="model">
      <tx-diagram-viewport style="width: 400px; height: 300px" />
    </tx-diagram>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Rows {
  readonly model = {
    nodes: [
      {
        id: 'table',
        type: 'rectangle',
        bounds: { x: 0, y: 0, width: 200, height: 160 },
        ports: [{ id: 'left', position: { x: 0, y: 0 } }],
        compartments: [
          { id: 'c1', title: 'users', subtitle: 'table', emphasis: true, rows: [{ id: 'r1', text: 'id', bold: true, leftPortId: 'left' }] },
          { id: 'c2', rows: [{ id: 'r2', text: 'name', italic: true, underline: true }] },
        ],
      },
    ],
  };
}

describe('compartments on the canvas', () => {
  it('draws headings, dividers and styled rows', () => {
    const fixture = TestBed.createComponent(Rows);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.tx-diagram-compartment-subtitle')?.textContent).toBe('table');
    expect(element.querySelectorAll('.tx-diagram-compartment-divider')).toHaveLength(1);
    expect(element.querySelector('[data-row-id="r2"]')?.className).toContain('tx-diagram-compartment-row--underline');
    expect(element.querySelector('[data-row-id="r1"]')?.className).toContain('tx-diagram-compartment-row--bold');
  });
});

describe('notation edits', () => {
  it('commits, reports rejections and finds free ids', () => {
    const created = createDiagramStore({ nodes: [{ id: 'a', type: 'rectangle', bounds: { x: 0, y: 0, width: 1, height: 1 } }] });
    if (!created.ok) {
      throw new Error('store');
    }
    const store = created.value;
    expect(commitDiagramNotationEdit(store, [])).toEqual({ status: 'noop' });
    expect(commitDiagramNotationEdit(store, [{ kind: 'update', collection: 'nodes', id: 'a', changes: { rotation: 0 } }])).toEqual({ status: 'noop' });
    expect(commitDiagramNotationEdit(store, [{ kind: 'remove', collection: 'nodes', id: 'ghost' }]).status).toBe('rejected');
    expect(commitDiagramNotationEdit(store, [{ kind: 'update', collection: 'nodes', id: 'a', changes: { rotation: 10 } }], ['a'])).toEqual({ status: 'committed', createdIds: ['a'] });
    const refusing = { ...store, transact: () => ({ status: 'rejected', transactionId: 'x', revision: 0, diagnostics: [] }) } as unknown as DiagramStore;
    expect(commitDiagramNotationEdit(refusing, [{ kind: 'remove', collection: 'nodes', id: 'a' }]).message).toBe('The change was rejected.');
    expect(freeDiagramNotationId((id) => ['x', 'x-2'].includes(id), 'x')).toBe('x-3');
    expect(freeDiagramNotationId(() => false, 'y')).toBe('y');
  });
});

describe('notation inspector', () => {
  it('shows the form of the selection, edits it and lists warnings', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.tx-diagram-notation-empty')?.textContent).toContain('Select an element');
    host.diagram().session()?.select(['users']);
    fixture.detectChanges();
    expect(element.querySelector('.tx-diagram-notation-title')?.textContent).toBe('Entity');
    expect(element.querySelectorAll('.tx-diagram-notation-item')).toHaveLength(2);
    expect(element.querySelector('.tx-diagram-notation-warnings')?.textContent).toContain('bio has no type');
    const name = element.querySelector<HTMLInputElement>('.tx-diagram-notation-fields > input') as HTMLInputElement;
    name.value = 'people';
    name.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(element.querySelector('[data-node-id="users"] .tx-diagram-compartment-title')?.textContent).toBe('people');
    const models = fixture.debugElement.queryAll(By.directive(NgModel)).map((debug) => debug.injector.get(NgModel));
    models[0].viewToModelUpdate('unique');
    models[1].viewToModelUpdate(true);
    fixture.detectChanges();
    const add = Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find((button) => button.textContent?.includes('Add field')) as HTMLButtonElement;
    add.click();
    fixture.detectChanges();
    expect(element.querySelectorAll('.tx-diagram-notation-item')).toHaveLength(3);
    element.querySelector<HTMLButtonElement>('[aria-label="Move bio down"]')?.click();
    element.querySelector<HTMLButtonElement>('[aria-label="Remove bio"]')?.click();
    fixture.detectChanges();
    expect(element.querySelectorAll('.tx-diagram-notation-item')).toHaveLength(2);
    const itemInput = element.querySelector<HTMLInputElement>('.tx-diagram-notation-item-fields input') as HTMLInputElement;
    itemInput.value = '';
    itemInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(host.inspector().message()).toBe('');
  });

  it('shows rejections, a fixed record, read-only fields and multiline text', () => {
    const fixture = TestBed.createComponent(Host);
    const host = fixture.componentInstance;
    const base = createDiagramErNotation();
    host.notation.set({
      ...base,
      add: undefined,
      remove: undefined,
      move: undefined,
      form: () => ({ title: 'Note', warnings: [], fields: [{ kind: 'text', key: 'body', label: 'Body', value: 'x', multiline: true }, { kind: 'list', key: 'rows', label: 'Rows', addLabel: 'Add', items: [{ id: 'r', label: 'r', fields: [] }] }] }),
      change: () => ({ status: 'rejected', message: 'Nope.' }),
    });
    host.recordId.set('users');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const body = element.querySelector<HTMLTextAreaElement>('textarea') as HTMLTextAreaElement;
    body.value = 'y';
    body.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(element.querySelector('.tx-diagram-notation-status')?.textContent).toBe('Nope.');
    host.inspector().add('rows');
    host.inspector().remove('rows', 'r');
    host.inspector().move('rows', 'r', 1);
    expect(host.inspector().message()).toBe('');
    host.readOnly.set(true);
    fixture.detectChanges();
    expect(host.inspector().readOnly()).toBe(true);
    host.recordId.set(undefined);
    fixture.detectChanges();
    host.inspector().change(['x'], 'y');
    expect(host.inspector().message()).toBe('');
  });
});
