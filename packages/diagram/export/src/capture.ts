import type { TxDiagramViewport } from '@tectra-ng/diagram';
import type { DiagramBounds } from '@tectra-ng/diagram/model';
import type { DiagramExportDiagnostic, DiagramExportResult, DiagramSvgDocument } from './export.types';
import { escapeXml } from './svg';

/** Options of a capture of the rendered canvas. */
export interface DiagramCaptureOptions {
  /** Space around the content in world units, 8 by default. */
  readonly padding?: number;
  /** Output pixels per world unit, 1 by default. */
  readonly scale?: number;
  /** Re-evaluates the styles in light or dark; follows the page by default. */
  readonly colorScheme?: 'light' | 'dark';
  /** `transparent`, a colour, or the canvas background by default. */
  readonly background?: string;
  /** Captures these node and connector ids only. */
  readonly ids?: readonly string[];
  /** Keeps the ports. */
  readonly ports?: boolean;
  /** Cancels the capture. */
  readonly signal?: AbortSignal;
}

const CHROME = ['.tx-diagram-aids', '.tx-diagram-aggregate', '.tx-diagram-connector--preview'];
const STATE_ATTRIBUTES = ['data-hovered', 'data-focused', 'data-ports-active'];
const SKIPPED_PROPERTIES = new Set(['transition', 'transition-property', 'transition-duration', 'transition-delay', 'transition-timing-function', 'animation', 'animation-name', 'animation-duration', 'cursor', 'pointer-events', 'user-select', 'will-change']);

function frames(view: Window, count: number): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => (left <= 0 ? resolve() : typeof view.requestAnimationFrame === 'function' ? view.requestAnimationFrame(() => step(left - 1)) : setTimeout(() => step(left - 1), 16));
    step(count);
  });
}

function aborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new DOMException('The export was cancelled.', 'AbortError');
  }
}

async function dataUrl(href: string, signal?: AbortSignal): Promise<string | null> {
  if (href.startsWith('data:')) {
    return href;
  }
  try {
    const response = await fetch(href, { signal });
    if (!response.ok) {
      return null;
    }
    const blob = await response.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function contentBounds(viewport: TxDiagramViewport, elements: readonly Element[]): DiagramBounds | null {
  const camera = viewport.viewport();
  const origin = viewport.element.getBoundingClientRect();
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const element of elements) {
    for (const part of [element, ...Array.from(element.querySelectorAll('*'))]) {
      const rect = part.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        continue;
      }
      left = Math.min(left, (rect.left - origin.left - camera.x) / camera.zoom);
      top = Math.min(top, (rect.top - origin.top - camera.y) / camera.zoom);
      right = Math.max(right, (rect.right - origin.left - camera.x) / camera.zoom);
      bottom = Math.max(bottom, (rect.bottom - origin.top - camera.y) / camera.zoom);
    }
  }
  return Number.isFinite(left) ? { x: left, y: top, width: right - left, height: bottom - top } : null;
}

function copyStyles(source: Document, target: Document): void {
  for (const node of Array.from(source.querySelectorAll('style, link[rel~="stylesheet"]'))) {
    if (node.localName === 'link') {
      const link = target.createElement('link');
      link.rel = 'stylesheet';
      const source = node as HTMLLinkElement;
      link.href = source.href;
      if (source.media) {
        link.media = source.media;
      }
      target.head.appendChild(link);
    } else {
      const style = target.createElement('style');
      style.textContent = node.textContent;
      target.head.appendChild(style);
    }
  }
}

