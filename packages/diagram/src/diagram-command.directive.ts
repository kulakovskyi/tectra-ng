import { Directive, ElementRef, Renderer2, computed, effect, inject, input } from '@angular/core';
import type { DiagramCommandState } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxDiagram } from './diagram.component';
import { injectTokens } from '@tectra-ng/core/config';
import { DIAGRAM_THEME } from './diagram.theme';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { DIAGRAM_ICON_DEFAULTS } from './diagram.icons';

/**
 * Runs a diagram command from any button: `<button txDiagramCommand="undo">`. It tracks availability (a native
 * button is disabled, a `txButton` reads `available()` through `#undo="txDiagramCommand"`), shows the reason as a
 * title and the pressed state of tools.
 */
@Directive({
  selector: '[txDiagramCommand]',
  exportAs: 'txDiagramCommand',
  host: {
    class: 'tx-diagram-command',
    '[attr.aria-disabled]': '!available() || null',
    '[attr.aria-pressed]': 'state().pressed',
    '[attr.title]': 'state().reason',
    '[attr.aria-keyshortcuts]': 'shortcut()',
    '[attr.data-command]': 'commandId()',
    '(click)': 'run($event)',
  },
  providers: [provideTxIconDefaults(DIAGRAM_ICON_DEFAULTS)],
})
export class TxDiagramCommand {
  private readonly diagramTheme = injectTokens(DIAGRAM_THEME);

  private readonly parent = inject(TxDiagram, { optional: true });
  private readonly button = inject(TxButton, { self: true, optional: true });
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly renderer = inject(Renderer2);

  readonly commandId = input.required<string>({ alias: 'txDiagramCommand' });
  readonly txDiagramCommandFor = input<TxDiagram | undefined>(undefined);

  private readonly root = computed(() => this.txDiagramCommandFor() ?? this.parent);

  readonly state = computed<DiagramCommandState>(() => {
    const root = this.root();
    root?.interaction();
    root?.model();
    root?.connection();
    root?.editingOptions();
    root?.commands();
    root?.commandShortcuts();
    const registry = root?.commandRegistry();
    return registry?.state(this.commandId()) ?? { id: this.commandId(), label: this.commandId(), shortcuts: [], available: false, reason: null, pressed: null };
  });

  readonly available = computed(() => this.state().available);
  readonly shortcut = computed(() => this.state().shortcuts.map((value) => value.replace(/Mod/g, 'Control')).join(' ') || null);

  constructor() {
    effect(() => {
      const disabled = !this.available();
      if (!this.button && this.element instanceof HTMLButtonElement) {
        this.renderer.setProperty(this.element, 'disabled', disabled);
      }
    });
  }

  run(event: Event): void {
    if (!this.available()) {
      event.preventDefault();
      return;
    }
    this.root()?.commandRegistry()?.execute(this.commandId());
  }
}
