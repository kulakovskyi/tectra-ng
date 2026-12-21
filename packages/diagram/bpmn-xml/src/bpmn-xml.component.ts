import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, injectDiagramTranslations } from '@tectra-ng/diagram';
import { TxButton } from '@tectra-ng/ui/button';
import { TxTextarea } from '@tectra-ng/ui/textarea';
import { type DiagramBpmnXmlResult, readDiagramBpmnXml, writeDiagramBpmnXml } from './bpmn-xml';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { BPMN_XML_ICON_DEFAULTS } from './bpmn-xml.icons';

let counter = 0;

/** Import and export of BPMN 2.0 XML for a diagram: export downloads the page, import previews what it read and replaces the diagram on accept as one undo step. */
@Component({
  selector: 'tx-diagram-bpmn-xml',
  imports: [FormsModule, TxButton, TxTextarea],
  template: `
    @let t = texts();
    <div class="tx-diagram-bpmn-xml-actions">
      <button
        txButton
        size="small"
        icon="download"
        [label]="t.diagramBpmnExport"
        [disabled]="!diagram()"
        (click)="download()"
      ></button>
      <button
        txButton
        size="small"
        severity="secondary"
        icon="upload"
        [label]="t.diagramBpmnOpen"
        (click)="file.click()"
      ></button>
      <input
        #file
        type="file"
        accept=".bpmn,.xml,application/xml,text/xml"
        hidden
        [attr.aria-label]="t.diagramBpmnOpen"
        (change)="open($any($event.target).files?.[0]); file.value = ''"
      />
    </div>
    <textarea
      txTextarea
      rows="5"
      class="tx-diagram-bpmn-xml-source"
      [attr.aria-label]="t.diagramBpmnSource"
      [(ngModel)]="source"
    ></textarea>
    <div class="tx-diagram-bpmn-xml-actions">
      <button
        txButton
        size="small"
        severity="secondary"
        [label]="t.diagramBpmnPreview"
        [disabled]="!source().trim()"
        (click)="preview()"
      ></button>
      <button
        txButton
        size="small"
        [label]="t.diagramBpmnAccept"
        [disabled]="!result()?.ok || !diagram()"
        (click)="accept()"
      ></button>
      <button
        txButton
        size="small"
        severity="secondary"
        variant="text"
        [label]="t.diagramBpmnReject"
        [disabled]="!result()"
        (click)="reject()"
      ></button>
    </div>
    <p class="tx-diagram-bpmn-xml-status" role="status" aria-live="polite">{{ status() }}</p>
    @if (result(); as current) {
      @if (current.diagnostics.length > 0) {
        <ul class="tx-diagram-bpmn-xml-diagnostics" [attr.aria-label]="t.diagramBpmnDiagnostics">
          @for (item of current.diagnostics; track $index) {
            <li [attr.data-severity]="item.severity">{{ item.message }}</li>
          }
        </ul>
      }
    }
  `,
  styleUrl: './bpmn-xml.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-bpmn-xml' },
  viewProviders: [provideTxIconDefaults(BPMN_XML_ICON_DEFAULTS)],
})
export class TxDiagramBpmnXml {
  readonly for = input<TxDiagram | undefined>(undefined);
  readonly filename = input('process');
  readonly imported = output<DiagramBpmnXmlResult>();

  private readonly parent = inject(TxDiagram, { optional: true });
  private readonly document = inject(DOCUMENT);
  private readonly translations = injectDiagramTranslations();
  readonly diagram = computed(() => this.for() ?? this.parent);
  readonly texts = computed(() => this.translations());
  readonly source = signal('');
  readonly result = signal<DiagramBpmnXmlResult | null>(null);
  private readonly message = signal('');
  readonly status = computed(() => this.message());

  /** The XML of the shown page. */
  export(): string | null {
    const diagram = this.diagram();
    const model = diagram?.model();
    return model
      ? writeDiagramBpmnXml(model, { pageId: diagram?.activePageId() ?? undefined }).xml
      : null;
  }

  /** Downloads the XML of the shown page and puts it into the editor. */
  download(): void {
    const xml = this.export();
    if (xml === null) {
      return;
    }
    this.source.set(xml);
    const url = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
    const link = this.document.createElement('a');
    link.href = url;
    link.download = `${this.filename()}.bpmn`;
    link.style.display = 'none';
    this.document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.message.set(this.texts().diagramBpmnExported);
  }

  /** Reads a file into the editor and previews it. */
  async open(file: Blob | undefined): Promise<void> {
    if (!file) {
      return;
    }
    this.source.set(await file.text());
    this.preview();
  }

  /** Reads the XML in the editor without changing the diagram. */
  preview(): DiagramBpmnXmlResult {
    const result = readDiagramBpmnXml(this.source());
    this.result.set(result);
    const t = this.texts();
    this.message.set(
      result.ok
        ? t.diagramBpmnPreviewed
            .replace('{pools}', String(result.value.counts.pools))
            .replace('{elements}', String(result.value.counts.elements))
            .replace('{flows}', String(result.value.counts.flows))
        : t.diagramBpmnFailed,
    );
    return result;
  }

  /** Replaces the diagram with the previewed model as one undo step. */
  accept(): boolean {
    const result = this.result();
    const store = this.diagram()?.activeStore();
    if (!result?.ok || !store) {
      return false;
    }
    counter += 1;
    const transaction = store.transact({
      id: `tx-bpmn-import-${counter}-${Date.now().toString(36)}`,
      origin: { kind: 'import' },
      commands: [{ kind: 'replace-model', model: result.value.model }],
    });
    const accepted = transaction.status === 'committed' || transaction.status === 'pending';
    this.message.set(
      accepted
        ? this.texts().diagramBpmnImported
        : (transaction.diagnostics[0]?.message ?? this.texts().diagramBpmnFailed),
    );
    if (accepted) {
      this.imported.emit(result);
      this.result.set(null);
    }
    return accepted;
  }

  /** Drops the preview. */
  reject(): void {
    this.result.set(null);
    this.message.set('');
  }
}
