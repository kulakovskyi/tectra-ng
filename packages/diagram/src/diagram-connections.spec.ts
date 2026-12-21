import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { DiagramConnectionOptions, DiagramConnectorType, DiagramModelInput, DiagramSceneSettings } from '@tectra-ng/diagram/model';
import { TxDiagram } from './diagram.component';
import { TxDiagramNodePorts, TxDiagramPort } from './diagram-ports.directive';
import { TxDiagramViewport } from './diagram-viewport.component';

const MODEL: DiagramModelInput = {
  nodes: [
    { id: 'a', type: 'task', bounds: { x: 0, y: 0, width: 100, height: 60 }, data: { title: 'Start' }, ports: [{ id: 'a-out', position: { x: 1, y: 0.5 }, mode: 'dynamic', data: { title: 'Out' } }] },
    { id: 'b', type: 'step', bounds: { x: 300, y: 0, width: 100, height: 60 }, ports: [{ id: 'b-in', position: { x: 0, y: 0.5 }, mode: 'dynamic' }] },
    { id: 'c', type: 'task', bounds: { x: 300, y: 200, width: 100, height: 60 } },
  ],
  connectors: [
    { id: 'poly', type: 'polyline', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'c' }, waypoints: [{ x: 150, y: 230 }] },
    { id: 'ortho', type: 'orthogonal', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'c' }, waypoints: [] },
    { id: 'curve', type: 'bezier', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'b' } },
  ],
};

