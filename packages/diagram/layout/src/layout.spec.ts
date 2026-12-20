import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { executeDiagramLayout, forceDiagramLayout, layeredDiagramLayout, radialDiagramLayout, treeDiagramLayout, type DiagramLayoutExecutor, type DiagramLayoutOptions, type DiagramLayoutProvider, type DiagramLayoutResult, type DiagramLayoutState } from '@tectra-ng/diagram/layout-engine';
import { TestBed } from '@angular/core/testing';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxDiagramLayoutSettings } from './layout-settings.component';
import { TxDiagramLayout } from './layout.directive';

const MODEL: DiagramModelInput = {
  nodes: ['a', 'b', 'c'].map((id) => ({ id, type: 'rectangle', bounds: { x: 0, y: 0, width: 100, height: 40 } })),
  connectors: [
    { id: 'ab', type: 'straight', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'b' } },
    { id: 'bc', type: 'straight', source: { kind: 'node', nodeId: 'b' }, target: { kind: 'node', nodeId: 'c' } },
  ],
};

@Component({
  imports: [TxDiagram, TxDiagramViewport, TxDiagramLayout, TxDiagramLayoutSettings],
  template: `
    @if (shown()) {
      <tx-diagram [value]="model" [txDiagramLayout]="options()" [provider]="provider()" [executor]="executor()" #layout="txDiagramLayout">
        <tx-diagram-viewport style="width: 800px; height: 400px" />
      </tx-diagram>
      <tx-diagram-layout-settings [for]="layout" [(options)]="settingsOptions" [(provider)]="provider" [delegateRun]="delegate()" (runRequested)="requested = requested + 1" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly layout = viewChild(TxDiagramLayout);
  readonly diagram = viewChild(TxDiagram);
  readonly settings = viewChild(TxDiagramLayoutSettings);
  readonly model = MODEL;
  readonly shown = signal(true);
  readonly options = signal<DiagramLayoutOptions | ''>({});
  readonly settingsOptions = signal<DiagramLayoutOptions>({});
  readonly provider = signal<DiagramLayoutProvider>(layeredDiagramLayout);
  readonly executor = signal<DiagramLayoutExecutor>(executeDiagramLayout);
  readonly delegate = signal(false);
  requested = 0;
}

function render() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const host = fixture.componentInstance;
  const element = fixture.nativeElement as HTMLElement;
  return { fixture, host, element, layout: () => host.layout() as TxDiagramLayout, settings: () => host.settings() as TxDiagramLayoutSettings };
}

function held(): { executor: DiagramLayoutExecutor; release: () => void } {
  let release: () => void = () => undefined;
  return {
    executor: (provider, input, progress) => {
      const job = executeDiagramLayout(provider, input, progress);
      let stop: (reason: Error) => void = () => undefined;
      const result = new Promise<DiagramLayoutResult>((resolve, reject) => {
        stop = reject;
        release = () => void job.result.then(resolve, reject);
      });
      return {
        result,
        cancel: () => {
          job.result.catch(() => undefined);
          job.cancel();
          const error = new Error('cancelled');
          error.name = 'cancelled';
          stop(error);
        },
      };
    },
    release: () => release(),
  };
}

describe('layout directive', () => {
  it('runs a layout as one undo step and exposes its state', async () => {
    const { fixture, host, layout } = render();
    expect(layout().state().status).toBe('idle');
    const state = (await layout().run()) as DiagramLayoutState;
    expect(state.status).toBe('committed');
    expect(layout().state().status).toBe('committed');
    expect(layout().running()).toBe(false);
    const store = host.diagram()?.activeStore();
    expect(store?.getRecord('nodes', 'b')?.bounds.y).toBe(104);
    host.options.set('');
    fixture.detectChanges();
    expect((await layout().run())?.status).toBe('noop');
  });

  it('cancels a running layout on request and when its options change', async () => {
    const { fixture, host, layout } = render();
    const slow = held();
    host.executor.set(slow.executor);
    fixture.detectChanges();
    const first = layout().run();
    expect(layout().running()).toBe(true);
    layout().cancel();
    expect((await first)?.status).toBe('cancelled');
    const second = layout().run();
    host.options.set({ direction: 'right' });
    fixture.detectChanges();
    const settled = (await second) as DiagramLayoutState;
    expect(settled.status).toBe('cancelled');
    expect(settled.diagnostics[0].code).toBe('stale');
    const third = layout().run();
    host.shown.set(false);
    fixture.detectChanges();
    expect((await third)?.status).toBe('cancelled');
  });
});

describe('layout settings', () => {
  it('edits the options, switches providers and shows the status', async () => {
    const { fixture, host, element, settings } = render();
    expect(element.querySelectorAll('tx-select').length).toBe(2);
    settings().patch({ direction: 'right', rankGap: 40, nodeGap: undefined });
    expect(host.settingsOptions()).toEqual({ direction: 'right', rankGap: 40 });
    settings().patch({ incremental: true });
    settings().pick('force');
    expect(host.provider()).toBe(forceDiagramLayout);
    expect(host.settingsOptions()).toEqual({ incremental: true });
    fixture.detectChanges();
    expect(element.querySelectorAll('tx-select').length).toBe(1);
    expect(settings().ranked()).toBe(false);
    settings().pick('radial');
    expect(host.provider()).toBe(radialDiagramLayout);
    expect(settings().ranked()).toBe(false);
    settings().patch({ direction: 'left', rankGap: 10 });
    settings().pick('tree');
    expect(host.provider()).toBe(treeDiagramLayout);
    expect(host.settingsOptions()).toEqual({ incremental: true, direction: 'left', rankGap: 10 });
    settings().pick('nothing');
    expect(host.provider()).toBe(treeDiagramLayout);
    expect(settings().providerOptions().map((option) => option.label)).toEqual(['Layered', 'Tree', 'Mind map', 'Radial', 'Force']);
    expect(settings().directionOptions().map((option) => option.label)).toEqual(['Down', 'Up', 'Right', 'Left']);
    expect(settings().status()).toBe('');
    host.provider.set({ ...layeredDiagramLayout, id: 'custom', capabilities: { ...layeredDiagramLayout.capabilities, incremental: false } });
    fixture.detectChanges();
    expect(settings().providerOptions()[0].label).toBe('Layered');
  });

  it('runs, delegates the run and describes every state', async () => {
    const { fixture, host, element, settings, layout } = render();
    const slow = held();
    host.executor.set(slow.executor);
    fixture.detectChanges();
    const run = element.querySelector<HTMLButtonElement>('.tx-diagram-layout-settings-actions button') as HTMLButtonElement;
    run.click();
    fixture.detectChanges();
    expect(settings().status()).toBe('Arranging…');
    expect(settings().running()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(settings().status()).toMatch(/Arranging… \d+%/);
    slow.release();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(settings().status()).toBe('Arranged. Undo puts everything back.');
    const again = layout().run();
    slow.release();
    await again;
    expect(settings().status()).toBe('Everything is already in place.');
    const cancelled = layout().run();
    layout().cancel();
    await cancelled;
    expect(settings().status()).toBe('The layout was cancelled.');
    host.provider.set({ ...layeredDiagramLayout, create: (input) => (function* () { yield* []; return { version: 1 as const, requestId: input.requestId, positions: [], diagnostics: [] }; })() });
    fixture.detectChanges();
    const broken = layout().run();
    slow.release();
    await broken;
    expect(settings().status()).toContain('does not place');
    host.delegate.set(true);
    fixture.detectChanges();
    settings().run();
    expect(host.requested).toBe(1);
  });

  it('shows a fallback status for a cancelled state without diagnostics', () => {
    const fixture = TestBed.createComponent(TxDiagramLayoutSettings);
    const fake = { state: signal<DiagramLayoutState>({ status: 'cancelled', diagnostics: [] }), running: signal(false), run: () => undefined, cancel: () => undefined };
    fixture.componentRef.setInput('for', fake);
    fixture.detectChanges();
    expect(fixture.componentInstance.status()).toBe('The layout was cancelled.');
    fake.state.set({ status: 'pending', diagnostics: [] });
    expect(fixture.componentInstance.status()).toBe('Arranged. Undo puts everything back.');
    fake.state.set({ status: 'running', diagnostics: [], progress: { phase: 'ranks', completed: 0, total: 0 } });
    expect(fixture.componentInstance.status()).toBe('Arranging…');
    fixture.componentRef.setInput('for', undefined);
    fixture.componentInstance.run();
    expect(fixture.componentInstance.running()).toBe(false);
  });
});
