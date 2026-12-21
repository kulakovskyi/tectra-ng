import { DestroyRef, Directive, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DiagramLayoutController, executeDiagramLayout, layeredDiagramLayout, type DiagramLayoutExecutor, type DiagramLayoutOptions, type DiagramLayoutProvider, type DiagramLayoutState } from '@tectra-ng/diagram/layout-engine';
import { TxDiagram } from '@tectra-ng/diagram';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { LAYOUT_ICON_DEFAULTS } from './layout.icons';

/** Runs automatic layouts on a `tx-diagram`: `<tx-diagram [txDiagramLayout]="options" #layout="txDiagramLayout">`. Nothing runs on its own. */
@Directive({
  selector: 'tx-diagram[txDiagramLayout]',
  exportAs: 'txDiagramLayout',
  providers: [provideTxIconDefaults(LAYOUT_ICON_DEFAULTS)],
})
export class TxDiagramLayout {
  readonly txDiagramLayout = input<DiagramLayoutOptions | ''>({});
  readonly provider = input<DiagramLayoutProvider>(layeredDiagramLayout);
  readonly executor = input<DiagramLayoutExecutor>(executeDiagramLayout);

  private readonly root = inject(TxDiagram);
  private readonly current = signal<DiagramLayoutState>({ status: 'idle', diagnostics: [] });
  readonly state = this.current.asReadonly();
  readonly running = computed(() => this.current().status === 'running');

  private readonly controller = computed(() => {
    const store = this.root.activeStore();
    const cache = this.root.sceneCache();
    const editor = this.root.editor();
    const executor = this.executor();
    return store && cache ? new DiagramLayoutController(store, () => cache.scene, executor, editor) : null;
  });

  constructor() {
    effect((onCleanup) => {
      const controller = this.controller();
      if (!controller) {
        return;
      }
      const stop = controller.subscribe((state) => this.current.set(state));
      onCleanup(() => {
        stop();
        controller.dispose();
      });
    });
    let first = true;
    effect(() => {
      this.txDiagramLayout();
      this.provider();
      if (first) {
        first = false;
        return;
      }
      untracked(() => this.controller()?.cancel('The layout options changed while it ran.', 'stale'));
    });
    inject(DestroyRef).onDestroy(() => untracked(() => this.controller()?.dispose()));
  }

  /** Runs the layout once with the current options; `undefined` before the diagram has a store. */
  run(): Promise<DiagramLayoutState> | undefined {
    const options = this.txDiagramLayout();
    return this.controller()?.start(options === '' ? {} : options, this.provider());
  }

  /** Stops a running layout. */
  cancel(): void {
    this.controller()?.cancel();
  }
}