@Component({
  imports: [TxDiagram, TxDiagramViewport, TxDiagramNodePorts, TxDiagramPort],
  template: `
    <tx-diagram [value]="model" [connectionOptions]="options()" [sceneOptions]="settings()" [(connectionType)]="type">
      @if (custom()) {
        <ng-template txDiagramNodePorts="step" let-node let-active="active">
          <button type="button" class="custom-port" style="position: absolute; left: 0; top: 20px; width: 10px; height: 10px" txDiagramPort="b-in" [attr.data-active]="active"></button>
        </ng-template>
      }
      <tx-diagram-viewport style="width: 800px; height: 400px" />
    </tx-diagram>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly diagram = viewChild.required(TxDiagram);
  readonly viewport = viewChild.required(TxDiagramViewport);
  readonly model = MODEL;
  readonly options = signal<DiagramConnectionOptions>({});
  readonly custom = signal(false);
  readonly settings = signal<DiagramSceneSettings>({});
  type: DiagramConnectorType = 'polyline';
}

function render() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const host = fixture.componentInstance;
  host.diagram().session()?.resize(800, 400);
  fixture.detectChanges();
  return { fixture, host, element, all: (selector: string) => [...element.querySelectorAll<HTMLElement>(selector)] };
}

const key = (name: string) => new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });

describe('diagram connection UI', () => {
  it('names every handle kind of a selected connector', () => {
    const { fixture, host, all } = render();
    const labels = () => all('.tx-diagram-connector-handle').map((handle) => `${handle.dataset['handle']}=${handle.getAttribute('aria-label')}`);
    host.diagram().session()?.select(['poly']);
    fixture.detectChanges();
    expect(labels()).toEqual(['source=Move the source end', 'target=Move the target end', 'waypoint=Bend 1', 'insert=Add a bend', 'insert=Add a bend']);
    host.diagram().session()?.select(['ortho']);
    fixture.detectChanges();
    expect(labels().some((label) => label.startsWith('segment=Move segment'))).toBe(true);
    expect(all('.tx-diagram-connector-handle[data-axis]').length).toBeGreaterThan(0);
    host.diagram().session()?.select(['curve']);
    fixture.detectChanges();
    expect(labels().slice(2)).toEqual(['control1=First curve control', 'control2=Second curve control']);
    expect(all('.tx-diagram-tangents line')).toHaveLength(2);
    host.diagram().session()?.select(['curve', 'poly']);
    fixture.detectChanges();
    expect(all('.tx-diagram-connector-handle')).toHaveLength(0);
  });

  it('draws the preview over the connector it replaces', () => {
    const { fixture, host, all } = render();
    const connections = host.diagram().connections();
    connections?.begin({ kind: 'reconnect', id: 'poly', end: 'target' });
    connections?.update({ kind: 'point', point: { x: 500, y: 300 } });
    fixture.detectChanges();
    const preview = all('.tx-diagram-connector--preview')[0];
    expect(preview.getAttribute('data-valid')).toBe('false');
    expect(preview.getAttribute('aria-hidden')).toBe('true');
    expect(preview.getAttribute('role')).toBeNull();
    expect(all('[data-connector-id="poly"]')[0].hasAttribute('data-replaced')).toBe(true);
    expect(all('tx-diagram-viewport')[0].hasAttribute('data-connecting')).toBe(true);
    connections?.update({ kind: 'node', nodeId: 'b' });
    fixture.detectChanges();
    expect(all('.tx-diagram-connector--preview')[0].getAttribute('data-valid')).toBe('true');
    connections?.cancel();
    fixture.detectChanges();
    expect(all('.tx-diagram-connector--preview')).toHaveLength(0);
  });

  it('shows port buttons of the focused node while connecting', () => {
    const { fixture, host, all } = render();
    const session = host.diagram().session();
    session?.focus('a');
    fixture.detectChanges();
    expect(all('.tx-diagram-port-button')).toHaveLength(0);
    session?.setTool('connect');
    fixture.detectChanges();
    const button = all('.tx-diagram-port-button')[0];
    expect(button.getAttribute('aria-label')).toBe('Connect port Out on Start');
    button.dispatchEvent(key('x'));
    button.dispatchEvent(key('Enter'));
    expect(host.diagram().connections()?.active?.kind).toBe('create');
    session?.focus('b');
    fixture.detectChanges();
    expect(all('.tx-diagram-port-button')[0].getAttribute('aria-label')).toBe('Connect port b-in on b');
    all('.tx-diagram-port-button')[0].dispatchEvent(key(' '));
    expect(host.diagram().activeStore()?.getRecord('connectors', 'a-b')).toBeDefined();
    all('.tx-diagram-port-button')[0].dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
    expect(host.diagram().connections()?.active?.kind).toBe('create');
    host.type = 'bezier';
    fixture.detectChanges();
    expect(host.diagram().connections()?.active).toBeNull();
  });

  it('uses custom port controls that measure their anchor', () => {
    const { fixture, host, all } = render();
    host.custom.set(true);
    fixture.detectChanges();
    TestBed.tick();
    const control = all('.custom-port')[0];
    expect(control.getAttribute('aria-label')).toBe('Connect port b-in on b');
    expect(control.classList).toContain('tx-diagram-port-control');
    expect(all('[data-node-id="b"] .tx-diagram-port')).toHaveLength(0);
    control.dispatchEvent(key('Enter'));
    expect(host.diagram().connections()?.active).toMatchObject({ kind: 'create', source: { nodeId: 'b', portId: 'b-in' } });
    control.dispatchEvent(key('Tab'));
    control.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
    expect(host.diagram().connections()?.getSnapshot().status).toBe('committed');
    host.diagram().session()?.focus('b');
    host.diagram().session()?.setTool('connect');
    fixture.detectChanges();
    expect(all('.tx-diagram-port-button')).toHaveLength(0);
    expect(control.getAttribute('data-active')).toBe('true');
    host.custom.set(false);
    fixture.detectChanges();
    expect(all('[data-node-id="b"] .tx-diagram-port')).toHaveLength(1);
  });

  it('applies new rules to the controller', () => {
    const { host } = render();
    host.options.set({ allowSelfLoops: false });
    TestBed.tick();
    expect(host.diagram().connections()?.rules.allowSelfLoops).toBe(false);
  });

  it('applies scene options and settles deferred routes after rendering', async () => {
    const { fixture, host } = render();
    expect(host.diagram().scene()?.connectors.get('ortho')?.routing?.status).toBe('settled');
    host.settings.set({ routing: { enabled: false } });
    fixture.detectChanges();
    expect(host.diagram().scene()?.connectors.get('ortho')?.routing).toBeNull();
    host.settings.set({ routing: { deferred: true } });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.diagram().sceneCache()?.routingPending).toBe(false);
    expect(host.diagram().scene()?.connectors.get('ortho')?.routing?.status).toBe('settled');
  });
});
