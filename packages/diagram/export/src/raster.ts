import type { DiagramExportResult, DiagramRasterLimits, DiagramRasterOptions, DiagramRasterTile, DiagramSvgDocument } from './export.types';

const LIMITS: Required<DiagramRasterLimits> = { surfaceAxis: 8_192, surfacePixels: 16_777_216, pageAxis: 1_000_000, tiles: 4_096, timeoutMs: 30_000 };
const OPAQUE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const PAINT = /^(#[0-9a-fA-F]{3,8}|transparent)$/;

/** A planned tile of a raster output. */
export interface DiagramRasterPlanTile {
  /** Tile number, row by row. */
  readonly index: number;
  /** Row. */
  readonly row: number;
  /** Column. */
  readonly column: number;
  /** Pixel rectangle in the whole image. */
  readonly pixels: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
}

/** How an SVG document becomes pixels. */
export interface DiagramRasterPlan {
  /** Width of the whole image in pixels. */
  readonly width: number;
  /** Height of the whole image in pixels. */
  readonly height: number;
  /** One tile in `single` mode. */
  readonly tiles: readonly DiagramRasterPlanTile[];
}

function fail<T>(code: string, message: string): DiagramExportResult<T> {
  return { ok: false, diagnostics: [{ severity: 'error', code, message }] };
}

/** Checks raster options against the limits and plans the tiles of a document; runs without a browser. */
export function createDiagramRasterPlan(document: Pick<DiagramSvgDocument, 'width' | 'height'>, options: DiagramRasterOptions): DiagramExportResult<DiagramRasterPlan> {
  const limits = { ...LIMITS, ...options.limits };
  if (options.format !== 'png' && options.format !== 'jpeg') {
    return fail('raster-invalid-options', 'format must be png or jpeg.');
  }
  if (options.quality !== undefined && (options.format === 'png' || !(options.quality >= 0 && options.quality <= 1))) {
    return fail('raster-invalid-options', 'quality is a number from 0 to 1, for JPEG only.');
  }
  if (options.background !== undefined && !PAINT.test(options.background)) {
    return fail('raster-invalid-options', 'background must be a hex colour or transparent.');
  }
  if (options.format === 'jpeg' && !(options.background && OPAQUE.test(options.background))) {
    return fail('raster-invalid-options', 'JPEG needs an opaque background colour.');
  }
  const scale = options.scale ?? 1;
  if (!(scale > 0 && scale <= 64)) {
    return fail('raster-invalid-options', 'scale must be above 0 and at most 64.');
  }
  const width = Math.max(1, Math.ceil(document.width * scale));
  const height = Math.max(1, Math.ceil(document.height * scale));
  if (width > limits.pageAxis || height > limits.pageAxis) {
    return fail('raster-plan-failed', `The image would be ${width} × ${height} pixels, more than ${limits.pageAxis.toLocaleString('en-US')} on a side.`);
  }
  if ((options.mode ?? 'single') === 'single') {
    if (width > limits.surfaceAxis || height > limits.surfaceAxis || width * height > limits.surfacePixels) {
      return fail('raster-plan-failed', `The image would be ${width} × ${height} pixels; lower the scale or use tiles.`);
    }
    return { ok: true, value: { width, height, tiles: [{ index: 0, row: 0, column: 0, pixels: { x: 0, y: 0, width, height } }] }, diagnostics: [] };
  }
  const size = options.tileSize ?? 1024;
  if (!(Number.isInteger(size) && size >= 16 && size <= limits.surfaceAxis && size * size <= limits.surfacePixels)) {
    return fail('raster-invalid-options', 'tileSize must be an integer from 16 to the surface limit.');
  }
  const columns = Math.ceil(width / size);
  const rows = Math.ceil(height / size);
  if (columns * rows > limits.tiles) {
    return fail('raster-plan-failed', `The image needs ${columns * rows} tiles, more than ${limits.tiles}.`);
  }
  const tiles: DiagramRasterPlanTile[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x = column * size;
      const y = row * size;
      tiles.push({ index: tiles.length, row, column, pixels: { x, y, width: Math.min(size, width - x), height: Math.min(size, height - y) } });
    }
  }
  return { ok: true, value: { width, height, tiles }, diagnostics: [] };
}