function defaults(view: Window, element: Element, cache: Map<string, CSSStyleDeclaration>): CSSStyleDeclaration {
  const key = `${element.namespaceURI}|${element.localName}`;
  const known = cache.get(key);
  if (known) {
    return known;
  }
  const blank = view.document.createElementNS(element.namespaceURI, element.localName);
  view.document.body.appendChild(blank);
  const style = view.getComputedStyle(blank);
  const copy = {} as Record<string, string>;
  for (let index = 0; index < style.length; index += 1) {
    const name = style.item(index);
    copy[name] = style.getPropertyValue(name);
  }
  blank.remove();
  const frozen = { getPropertyValue: (name: string) => copy[name] ?? '' } as CSSStyleDeclaration;
  cache.set(key, frozen);
  return frozen;
}

interface Inlined {
  readonly element: Element;
  readonly style: string;
  readonly pseudo: readonly { readonly before: boolean; readonly text: string; readonly style: string }[];
}

function read(view: Window, blank: Window, element: Element, cache: Map<string, CSSStyleDeclaration>, fonts: Set<string>): Inlined {
  const computed = view.getComputedStyle(element);
  const base = defaults(blank, element, cache);
  const declarations: string[] = [];
  for (let index = 0; index < computed.length; index += 1) {
    const name = computed.item(index);
    if (name.startsWith('--') || SKIPPED_PROPERTIES.has(name)) {
      continue;
    }
    const value = computed.getPropertyValue(name);
    if (value !== base.getPropertyValue(name)) {
      declarations.push(`${name}:${value}`);
    }
  }
  const family = computed.getPropertyValue('font-family');
  if (family) {
    fonts.add(family.split(',')[0].trim().replace(/^["']|["']$/g, ''));
  }
  const pseudo: { before: boolean; text: string; style: string }[] = [];
  for (const kind of ['::before', '::after'] as const) {
    const style = view.getComputedStyle(element, kind);
    const content = style.getPropertyValue('content');
    if (!content || content === 'none' || content === 'normal') {
      continue;
    }
    const parts: string[] = [];
    for (let index = 0; index < style.length; index += 1) {
      const name = style.item(index);
      if (!name.startsWith('--') && name !== 'content' && !SKIPPED_PROPERTIES.has(name)) {
        parts.push(`${name}:${style.getPropertyValue(name)}`);
      }
    }
    pseudo.push({ before: kind === '::before', text: content.replace(/^["']|["']$/g, ''), style: parts.join(';') });
  }
  return { element, style: declarations.join(';'), pseudo };
}

function apply(document: Document, entry: Inlined): void {
  entry.element.setAttribute('style', entry.style);
  entry.element.removeAttribute('class');
  for (const pseudo of entry.pseudo) {
    const span = document.createElement('span');
    span.textContent = pseudo.text;
    span.setAttribute('style', pseudo.style);
    if (pseudo.before) {
      entry.element.insertBefore(span, entry.element.firstChild);
    } else {
      entry.element.appendChild(span);
    }
  }
}

async function embedFonts(view: Window, used: ReadonlySet<string>, signal: AbortSignal | undefined, problems: DiagramExportDiagnostic[]): Promise<string> {
  const faces: string[] = [];
  for (const sheet of Array.from(view.document.styleSheets)) {
    let rules: CSSRule[] = [];
    try {
      rules = Array.from(sheet.cssRules);
    } catch {
      continue;
    }
    for (const rule of rules) {
      if (rule.constructor.name !== 'CSSFontFaceRule') {
        continue;
      }
      const face = rule as CSSFontFaceRule;
      const family = face.style.getPropertyValue('font-family').trim().replace(/^["']|["']$/g, '');
      if (!used.has(family)) {
        continue;
      }
      const source = face.style.getPropertyValue('src');
      const match = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(source);
      if (!match) {
        continue;
      }
      const href = new URL(match[1], sheet.href ?? view.document.baseURI).href;
      const data = await dataUrl(href, signal);
      aborted(signal);
      if (!data) {
        problems.push({ severity: 'warning', code: 'font-fallback', message: `The font ${family} could not be embedded; a fallback font draws its text.` });
        continue;
      }
      faces.push(`@font-face{font-family:"${family}";src:url("${data}");font-weight:${face.style.getPropertyValue('font-weight') || '400'};font-style:${face.style.getPropertyValue('font-style') || 'normal'}}`);
    }
  }
  return faces.join('');
}

/**
 * Captures what a viewport renders — node templates, nested SVG, generated content, CSS, fonts and images — as one SVG
 * document with the HTML in a `foreignObject`. Styles are computed in an isolated frame, so light or dark can be chosen
 * without touching the page; selection, hover and editing chrome are left out. Browser only.
 */
export async function captureDiagramViewport(viewport: TxDiagramViewport, options: DiagramCaptureOptions = {}): Promise<DiagramExportResult<DiagramSvgDocument>> {
  const source = viewport.element.ownerDocument;
  const view = source.defaultView;
  if (!view) {
    return { ok: false, diagnostics: [{ severity: 'error', code: 'render-source-required', message: 'The viewport is not in a browser window.' }] };
  }
  const problems: DiagramExportDiagnostic[] = [];
  const padding = options.padding ?? 8;
  const scale = options.scale ?? 1;
  let frame: HTMLIFrameElement | null = null;
  let blank: HTMLIFrameElement | null = null;
  viewport.exporting.set(true);
  try {
    await frames(view, 2);
    aborted(options.signal);
    const world = viewport.element.querySelector('.tx-diagram-world');
    const ids = options.ids ? new Set(options.ids) : null;
    const items = Array.from(world?.querySelectorAll('tx-diagram-node[data-node-id], tx-diagram-connector[data-connector-id]') ?? []).filter((element) => !ids || ids.has(element.getAttribute('data-node-id') ?? element.getAttribute('data-connector-id') ?? ''));
    const content = contentBounds(viewport, items);
    if (!world || !content) {
      return { ok: false, diagnostics: [{ severity: 'error', code: 'empty', message: 'There is nothing to export.' }] };
    }
    const box = { x: content.x - padding, y: content.y - padding, width: content.width + padding * 2, height: content.height + padding * 2 };
    frame = source.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = `position:fixed;left:-100000px;top:0;width:${Math.ceil(box.width)}px;height:${Math.ceil(box.height)}px;border:0;visibility:hidden`;
    source.body.appendChild(frame);
    const target = frame.contentDocument as Document;
    const targetView = frame.contentWindow as Window;
    target.open();
    target.write('<!DOCTYPE html><html><head></head><body></body></html>');
    target.close();
    for (const attribute of Array.from(source.documentElement.attributes)) {
      target.documentElement.setAttribute(attribute.name, attribute.value);
    }
    if (options.colorScheme) {
      target.documentElement.setAttribute('data-tx-theme', options.colorScheme);
    }
    for (const attribute of Array.from(source.body.attributes)) {
      target.body.setAttribute(attribute.name, attribute.value);
    }
    target.body.style.margin = '0';
    copyStyles(source, target);
    blank = source.createElement('iframe');
    blank.setAttribute('aria-hidden', 'true');
    blank.tabIndex = -1;
    blank.style.cssText = 'position:fixed;left:-100000px;top:0;width:10px;height:10px;border:0;visibility:hidden';
    source.body.appendChild(blank);
    const blankView = blank.contentWindow as Window;
    blankView.document.open();
    blankView.document.write('<!DOCTYPE html><html><head></head><body></body></html>');
    blankView.document.close();
    const host = viewport.element.cloneNode(false) as HTMLElement;
    const ancestors: HTMLElement[] = [];
    for (let parent = viewport.element.parentElement; parent && parent !== source.body; parent = parent.parentElement) {
      const copy = parent.cloneNode(false) as HTMLElement;
      copy.removeAttribute('id');
      copy.style.cssText = 'display:block;position:static;margin:0;padding:0;width:auto;height:auto;border:0;overflow:visible;transform:none';
      ancestors.unshift(copy);
    }
    const copy = world.cloneNode(true) as HTMLElement;
    for (const selector of [...CHROME, ...(options.ports ? [] : ['.tx-diagram-ports', '.tx-diagram-port'])]) {
      copy.querySelectorAll(selector).forEach((element) => element.remove());
    }
    if (ids) {
      copy.querySelectorAll('tx-diagram-node[data-node-id], tx-diagram-connector[data-connector-id]').forEach((element) => {
        if (!ids.has(element.getAttribute('data-node-id') ?? element.getAttribute('data-connector-id') ?? '')) {
          element.remove();
        }
      });
    }
    copy.querySelectorAll('[data-selected]').forEach((element) => element.setAttribute('data-selected', 'false'));
    for (const name of STATE_ATTRIBUTES) {
      copy.querySelectorAll(`[${name}]`).forEach((element) => element.removeAttribute(name));
    }
    copy.style.transform = `matrix(1, 0, 0, 1, ${-box.x}, ${-box.y})`;
    host.style.width = `${box.width}px`;
    host.style.height = `${box.height}px`;
    host.style.position = 'relative';
    host.style.overflow = 'hidden';
    host.style.borderRadius = '0';
    host.style.boxShadow = 'none';
    if (options.background) {
      host.style.background = options.background;
    }
    host.appendChild(copy);
    let parent: HTMLElement = target.body;
    for (const ancestor of ancestors) {
      parent.appendChild(ancestor);
      parent = ancestor;
    }
    parent.appendChild(host);
    await Promise.all(Array.from(target.querySelectorAll('link')).map((link) => new Promise<void>((resolve) => (link.sheet ? resolve() : ((link.onload = () => resolve()), (link.onerror = () => resolve()))))));
    await (target as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready;
    await frames(targetView, 1);
    aborted(options.signal);
    const cache = new Map<string, CSSStyleDeclaration>();
    const fonts = new Set<string>();
    const background = options.background ?? (targetView.getComputedStyle(host).getPropertyValue('background-color') || 'transparent');
    const entries = [host, ...Array.from(host.querySelectorAll('*'))].map((element) => read(targetView, blankView, element, cache, fonts));
    entries.forEach((entry) => apply(target, entry));
    host.style.background = background;
    for (const image of Array.from(host.querySelectorAll('img'))) {
      const data = await dataUrl(image.currentSrc || image.src, options.signal);
      aborted(options.signal);
      if (data) {
        image.setAttribute('src', data);
        image.removeAttribute('srcset');
      } else {
        problems.push({ severity: 'error', code: 'resource-missing', message: `The image ${image.getAttribute('src')} could not be read.` });
      }
    }
    if (problems.length > 0) {
      return { ok: false, diagnostics: problems };
    }
    const faces = await embedFonts(targetView, fonts, options.signal, problems);
    aborted(options.signal);
    host.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    const markup = new view.XMLSerializer().serializeToString(host);
    const width = Math.max(1, Math.ceil(box.width * scale));
    const height = Math.max(1, Math.ceil(box.height * scale));
    const name = viewport.root.model()?.pages.find((page) => page.id === viewport.root.activePageId())?.name ?? 'Diagram';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${box.x} ${box.y} ${box.width} ${box.height}"><title>${escapeXml(name)}</title>${faces ? `<style>${faces}</style>` : ''}<foreignObject x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}">${markup}</foreignObject></svg>`;
    return { ok: true, value: { pageId: viewport.root.activePageId() ?? '', name, svg, width, height, bounds: box }, diagnostics: problems };
  } catch (reason) {
    const cancelled = reason instanceof DOMException && reason.name === 'AbortError';
    return { ok: false, diagnostics: [{ severity: 'error', code: cancelled ? 'cancelled' : 'capture-failed', message: cancelled ? 'The export was cancelled.' : reason instanceof Error ? reason.message : 'The canvas could not be captured.' }] };
  } finally {
    frame?.remove();
    blank?.remove();
    viewport.exporting.set(false);
  }
}
