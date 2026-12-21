import type { DiagramBounds } from '@tectra-ng/diagram/model';
import type { DiagramExportResult, DiagramPreparedPrint, DiagramPrintOptions, DiagramPrintPaper, DiagramPrintPlan, DiagramPrintSheet, DiagramPrintState, DiagramSvgDocument } from './export.types';
import { escapeXml } from './svg';

/** A4 paper, 210 × 297 mm. */
export const DIAGRAM_PAPER_A4: DiagramPrintPaper = Object.freeze({ widthMm: 210, heightMm: 297 });
/** US Letter paper, 215.9 × 279.4 mm. */
export const DIAGRAM_PAPER_LETTER: DiagramPrintPaper = Object.freeze({ widthMm: 215.9, heightMm: 279.4 });

const MM_PER_CSS_PX = 25.4 / 96;
const CLEANUP_MS = 120_000;

function fail<T>(message: string): DiagramExportResult<T> {
  return { ok: false, diagnostics: [{ severity: 'error', code: 'print-invalid-options', message }] };
}

function inner(svg: string): string {
  const start = svg.indexOf('>') + 1;
  const end = svg.lastIndexOf('</svg>');
  return svg.slice(start, end).replace(/<title>[\s\S]*?<\/title>/, '');
}

function sheet(document: DiagramSvgDocument, world: DiagramBounds, widthMm: number, heightMm: number, id: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${widthMm}mm" height="${heightMm}mm" viewBox="${world.x} ${world.y} ${world.width} ${world.height}" preserveAspectRatio="xMidYMid meet"><clipPath id="${id}"><rect x="${world.x}" y="${world.y}" width="${world.width}" height="${world.height}"/></clipPath><g clip-path="url(#${id})">${inner(document.svg).replace(/\bid="([^"]+)"/g, `id="${id}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#${id}-$1)`)}</g></svg>`;
}

/** Lays SVG documents out on sheets of paper; runs without a browser. */
export function createDiagramPrintPlan(documents: readonly DiagramSvgDocument[], options: DiagramPrintOptions = {}): DiagramExportResult<DiagramPrintPlan> {
  const paper = options.paper ?? DIAGRAM_PAPER_A4;
  if (![paper.widthMm, paper.heightMm].every((value) => value >= 50 && value <= 1200)) {
    return fail('Paper sides must be from 50 to 1,200 mm.');
  }
  const landscape = options.orientation === 'landscape';
  const paperMm = landscape ? { widthMm: paper.heightMm, heightMm: paper.widthMm } : paper;
  const marginsMm = options.marginsMm ?? { top: 10, right: 10, bottom: 10, left: 10 };
  if (![marginsMm.top, marginsMm.right, marginsMm.bottom, marginsMm.left].every((value) => value >= 0 && value <= 100)) {
    return fail('Margins must be from 0 to 100 mm.');
  }
  const printableMm = { widthMm: paperMm.widthMm - marginsMm.left - marginsMm.right, heightMm: paperMm.heightMm - marginsMm.top - marginsMm.bottom };
  if (printableMm.widthMm < 10 || printableMm.heightMm < 10) {
    return fail('The printable area must be at least 10 mm on each side.');
  }
  const mode = options.mode ?? 'fit';
  if (mode === 'fit' && options.scale !== undefined) {
    return fail('scale is only for actual mode.');
  }
  const cssScale = options.scale ?? 1;
  if (!(cssScale >= 0.01 && cssScale <= 16)) {
    return fail('scale must be from 0.01 to 16.');
  }
  const maxSheets = options.maxSheets ?? 256;
  const sheets: DiagramPrintSheet[] = [];
  for (const document of documents) {
    const box = document.bounds;
    if (mode === 'fit') {
      const scale = Math.min(printableMm.widthMm / box.width, printableMm.heightMm / box.height);
      sheets.push({ pageId: document.pageId, pageName: document.name, index: sheets.length, row: 0, column: 0, world: box, scale, svg: sheet(document, box, box.width * scale, box.height * scale, `s${sheets.length}`) });
    } else {
      const scale = cssScale * MM_PER_CSS_PX;
      const across = printableMm.widthMm / scale;
      const down = printableMm.heightMm / scale;
      const columns = Math.ceil(box.width / across - 1e-9);
      const rows = Math.ceil(box.height / down - 1e-9);
      for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
          const world = { x: box.x + column * across, y: box.y + row * down, width: Math.min(across, box.width - column * across), height: Math.min(down, box.height - row * down) };
          sheets.push({ pageId: document.pageId, pageName: document.name, index: sheets.length, row, column, world, scale, svg: sheet(document, world, world.width * scale, world.height * scale, `s${sheets.length}`) });
        }
      }
    }
    if (sheets.length > maxSheets) {
      return { ok: false, diagnostics: [{ severity: 'error', code: 'print-limit', message: `The print needs more than ${maxSheets} sheets; use fit mode or a smaller scale.` }] };
    }
  }
  return { ok: true, value: { paperMm, marginsMm, printableMm, sheets }, diagnostics: [] };
}

/**
 * Puts the sheets of a plan into an isolated, invisible frame. `print()` opens the browser print dialog (call it from a
 * user action); the frame is removed after printing, on `close()`, or two minutes after the dialog was opened.
 */
export async function prepareDiagramPrintDocument(plan: DiagramPrintPlan, document: Document = globalThis.document, onState?: (state: DiagramPrintState) => void): Promise<DiagramPreparedPrint> {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(frame);
  const target = frame.contentDocument as Document;
  const margins = plan.marginsMm;
  target.open();
  target.write(
    `<!DOCTYPE html><html><head><title>${escapeXml(plan.sheets[0]?.pageName ?? 'Diagram')}</title><style>@page{size:${plan.paperMm.widthMm}mm ${plan.paperMm.heightMm}mm;margin:${margins.top}mm ${margins.right}mm ${margins.bottom}mm ${margins.left}mm}html,body{margin:0;padding:0}.sheet{width:${plan.printableMm.widthMm}mm;height:${plan.printableMm.heightMm}mm;display:flex;align-items:center;justify-content:center;overflow:hidden;break-after:page}.sheet:last-child{break-after:auto}.sheet svg{display:block}</style></head><body>${plan.sheets.map((entry) => `<section class="sheet">${entry.svg}</section>`).join('')}</body></html>`,
  );
  target.close();
  await (target as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready;
  let state: DiagramPrintState = 'ready';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const view = frame.contentWindow as Window;
  const set = (next: DiagramPrintState) => {
    state = next;
    onState?.(next);
  };
  const close = () => {
    if (state === 'closed') {
      return;
    }
    if (timer !== undefined) {
      clearTimeout(timer);
    }
    view.removeEventListener('beforeprint', before);
    view.removeEventListener('afterprint', after);
    frame.remove();
    set('closed');
  };
  const before = () => set('printing');
  const after = () => close();
  view.addEventListener('beforeprint', before);
  view.addEventListener('afterprint', after);
  set('ready');
  return {
    frame,
    pageCount: plan.sheets.length,
    state: () => state,
    print: () => {
      if (state !== 'ready') {
        return;
      }
      set('requested');
      timer = setTimeout(close, CLEANUP_MS);
      view.focus();
      view.print();
    },
    close,
  };
}
