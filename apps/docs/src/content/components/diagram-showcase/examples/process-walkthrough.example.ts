import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import { DiagramBpmnEditor, createDiagramBpmnModule } from '@tectra-ng/diagram/bpmn';
import {
  DiagramEditor,
  DiagramSceneCache,
  type DiagramStore,
  DiagramSwimlanes,
  createDiagramStore,
} from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

function createProcess(): DiagramStore {
  const modules = [createDiagramBpmnModule()];
  const created = createDiagramStore({ nodes: [] }, { notationModules: modules });
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  const store = created.value;
  const page = store.getSnapshot().pages[0].id;
  const layer = store.getSnapshot().layers[0].id;
  const scene = new DiagramSceneCache(store, page);
  new DiagramSwimlanes(store, new DiagramEditor(store, () => scene.scene)).execute({
    kind: 'create',
    pool: {
      id: 'orders',
      pageId: page,
      layerId: layer,
      bounds: { x: 0, y: 0, width: 872, height: 480 },
      labels: [{ id: 'orders-label', text: 'Orders', position: { x: 0, y: 0 } }],
      pool: {
        orientation: 'horizontal',
        length: 840,
        lanes: [
          { id: 'intake', name: 'Order intake', size: 160 },
          { id: 'fulfillment', name: 'Fulfillment', size: 160 },
          { id: 'care', name: 'Customer care', size: 160 },
        ],
      },
    },
  });
  scene.dispose();
  const editor = new DiagramBpmnEditor(store);
  editor.add({
    id: 'received',
    parentId: 'intake',
    x: 100,
    y: 62,
    data: { kind: 'event', position: 'start', definition: 'message', name: 'Order received' },
  });
  editor.add({
    id: 'verify',
    parentId: 'intake',
    x: 190,
    y: 40,
    data: { kind: 'task', task: 'user', name: 'Verify order' },
  });
  editor.add({
    id: 'stock',
    parentId: 'intake',
    x: 360,
    y: 55,
    data: { kind: 'gateway', gateway: 'exclusive', name: 'In stock?' },
  });
  editor.add({
    id: 'ship',
    parentId: 'fulfillment',
    x: 480,
    y: 40,
    data: { kind: 'task', task: 'service', name: 'Ship order' },
  });
  editor.add({
    id: 'shipped',
    parentId: 'fulfillment',
    x: 680,
    y: 62,
    data: { kind: 'event', position: 'end', definition: 'none', name: 'Shipped' },
  });
  editor.add({
    id: 'contact',
    parentId: 'care',
    x: 320,
    y: 40,
    data: { kind: 'task', task: 'user', name: 'Contact customer' },
  });
  editor.add({
    id: 'resolved',
    parentId: 'care',
    x: 520,
    y: 62,
    data: { kind: 'event', position: 'end', definition: 'none', name: 'Resolved' },
  });
  editor.connect({
    id: 'f1',
    sourceId: 'received',
    targetId: 'verify',
    data: { kind: 'sequence' },
  });
  editor.connect({ id: 'f2', sourceId: 'verify', targetId: 'stock', data: { kind: 'sequence' } });
  editor.connect({
    id: 'f3',
    sourceId: 'stock',
    targetId: 'ship',
    data: { kind: 'sequence', condition: 'Available', default: true },
  });
  editor.connect({
    id: 'f4',
    sourceId: 'stock',
    targetId: 'contact',
    data: { kind: 'sequence', condition: 'Needs review' },
  });
  editor.connect({ id: 'f5', sourceId: 'ship', targetId: 'shipped', data: { kind: 'sequence' } });
  editor.connect({
    id: 'f6',
    sourceId: 'contact',
    targetId: 'resolved',
    data: { kind: 'sequence' },
  });
  const clean = createDiagramStore(store.getSnapshot(), { notationModules: modules });
  return clean.ok ? clean.value : store;
}

