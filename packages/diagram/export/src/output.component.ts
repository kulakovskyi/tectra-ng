import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { uniqueId } from '@tectra-ng/core/a11y';
import { TxDiagram, type TxDiagramViewport, injectDiagramTranslations } from '@tectra-ng/diagram';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelect } from '@tectra-ng/ui/select';
import { captureDiagramViewport } from './capture';
import type {
  DiagramExportAdapter,
  DiagramExportDiagnostic,
  DiagramExportOptions,
  DiagramExportResult,
  DiagramExportTheme,
  DiagramPreparedPrint,
  DiagramSvgDocument,
} from './export.types';
import {
  DIAGRAM_PAPER_A4,
  DIAGRAM_PAPER_LETTER,
  createDiagramPrintPlan,
  prepareDiagramPrintDocument,
} from './print';
import { renderDiagramRaster } from './raster';
import { exportDiagramSvg } from './svg';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { EXPORT_ICON_DEFAULTS } from './export.icons';
import { injectTokens } from '@tectra-ng/core/config';
import { EXPORT_THEME } from './export.theme';

/** Formats of `tx-diagram-output`. */
export type TxDiagramOutputFormat = 'svg' | 'png' | 'jpeg' | 'print';

/** What `tx-diagram-output` exports. */
export type TxDiagramOutputScope = 'page' | 'selection' | 'all';

/** A file `tx-diagram-output` produced. */
export interface TxDiagramOutputFile {
  /** File name with its extension. */
  readonly filename: string;
  /** The file. */
  readonly blob: Blob;
}

function safeName(name: string): string {
  return [...name]
    .filter((char) => char.charCodeAt(0) >= 32 && !'\\/:*?"<>|'.includes(char))
    .join('');
}

function toHex(color: string): string | null {
  const match = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/.exec(
    color,
  );
  if (!match) {
    return /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : null;
  }
  const alpha =
    match[4] === undefined
      ? 1
      : match[4].endsWith('%')
        ? Number.parseFloat(match[4]) / 100
        : Number(match[4]);
  const hex = (value: number) =>
    Math.round(Math.min(255, Math.max(0, value)))
      .toString(16)
      .padStart(2, '0');
  return `#${hex(Number(match[1]))}${hex(Number(match[2]))}${hex(Number(match[3]))}${alpha < 1 ? hex(alpha * 255) : ''}`;
}

/** Export panel of a diagram: SVG, PNG, JPEG or print of the page, the selection or every page, in the app colours, light or dark. */
@Component({
  selector: 'tx-diagram-output',
  imports: [FormsModule, TxButton, TxSelect],
  template: `
    @let t = texts();
    <div class="tx-diagram-output-grid">
      <label class="tx-diagram-output-label" [attr.for]="id + '-format'">{{
        t.diagramOutputFormat
      }}</label>
      <tx-select
        size="small"
        [inputId]="id + '-format'"
        [options]="formatOptions()"
        [disabled]="busy()"
        [(ngModel)]="format"
      />
      <label class="tx-diagram-output-label" [attr.for]="id + '-scope'">{{
        t.diagramOutputScope
      }}</label>
      <tx-select
        size="small"
        [inputId]="id + '-scope'"
        [options]="scopeOptions()"
        [disabled]="busy()"
        [(ngModel)]="scope"
      />
      <label class="tx-diagram-output-label" [attr.for]="id + '-scheme'">{{
        t.diagramOutputScheme
      }}</label>
      <tx-select
        size="small"
        [inputId]="id + '-scheme'"
        [options]="schemeOptions()"
        [disabled]="busy()"
        [ngModel]="colorScheme() ?? 'follow'"
        (ngModelChange)="colorScheme.set($event === 'follow' ? undefined : $event)"
      />
      @if (format() === 'print') {
        <label class="tx-diagram-output-label" [attr.for]="id + '-paper'">{{
          t.diagramOutputPaper
        }}</label>
        <tx-select
          size="small"
          [inputId]="id + '-paper'"
          [options]="paperOptions()"
          [disabled]="busy()"
          [(ngModel)]="paper"
        />
      } @else if (format() !== 'svg') {
        <label class="tx-diagram-output-label" [attr.for]="id + '-scale'">{{
          t.diagramOutputScale
        }}</label>
        <tx-select
          size="small"
          [inputId]="id + '-scale'"
          [options]="scaleOptions"
          [disabled]="busy()"
          [(ngModel)]="scale"
        />
      }
    </div>
    <div class="tx-diagram-output-actions">
      <button
        txButton
        size="small"
        [icon]="format() === 'print' ? 'print' : 'download'"
        [label]="format() === 'print' ? t.diagramOutputPrint : t.diagramOutputDownload"
        [loading]="busy()"
        [disabled]="!diagram()"
        (click)="run()"
      ></button>
      <button
        txButton
        size="small"
        severity="secondary"
        [label]="t.diagramOutputCancel"
        [disabled]="!busy()"
        (click)="cancel()"
      ></button>
    </div>
    <p class="tx-diagram-output-status" role="status" aria-live="polite">{{ status() }}</p>
  `,
  styleUrl: './output.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-output' },
  viewProviders: [provideTxIconDefaults(EXPORT_ICON_DEFAULTS)],
})
export class TxDiagramOutput {
  private readonly exportTheme = injectTokens(EXPORT_THEME);