function sized(svg: string, width: number, height: number): string {
  return svg.replace(/^<svg([^>]*?) width="[^"]*" height="[^"]*"/, `<svg$1 width="${width}" height="${height}"`);
}

/** Whether every sampled pixel of a canvas is the same: an empty render. */
export function isBlankDiagramCanvas(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext('2d');
  if (!context || canvas.width === 0 || canvas.height === 0) {
    return true;
  }
  const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const step = Math.max(1, Math.floor(data.length / 4 / 65_536)) * 4;
  for (let index = step; index < data.length; index += step) {
    if (data[index] !== data[0] || data[index + 1] !== data[1] || data[index + 2] !== data[2] || data[index + 3] !== data[3]) {
      return false;
    }
  }
  return true;
}

/**
 * Renders an SVG document to PNG or JPEG in the browser. `single` mode returns one image; `tiles` mode hands every tile to
 * `consumer` and waits for it before drawing the next (backpressure). A render that comes out empty fails.
 */
export async function renderDiagramRaster(svg: DiagramSvgDocument, options: DiagramRasterOptions, consumer?: (tile: DiagramRasterTile) => Promise<void> | void, document: Document = globalThis.document): Promise<DiagramExportResult<{ readonly width: number; readonly height: number; readonly blob: Blob | null; readonly tiles: number }>> {
  const plan = createDiagramRasterPlan(svg, options);
  if (!plan.ok) {
    return plan;
  }
  const { width, height, tiles } = plan.value;
  const view = document.defaultView;
  if (!view) {
    return fail('render-source-required', 'Raster output needs a browser.');
  }
  const started = Date.now();
  const timeout = options.limits?.timeoutMs ?? LIMITS.timeoutMs;
  const check = (): DiagramExportResult<never> | null => {
    if (options.signal?.aborted) {
      return fail('cancelled', 'The export was cancelled.');
    }
    if (Date.now() - started > timeout) {
      return fail('timeout', 'The export took too long.');
    }
    return null;
  };
  const image = new view.Image();
  image.decoding = 'sync';
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized(svg.svg, width, height))}`;
  try {
    await image.decode();
  } catch {
    return fail('raster-failed', 'The browser could not draw the SVG.');
  }
  const stop = check();
  if (stop) {
    return stop;
  }
  const type = options.format === 'png' ? 'image/png' : 'image/jpeg';
  let single: Blob | null = null;
  for (const tile of tiles) {
    const canvas = document.createElement('canvas');
    canvas.width = tile.pixels.width;
    canvas.height = tile.pixels.height;
    const context = canvas.getContext('2d');
    if (!context) {
      return fail('raster-failed', 'The browser has no 2D canvas.');
    }
    if (options.background && options.background !== 'transparent') {
      context.fillStyle = options.background;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, -tile.pixels.x, -tile.pixels.y, width, height);
    if (tiles.length === 1 && isBlankDiagramCanvas(canvas)) {
      return fail('raster-blank', 'The image came out empty; the browser could not draw this content.');
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, options.format === 'jpeg' ? (options.quality ?? 0.92) : undefined));
    if (!blob) {
      return fail('raster-failed', 'The browser could not encode the image.');
    }
    const late = check();
    if (late) {
      return late;
    }
    if (consumer) {
      await consumer({ index: tile.index, row: tile.row, column: tile.column, pixels: tile.pixels, blob });
    }
    if (tiles.length === 1) {
      single = blob;
    }
  }
  return { ok: true, value: { width, height, blob: single, tiles: tiles.length }, diagnostics: [] };
}
