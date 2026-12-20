import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxDiagramField } from './diagram-field.directive';
import { TxDiagramNodeComponent } from './diagram-node-component.directive';
import { TX_DIAGRAM_NODE } from './diagram-node-context';
import { TxDiagramNodeContent, TxDiagramNodeFooter, TxDiagramNodeHeader } from './diagram-node-content.component';
import { TxDiagramNodeTemplate } from './diagram-node-template.directive';
import { TxDiagram } from './diagram.component';
import { TxDiagramViewport } from './diagram-viewport.component';

@Component({
  selector: 'test-task-card',
  template: `<span class="task">{{ node.node().id }} {{ node.selected() }} {{ node.zoom() }}</span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TaskCard {
  readonly node = inject(TX_DIAGRAM_NODE);
}

@Component({
  selector: 'test-any-card',
  template: `<span class="any">{{ node.node().id }}</span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AnyCard {
  readonly node = inject(TX_DIAGRAM_NODE);
}

const MODEL: DiagramModelInput = {
  nodes: [
    { id: 'task', type: 'task', bounds: { x: 0, y: 0, width: 200, height: 100 } },
    { id: 'form', type: 'form', bounds: { x: 300, y: 0, width: 200, height: 100 }, data: { title: 'Draft' } },
    { id: 'other', type: 'other', bounds: { x: 600, y: 0, width: 100, height: 100 } },
  ],
};

@Component({
  imports: [TxDiagram, TxDiagramViewport, TxDiagramNodeTemplate, TxDiagramNodeComponent, TxDiagramField, TxDiagramNodeContent, TxDiagramNodeHeader, TxDiagramNodeFooter],
  template: `
    <tx-diagram [value]="model">
      <ng-container [txDiagramNodeComponent]="taskCard" nodeType="task" />
      @if (fallback()) {
        <ng-container [txDiagramNodeComponent]="anyCard" />
      }
      <ng-template txDiagramNode="task"><span class="task-template">template</span></ng-template>
      <ng-template txDiagramNode="form" let-node>
        <tx-diagram-node-content align="start">
          <strong txDiagramNodeHeader>Form</strong>
          <input class="title" aria-label="Title" txDiagramField="title" [readonly]="locked()" />
          <textarea class="notes" aria-label="Notes" txDiagramField="notes"></textarea>
          <small txDiagramNodeFooter>{{ node.id }}</small>
        </tx-diagram-node-content>
      </ng-template>
      <tx-diagram-viewport style="width: 800px; height: 300px" />
    </tx-diagram>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly diagram = viewChild.required(TxDiagram);
  readonly model = MODEL;
  readonly taskCard = TaskCard;
  readonly anyCard = AnyCard;
  readonly fallback = signal(false);
  readonly locked = signal(false);
}

function render() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  return { fixture, host: fixture.componentInstance, query: (selector: string) => element.querySelector(selector) as HTMLElement | null };
}

const type = (element: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  element.dispatchEvent(new Event('focus'));
  element.value = value;
  element.dispatchEvent(new Event('input'));
};

describe('diagram node parts', () => {
  it('renders a registered component before a template and a fallback component for other types', () => {
    const { fixture, host, query } = render();
    expect(query('[data-node-id="task"] .task')?.textContent).toBe('task false 1');
    expect(query('.task-template')).toBeNull();
    expect(query('[data-node-id="task"]')?.getAttribute('data-templated')).toBe('true');
    expect(query('[data-node-id="other"] .any')).toBeNull();
    host.fallback.set(true);
    fixture.detectChanges();
    expect(query('[data-node-id="other"] .any')?.textContent).toBe('other');
    expect(query('[data-node-id="form"] .any')).toBeNull();
    host.diagram().session()?.select(['task']);
    fixture.detectChanges();
    expect(query('[data-node-id="task"] .task')?.textContent).toBe('task true 1');
  });

  it('lays out node content in regions', () => {
    const { query } = render();
    const card = query('tx-diagram-node-content') as HTMLElement;
    expect(card.getAttribute('data-align')).toBe('start');
    expect(card.querySelector('.tx-diagram-node-content-header strong')?.textContent).toBe('Form');
    expect(card.querySelector('.tx-diagram-node-content-footer small')?.textContent).toBe('form');
  });

  it('saves a field on blur or Enter as one undo step and restores it on Escape', () => {
    const { fixture, host, query } = render();
    const store = host.diagram().activeStore();
    const title = query('.title') as HTMLInputElement;
    expect(title.value).toBe('Draft');
    type(title, 'Review');
    fixture.detectChanges();
    expect(store?.getRecord('nodes', 'form')?.data?.['title']).toBe('Draft');
    title.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(store?.getRecord('nodes', 'form')?.data?.['title']).toBe('Review');
    expect(store?.historySize).toBe(1);
    title.dispatchEvent(new Event('focus'));
    title.dispatchEvent(new Event('blur'));
    expect(store?.historySize).toBe(1);
    type(title, 'Wrong');
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(title.value).toBe('Review');
    expect(store?.historySize).toBe(1);
    type(title, 'Done');
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    title.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(store?.getRecord('nodes', 'form')?.data?.['title']).toBe('Done');
    type(title, 'Typing');
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true }));
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    const notes = query('.notes') as HTMLTextAreaElement;
    expect(notes.value).toBe('');
    type(notes, 'Line');
    notes.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    notes.dispatchEvent(new Event('blur'));
    expect(store?.getRecord('nodes', 'form')?.data?.['notes']).toBe('Line');
    host.locked.set(true);
    fixture.detectChanges();
    expect(title.readOnly).toBe(true);
    type(title, 'Locked');
    title.dispatchEvent(new Event('blur'));
    expect(store?.getRecord('nodes', 'form')?.data?.['title']).toBe('Done');
    title.dispatchEvent(new Event('pointerdown'));
  });
});