  readonly for = input<TxDiagram | undefined>(undefined);
  readonly filename = input('diagram');
  readonly baseOptions = input<DiagramExportOptions>({});
  readonly source = input<'rendered' | 'detached'>('rendered');
  readonly adapters = input<Readonly<Record<string, DiagramExportAdapter>> | undefined>(undefined);
  readonly formats = input<readonly TxDiagramOutputFormat[]>(['svg', 'png', 'jpeg', 'print']);
  readonly format = model<TxDiagramOutputFormat>('svg');
  readonly scope = model<TxDiagramOutputScope>('page');
  readonly colorScheme = model<'light' | 'dark' | undefined>(undefined);
  readonly scale = model<number>(2);
  readonly paper = model<'a4' | 'a4-landscape' | 'letter' | 'letter-landscape'>('a4-landscape');
  readonly exported = output<TxDiagramOutputFile>();

  private readonly translations = injectDiagramTranslations();
  private readonly parent = inject(TxDiagram, { optional: true });
  private readonly document = inject(DOCUMENT);
  private controller: AbortController | null = null;
  private printed: DiagramPreparedPrint | null = null;
  readonly id = uniqueId('tx-diagram-output');
  readonly diagram = computed(() => this.for() ?? this.parent);
  readonly busy = signal(false);
  readonly diagnostics = signal<readonly DiagramExportDiagnostic[]>([]);
  private readonly message = signal('');
  readonly texts = computed(() => this.translations());
  readonly status = computed(
    () =>
      this.message() ||
      (this.diagnostics().find((entry) => entry.severity === 'error')?.message ?? ''),
  );