const SCENARIOS: Record<string, readonly string[]> = {
  available: ['received', 'verify', 'stock', 'ship', 'shipped'],
  review: ['received', 'verify', 'stock', 'contact', 'resolved'],
};
const NAMES: Record<string, string> = {
  received: 'Order received',
  verify: 'Verify order',
  stock: 'In stock?',
  ship: 'Ship order',
  shipped: 'Shipped',
  contact: 'Contact customer',
  resolved: 'Resolved',
};

@Component({
  selector: 'diagram-showcase-process-walkthrough-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton, TxSelectButton, FormsModule],
  template: `
    <tx-diagram #diagram [store]="store">
      <div class="layout">
        <div class="toolbar">
          <tx-select-button
            ariaLabel="Scenario"
            size="small"
            [options]="scenarios"
            [allowEmpty]="false"
            [ngModel]="scenario()"
            (ngModelChange)="choose($event)"
          />
          <button
            txButton
            size="small"
            [icon]="playing() ? 'pause' : 'play'"
            [label]="playing() ? 'Pause' : 'Play'"
            (click)="toggle()"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            label="Step"
            [disabled]="playing()"
            (click)="step()"
          ></button>
          <button
            txButton
            size="small"
            severity="secondary"
            label="Restart"
            (click)="restart()"
          ></button>
          <tx-select-button
            ariaLabel="Speed"
            size="small"
            [options]="speeds"
            [allowEmpty]="false"
            [ngModel]="speed()"
            (ngModelChange)="setSpeed($event)"
          />
        </div>
        <ol class="steps" aria-label="Steps">
          @for (id of path(); track id; let index = $index) {
            <li>
              <button
                txButton
                size="small"
                [variant]="index === position() ? undefined : 'outlined'"
                [severity]="index <= position() ? 'primary' : 'secondary'"
                [label]="index + 1 + ' · ' + names[id]"
                (click)="go(index)"
              ></button>
            </li>
          }
        </ol>
        <tx-diagram-viewport label="Order process walkthrough" autoFit class="canvas" />
        <p class="status" role="status">{{ status() }}</p>
      </div>
    </tx-diagram>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--tx-space-2);
    }
    .toolbar tx-select {
      width: 15rem;
    }
    .layout {
      display: grid;
      gap: var(--tx-space-3);
    }
    .steps {
      display: flex;
      flex-wrap: wrap;
      gap: var(--tx-space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .canvas {
      height: 36rem;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramShowcaseProcessWalkthroughExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private timer: ReturnType<typeof setInterval> | null = null;
  readonly store = createProcess();
  readonly names = NAMES;
  readonly scenarios = [
    { label: 'Stock available', value: 'available' },
    { label: 'Needs review', value: 'review' },
  ];
  readonly scenario = signal('available');
  readonly speeds = [
    { label: '1×', value: 1 },
    { label: '2×', value: 2 },
  ];
  readonly speed = signal(1);
  readonly position = signal(-1);
  readonly playing = signal(false);
  readonly path = computed(() => SCENARIOS[this.scenario()]);
  readonly status = computed(() => {
    const index = this.position();
    return index < 0
      ? 'Press Play or Step to start.'
      : `Step ${index + 1} of ${this.path().length}: ${NAMES[this.path()[index]]}`;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  choose(scenario: string): void {
    this.scenario.set(scenario);
    this.restart();
  }

  toggle(): void {
    if (this.playing()) {
      this.stop();
      return;
    }
    if (this.position() >= this.path().length - 1) {
      this.position.set(-1);
    }
    this.playing.set(true);
    this.step();
    this.timer = setInterval(() => this.step(), 900 / this.speed());
  }

  step(): void {
    const next = this.position() + 1;
    if (next >= this.path().length) {
      this.stop();
      return;
    }
    this.go(next);
  }

  go(index: number): void {
    this.position.set(index);
    const id = this.path()[index];
    const session = this.diagram().session();
    session?.select([id]);
    if (index === this.path().length - 1) {
      this.stop();
    }
  }

  setSpeed(speed: number): void {
    this.speed.set(speed);
    if (this.playing()) {
      this.stop();
      this.toggle();
    }
  }

  restart(): void {
    this.stop();
    this.position.set(-1);
    this.diagram().session()?.select([]);
  }

  private stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.playing.set(false);
  }
}
