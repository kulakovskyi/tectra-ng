import type { DiagramModel } from '@tectra-ng/diagram/model';
import type { DiagramExportDiagnostic, DiagramExportLimits, DiagramExportOptions, DiagramExportPrimitive, DiagramExportResult, DiagramExportScene, DiagramSvgDocument } from './export.types';
import { createDiagramExportScene } from './scene';

const DEFAULT_LIMITS = { primitives: 500_000, bytes: 64_000_000 };

function n(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function paint(primitive: { fill?: string; stroke?: string; strokeWidth?: number; dash?: readonly number[]; opacity?: number }): string {
  return [
    ` fill="${escapeXml(primitive.fill ?? 'none')}"`,
    primitive.stroke && primitive.stroke !== 'none' ? ` stroke="${escapeXml(primitive.stroke)}" stroke-width="${n(primitive.strokeWidth ?? 1)}"` : '',
    primitive.dash?.length ? ` stroke-dasharray="${primitive.dash.map(n).join(' ')}"` : '',
    primitive.opacity !== undefined && primitive.opacity < 1 ? ` opacity="${n(primitive.opacity)}"` : '',
  ].join('');
}

const BASELINE = { top: 'hanging', middle: 'central', bottom: 'text-after-edge', alphabetic: 'alphabetic' } as const;

function write(primitive: DiagramExportPrimitive, out: string[], count: { value: number }): void {
  count.value += 1;
  switch (primitive.kind) {
    case 'group': {
      const transform = primitive.transform ? ` transform="matrix(${[primitive.transform.a, primitive.transform.b, primitive.transform.c, primitive.transform.d, primitive.transform.e, primitive.transform.f].map(n).join(' ')})"` : '';
      const opacity = primitive.opacity !== undefined && primitive.opacity < 1 ? ` opacity="${n(primitive.opacity)}"` : '';
      if (primitive.href) {
        out.push(`<a href="${escapeXml(primitive.href)}" target="_blank" rel="noopener">`);
      }
      out.push(`<g${transform}${opacity}>`);
      primitive.children.forEach((child) => write(child, out, count));
      out.push('</g>');
      if (primitive.href) {
        out.push('</a>');
      }
      return;
    }
    case 'rect': {
      const box = primitive.bounds;
      const radius = primitive.radius ? ` rx="${n(Math.min(primitive.radius, box.width / 2, box.height / 2))}"` : '';
      out.push(`<rect x="${n(box.x)}" y="${n(box.y)}" width="${n(box.width)}" height="${n(box.height)}"${radius}${paint(primitive)}/>`);
      return;
    }
    case 'ellipse': {
      const box = primitive.bounds;
      out.push(`<ellipse cx="${n(box.x + box.width / 2)}" cy="${n(box.y + box.height / 2)}" rx="${n(box.width / 2)}" ry="${n(box.height / 2)}"${paint(primitive)}/>`);
      return;
    }
    case 'polygon':
      out.push(`<polygon points="${primitive.points.map((point) => `${n(point.x)},${n(point.y)}`).join(' ')}"${paint(primitive)}/>`);
      return;
    case 'path':
      out.push(`<path d="${escapeXml(primitive.d)}"${paint(primitive)}${primitive.cap ? ` stroke-linecap="${primitive.cap}"` : ''}/>`);
      return;
    case 'image': {
      const box = primitive.bounds;
      out.push(`<image x="${n(box.x)}" y="${n(box.y)}" width="${n(box.width)}" height="${n(box.height)}" href="${escapeXml(primitive.href)}" preserveAspectRatio="xMidYMid meet"/>`);
      return;
    }
    default: {
      const lineHeight = primitive.size * 1.3;
      const offset = primitive.baseline === 'middle' ? -((primitive.lines.length - 1) * lineHeight) / 2 : primitive.baseline === 'bottom' ? -(primitive.lines.length - 1) * lineHeight : 0;
      const rotate = primitive.angle ? ` transform="rotate(${n(primitive.angle)} ${n(primitive.x)} ${n(primitive.y)})"` : '';
      const halo = primitive.halo ? ` stroke="${escapeXml(primitive.halo)}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"` : '';
      const weight = primitive.weight ? ` font-weight="${primitive.weight}"` : '';
      const spans = primitive.lines.map((line, index) => `<tspan x="${n(primitive.x)}" y="${n(primitive.y + offset + index * lineHeight)}">${escapeXml(line)}</tspan>`).join('');
      out.push(`<text font-family="${escapeXml(primitive.family)}" font-size="${n(primitive.size)}"${weight} fill="${escapeXml(primitive.color)}" text-anchor="${primitive.anchor ?? 'start'}" dominant-baseline="${BASELINE[primitive.baseline ?? 'alphabetic']}"${halo}${rotate} xml:space="preserve">${spans}</text>`);
    }
  }
}

/** Writes one SVG document per page of an export scene. */
export function serializeDiagramSvg(scene: DiagramExportScene, limits: DiagramExportLimits = {}): DiagramExportResult<DiagramSvgDocument[]> {
  const ceilings = { ...DEFAULT_LIMITS, ...limits };
  const documents: DiagramSvgDocument[] = [];
  const fonts = scene.fonts.length > 0 ? `<style>${scene.fonts.map((font) => `@font-face{font-family:"${escapeXml(font.family)}";src:url("${escapeXml(font.src)}");font-weight:${font.weight ?? 400};font-style:${font.style ?? 'normal'}}`).join('')}</style>` : '';
  for (const page of scene.pages) {
    const box = page.bounds;
    const width = Math.max(1, Math.ceil(box.width * scene.scale));
    const height = Math.max(1, Math.ceil(box.height * scene.scale));
    const out: string[] = [];
    const count = { value: 0 };
    page.primitives.forEach((primitive) => write(primitive, out, count));
    if (count.value > ceilings.primitives) {
      return { ok: false, diagnostics: [{ severity: 'error', code: 'resource-limit', message: `The page ${page.name} has more than ${ceilings.primitives.toLocaleString('en-US')} drawing instructions.` }] };
    }
    const background = scene.background === 'transparent' ? '' : `<rect x="${n(box.x)}" y="${n(box.y)}" width="${n(box.width)}" height="${n(box.height)}" fill="${escapeXml(scene.background)}"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${n(box.x)} ${n(box.y)} ${n(box.width)} ${n(box.height)}" font-family="${escapeXml(scene.theme.fontFamily)}"><title>${escapeXml(page.name)}</title>${fonts}${background}${out.join('')}</svg>`;
    if (svg.length > ceilings.bytes) {
      return { ok: false, diagnostics: [{ severity: 'error', code: 'resource-limit', message: `The page ${page.name} is larger than ${ceilings.bytes.toLocaleString('en-US')} bytes.` }] };
    }
    documents.push({ pageId: page.id, name: page.name, svg, width, height, bounds: box });
  }
  return { ok: true, value: documents, diagnostics: [] };
}

async function resolveImages(primitives: readonly DiagramExportPrimitive[], options: DiagramExportOptions, problems: DiagramExportDiagnostic[]): Promise<DiagramExportPrimitive[]> {
  const result: DiagramExportPrimitive[] = [];
  for (const primitive of primitives) {
    if (primitive.kind === 'group') {
      result.push({ ...primitive, children: await resolveImages(primitive.children, options, problems) });
    } else if (primitive.kind === 'image' && !primitive.href.startsWith('data:')) {
      const data = options.resourceProvider ? await options.resourceProvider(primitive.href, options.signal) : null;
      if (options.signal?.aborted) {
        throw new DOMException('The export was cancelled.', 'AbortError');
      }
      if (data && data.startsWith('data:image/')) {
        result.push({ ...primitive, href: data });
      } else {
        problems.push({ severity: 'error', code: options.resourceProvider ? 'resource-missing' : 'resource-required', message: `The image ${primitive.href} needs a data URL from resourceProvider.` });
      }
    } else {
      result.push(primitive);
    }
  }
  return result;
}

/** Exports a model to SVG documents, one per page, resolving images through `resourceProvider`. */
export async function exportDiagramSvg(model: DiagramModel, options: DiagramExportOptions = {}, limits: DiagramExportLimits = {}): Promise<DiagramExportResult<DiagramSvgDocument[]>> {
  const scene = createDiagramExportScene(model, options);
  if (!scene.ok) {
    return scene;
  }
  const problems: DiagramExportDiagnostic[] = [...scene.diagnostics];
  let pages: DiagramExportScene['pages'];
  try {
    pages = await Promise.all(scene.value.pages.map(async (page) => ({ ...page, primitives: await resolveImages(page.primitives, options, problems) })));
  } catch {
    return { ok: false, diagnostics: [{ severity: 'error', code: 'cancelled', message: 'The export was cancelled.' }] };
  }
  if (problems.some((problem) => problem.severity === 'error')) {
    return { ok: false, diagnostics: problems };
  }
  const documents = serializeDiagramSvg({ ...scene.value, pages }, limits);
  return documents.ok ? { ...documents, diagnostics: problems } : documents;
}