  readonly formatOptions = computed(() => {
    const t = this.texts();
    const names: Record<TxDiagramOutputFormat, string> = {
      svg: 'SVG',
      png: 'PNG',
      jpeg: 'JPEG',
      print: t.diagramOutputPrint,
    };
    return this.formats().map((value) => ({ label: names[value], value }));
  });
  readonly scopeOptions = computed(() => {
    const t = this.texts();
    return [
      { label: t.diagramOutputScopePage, value: 'page' },
      { label: t.diagramOutputScopeSelection, value: 'selection' },
      { label: t.diagramOutputScopeAll, value: 'all' },
    ];
  });
  readonly schemeOptions = computed(() => {
    const t = this.texts();
    return [
      { label: t.diagramOutputSchemeFollow, value: 'follow' },
      { label: t.diagramOutputSchemeLight, value: 'light' },
      { label: t.diagramOutputSchemeDark, value: 'dark' },
    ];
  });
  readonly paperOptions = computed(() => {
    const t = this.texts();
    return [
      { label: `A4 · ${t.diagramOutputLandscape}`, value: 'a4-landscape' },
      { label: `A4 · ${t.diagramOutputPortrait}`, value: 'a4' },
      { label: `Letter · ${t.diagramOutputLandscape}`, value: 'letter-landscape' },
      { label: `Letter · ${t.diagramOutputPortrait}`, value: 'letter' },
    ];
  });
  readonly scaleOptions = [
    { label: '1×', value: 1 },
    { label: '2×', value: 2 },
    { label: '3×', value: 3 },
  ];

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.controller?.abort();
      this.printed?.close();
    });
  }

  /** The colours of the canvas as a portable theme, read from its CSS variables. */
  appTheme(scheme?: 'light' | 'dark'): Partial<DiagramExportTheme> {
    const viewport = this.viewport();
    const view = this.document.defaultView;
    if (!viewport || !view) {
      return {};
    }
    const probe = this.document.createElement('span');
    probe.style.display = 'none';
    viewport.element.appendChild(probe);
    const html = this.document.documentElement;
    const before = html.getAttribute('data-tx-theme');
    const read = (variable: string) => {
      probe.style.color = `var(${variable})`;
      return toHex(view.getComputedStyle(probe).color);
    };
    const theme: Record<string, string | number> = {};
    try {
      if (scheme) {
        html.setAttribute('data-tx-theme', scheme);
      }
      const entries: [keyof DiagramExportTheme, string][] = [
        ['nodeFill', '--tx-diagram-node-fill'],
        ['nodeStroke', '--tx-diagram-node-stroke'],
        ['connector', '--tx-diagram-connector-color'],
        ['text', '--tx-diagram-node-color'],
        ['surface', '--tx-diagram-background'],
        ['muted', '--tx-text-muted'],
      ];
      for (const [key, variable] of entries) {
        const value = read(variable);
        if (value) {
          theme[key] = value;
        }
      }
      const family = view
        .getComputedStyle(viewport.element)
        .fontFamily.split(',')[0]
        ?.trim()
        .replace(/^["']|["']$/g, '');
      if (family) {
        theme['fontFamily'] = family;
      }
    } finally {
      if (scheme) {
        if (before === null) {
          html.removeAttribute('data-tx-theme');
        } else {
          html.setAttribute('data-tx-theme', before);
        }
      }
      probe.remove();
    }
    return theme as Partial<DiagramExportTheme>;
  }

  private viewport(): TxDiagramViewport | null {
    return (this.diagram()?.canvases()[0] as TxDiagramViewport | undefined) ?? null;
  }

  /** Makes the SVG documents of the current choice. */
  async create(signal?: AbortSignal): Promise<DiagramExportResult<DiagramSvgDocument[]>> {
    const diagram = this.diagram();
    const model = diagram?.model();
    if (!diagram || !model) {
      return {
        ok: false,
        diagnostics: [
          { severity: 'error', code: 'no-diagram', message: this.texts().diagramOutputNothing },
        ],
      };
    }
    const scope = this.scope();
    const selection = diagram.interaction()?.selectedIds ?? [];
    if (scope === 'selection' && selection.length === 0) {
      return {
        ok: false,
        diagnostics: [
          {
            severity: 'error',
            code: 'empty-selection',
            message: this.texts().diagramOutputNoSelection,
          },
        ],
      };
    }
    const base = this.baseOptions();
    const viewport = this.viewport();
    if (this.source() === 'rendered' && scope !== 'all' && viewport) {
      const captured = await captureDiagramViewport(viewport, {
        padding: base.padding,
        colorScheme: this.colorScheme(),
        ...(base.background ? { background: base.background } : {}),
        ...(scope === 'selection' ? { ids: selection } : {}),
        signal,
      });
      return captured.ok
        ? { ok: true, value: [captured.value], diagnostics: captured.diagnostics }
        : captured;
    }
    return exportDiagramSvg(model, {
      ...base,
      ...(scope === 'page' ? { pageIds: [diagram.activePageId() ?? model.pages[0].id] } : {}),
      ...(scope === 'selection'
        ? {
            pageIds: [diagram.activePageId() ?? model.pages[0].id],
            selection: { ids: selection, edges: 'between-selected' as const },
          }
        : {}),
      ...(this.colorScheme() ? { colorScheme: this.colorScheme() } : {}),
      theme: { ...this.appTheme(this.colorScheme()), ...base.theme },
      symbols: base.symbols ?? diagram.symbols(),
      adapters: { ...this.adapters(), ...base.adapters },
      signal,
    });
  }

  /** Exports with the current choice: downloads the file, or prepares the print and opens the print dialog. */
  async run(): Promise<boolean> {
    this.cancel();
    const controller = new AbortController();
    this.controller = controller;
    this.busy.set(true);
    this.diagnostics.set([]);
    this.message.set(this.texts().diagramOutputPreparing);
    try {
      const documents = await this.create(controller.signal);
      if (controller.signal.aborted) {
        return false;
      }
      if (!documents.ok) {
        return this.failed(documents.diagnostics);
      }
      const format = this.format();
      const name = (safeName(this.filename()).trim() || 'diagram').slice(0, 120);
      if (format === 'print') {
        const [paper, orientation] = this.paper().split('-') as [
          'a4' | 'letter',
          'landscape' | undefined,
        ];
        const plan = createDiagramPrintPlan(documents.value, {
          paper: paper === 'letter' ? DIAGRAM_PAPER_LETTER : DIAGRAM_PAPER_A4,
          orientation: orientation ?? 'portrait',
        });
        if (!plan.ok) {
          return this.failed(plan.diagnostics);
        }
        this.printed = await prepareDiagramPrintDocument(plan.value, this.document);
        this.printed.print();
        this.message.set(
          this.texts().diagramOutputPrinted.replace('{count}', String(plan.value.sheets.length)),
        );
        return true;
      }
      const files: TxDiagramOutputFile[] = [];
      for (const [index, document] of documents.value.entries()) {
        const suffix = documents.value.length > 1 ? `-${index + 1}` : '';
        if (format === 'svg') {
          files.push({
            filename: `${name}${suffix}.svg`,
            blob: new Blob([document.svg], { type: 'image/svg+xml' }),
          });
          continue;
        }
        const raster = await renderDiagramRaster(
          document,
          {
            format,
            scale: this.scale(),
            ...(format === 'jpeg' ? { background: this.background(document) } : {}),
            signal: controller.signal,
          },
          undefined,
          this.document,
        );
        if (!raster.ok) {
          return this.failed(raster.diagnostics);
        }
        files.push({
          filename: `${name}${suffix}.${format === 'png' ? 'png' : 'jpg'}`,
          blob: raster.value.blob as Blob,
        });
      }
      for (const file of files) {
        this.save(file);
        this.exported.emit(file);
      }
      this.diagnostics.set(documents.diagnostics);
      this.message.set(
        this.texts().diagramOutputDone.replace(
          '{name}',
          files.map((file) => file.filename).join(', '),
        ),
      );
      return true;
    } finally {
      if (this.controller === controller) {
        this.controller = null;
        this.busy.set(false);
      }
    }
  }

  /** Stops an export that is being prepared. */
  cancel(): void {
    if (this.controller) {
      this.controller.abort();
      this.controller = null;
      this.busy.set(false);
      this.message.set(this.texts().diagramOutputCancelled);
    }
    this.printed?.close();
    this.printed = null;
  }

  private background(document: DiagramSvgDocument): string {
    const match =
      /<rect[^>]* fill="(#[0-9a-fA-F]{6})"/.exec(document.svg) ??
      /background(?:-color)?:\s*(rgb[^;"]*)/.exec(document.svg);
    return (match && toHex(match[1])?.slice(0, 7)) || '#ffffff';
  }

  private failed(diagnostics: readonly DiagramExportDiagnostic[]): false {
    this.diagnostics.set(diagnostics);
    this.message.set(diagnostics.length > 0 ? '' : this.texts().diagramOutputFailed);
    return false;
  }

  private save(file: TxDiagramOutputFile): void {
    const url = URL.createObjectURL(file.blob);
    const link = this.document.createElement('a');
    link.href = url;
    link.download = file.filename;
    link.style.display = 'none';
    this.document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
