import type { DiagramBounds, DiagramMatrix, DiagramNode, DiagramPoint, DiagramSymbolRegistry } from '@tectra-ng/diagram/model';

/** Portable colours and type of a detached export: hex colours, `none` or `transparent`, one font family. */
export interface DiagramExportTheme {
  /** Fill of node bodies. */
  readonly nodeFill: string;
  /** Outline of node bodies. */
  readonly nodeStroke: string;
  /** Connector lines and markers. */
  readonly connector: string;
  /** Text. */
  readonly text: string;
  /** Background of the page and the halo behind connector labels. */
  readonly surface: string;
  /** Secondary text and container headers. */
  readonly muted: string;
  /** Font family of every text. */
  readonly fontFamily: string;
  /** Default font size. */
  readonly fontSize: number;
}

/** Paint of a primitive. */
export interface DiagramExportPaint {
  /** Fill colour, `none` by default. */
  readonly fill?: string;
  /** Stroke colour, `none` by default. */
  readonly stroke?: string;
  /** Stroke width in world units. */
  readonly strokeWidth?: number;
  /** Dash pattern. */
  readonly dash?: readonly number[];
  /** Opacity from 0 to 1. */
  readonly opacity?: number;
}

/** A drawing instruction of an export scene, in world units. */
export type DiagramExportPrimitive =
  | { readonly kind: 'group'; readonly transform?: DiagramMatrix; readonly opacity?: number; readonly href?: string; readonly children: readonly DiagramExportPrimitive[] }
  | (DiagramExportPaint & { readonly kind: 'rect'; readonly bounds: DiagramBounds; readonly radius?: number })
  | (DiagramExportPaint & { readonly kind: 'ellipse'; readonly bounds: DiagramBounds })
  | (DiagramExportPaint & { readonly kind: 'polygon'; readonly points: readonly DiagramPoint[] })
  | (DiagramExportPaint & { readonly kind: 'path'; readonly d: string; readonly cap?: 'butt' | 'round' | 'square' })
  | {
      readonly kind: 'text';
      readonly x: number;
      readonly y: number;
      readonly lines: readonly string[];
      readonly size: number;
      readonly color: string;
      readonly family: string;
      readonly weight?: number;
      readonly anchor?: 'start' | 'middle' | 'end';
      readonly baseline?: 'top' | 'middle' | 'bottom' | 'alphabetic';
      readonly angle?: number;
      readonly halo?: string;
    }
  | { readonly kind: 'image'; readonly bounds: DiagramBounds; readonly href: string };

/** What an adapter draws for a node type that has its own template. */
export interface DiagramExportAdapterContext {
  /** The node. */
  readonly node: DiagramNode;
  /** Width of the body. */
  readonly width: number;
  /** Height of the body. */
  readonly height: number;
  /** Theme of the export. */
  readonly theme: DiagramExportTheme;
}

/** Draws the body of a custom node type in node-local units (0, 0 is the top-left corner of the body). */
export type DiagramExportAdapter = (context: DiagramExportAdapterContext) => readonly DiagramExportPrimitive[];

/** A font embedded in exported SVG. */
export interface DiagramExportFont {
  /** Family name used by the text. */
  readonly family: string;
  /** Font data as a `data:` URL (WOFF2 or WOFF). */
  readonly src: string;
  /** Weight, 400 by default. */
  readonly weight?: number;
  /** Style, `normal` by default. */
  readonly style?: 'normal' | 'italic';
}

/** What an export includes and how it looks. */
export interface DiagramExportOptions {
  /** Pages to export; every page by default. */
  readonly pageIds?: readonly string[];
  /** Exports these saved records only. */
  readonly selection?: {
    /** Node and connector ids. */
    readonly ids: readonly string[];
    /** Includes the descendants of selected containers. */
    readonly descendants?: boolean;
    /** `selected` keeps the selected connectors, `between-selected` every connector between selected nodes. */
    readonly edges?: 'selected' | 'between-selected';
  };
  /** Space around the content, 0–65,536 world units; 8 by default. */
  readonly padding?: number;
  /** Output pixels per world unit, 0.001–1,000; 1 by default. */
  readonly scale?: number;
  /** Page background: a colour, `transparent`, or the theme surface by default. */
  readonly background?: string;
  /** Picks the built-in light or dark theme of a detached export; `light` by default. */
  readonly colorScheme?: 'light' | 'dark';
  /** Overrides of the theme. */
  readonly theme?: Partial<DiagramExportTheme>;
  /** Drawing of custom node types, by type. A custom type without an adapter fails the export. */
  readonly adapters?: Readonly<Record<string, DiagramExportAdapter>>;
  /** Symbols of `symbol` nodes. */
  readonly symbols?: DiagramSymbolRegistry | null;
  /** Turns image addresses into `data:` URLs; images without one fail the export. */
  readonly resourceProvider?: (href: string, signal?: AbortSignal) => Promise<string | null>;
  /** Fonts embedded in the SVG. */
  readonly fonts?: readonly DiagramExportFont[];
  /** `safe` makes `http`, `https` and `mailto` addresses in `data.href` of nodes into links; omitted by default. */
  readonly links?: 'omit' | 'safe';
  /** Cancels an export that waits for resources. */
  readonly signal?: AbortSignal;
}

/** A problem of an export. */
export interface DiagramExportDiagnostic {
  /** `error` stops the export, `warning` does not. */
  readonly severity: 'error' | 'warning';
  /** Machine-readable kind. */
  readonly code: string;
  /** What happened, in English. */
  readonly message: string;
}

/** Result of an export step. */
export type DiagramExportResult<T> = { readonly ok: true; readonly value: T; readonly diagnostics: readonly DiagramExportDiagnostic[] } | { readonly ok: false; readonly diagnostics: readonly DiagramExportDiagnostic[] };

/** One page of an export scene. */
export interface DiagramExportPage {
  /** Page id. */
  readonly id: string;
  /** Page name. */
  readonly name: string;
  /** The exported area in world units, padding included. */
  readonly bounds: DiagramBounds;
  /** Drawing instructions in paint order. */
  readonly primitives: readonly DiagramExportPrimitive[];
}

/** A portable description of what an export draws: plain data that can be serialized. */
export interface DiagramExportScene {
  /** Format version. */
  readonly version: 1;
  /** Background colour or `transparent`. */
  readonly background: string;
  /** Theme used. */
  readonly theme: DiagramExportTheme;
  /** Output pixels per world unit. */
  readonly scale: number;
  /** Embedded fonts. */
  readonly fonts: readonly DiagramExportFont[];
  /** Pages. */
  readonly pages: readonly DiagramExportPage[];
}

/** One exported SVG document. */
export interface DiagramSvgDocument {
  /** Page id. */
  readonly pageId: string;
  /** Page name. */
  readonly name: string;
  /** The document. */
  readonly svg: string;
  /** Width in output pixels. */
  readonly width: number;
  /** Height in output pixels. */
  readonly height: number;
  /** The exported area in world units. */
  readonly bounds: DiagramBounds;
}

/** Most of what an export may produce. */
export interface DiagramExportLimits {
  /** Most drawing instructions, 500,000. */
  readonly primitives?: number;
  /** Most bytes of one SVG document, 64,000,000. */
  readonly bytes?: number;
}

/** Options of PNG and JPEG output. */
export interface DiagramRasterOptions {
  /** `png` or `jpeg`. */
  readonly format: 'png' | 'jpeg';
  /** JPEG quality from 0 to 1, 0.92 by default; not for PNG. */
  readonly quality?: number;
  /** Background; JPEG needs an opaque colour, PNG may be `transparent`. Keeps the SVG background when omitted. */
  readonly background?: string;
  /** Output pixels per SVG pixel, 1 by default. */
  readonly scale?: number;
  /** `single` makes one image, `tiles` separate images of `tileSize`. */
  readonly mode?: 'single' | 'tiles';
  /** Tile edge in pixels, 1,024 by default. */
  readonly tileSize?: number;
  /** Ceilings. */
  readonly limits?: DiagramRasterLimits;
  /** Cancels the render. */
  readonly signal?: AbortSignal;
}

/** Ceilings of raster output. */
export interface DiagramRasterLimits {
  /** Longest side of one canvas, 8,192. */
  readonly surfaceAxis?: number;
  /** Pixels of one canvas, 16,777,216. */
  readonly surfacePixels?: number;
  /** Longest side of the whole image, 1,000,000. */
  readonly pageAxis?: number;
  /** Most tiles, 4,096. */
  readonly tiles?: number;
  /** Most time, 30,000 ms. */
  readonly timeoutMs?: number;
}

/** A rendered tile. */
export interface DiagramRasterTile {
  /** Tile number, row by row. */
  readonly index: number;
  /** Row. */
  readonly row: number;
  /** Column. */
  readonly column: number;
  /** Pixel rectangle in the whole image. */
  readonly pixels: DiagramBounds;
  /** The encoded image. */
  readonly blob: Blob;
}

/** Paper of a print. */
export interface DiagramPrintPaper {
  /** Width in millimetres before orientation, 50–1,200. */
  readonly widthMm: number;
  /** Height in millimetres before orientation, 50–1,200. */
  readonly heightMm: number;
}

/** Options of a print. */
export interface DiagramPrintOptions {
  /** Paper, A4 by default. */
  readonly paper?: DiagramPrintPaper;
  /** `portrait` by default; `landscape` swaps the paper sides. */
  readonly orientation?: 'portrait' | 'landscape';
  /** Margins in millimetres, 10 each by default, 0–100. */
  readonly marginsMm?: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
  /** `fit` scales every page onto one sheet, `actual` tiles it over sheets at `scale`. */
  readonly mode?: 'fit' | 'actual';
  /** CSS pixels per world unit in `actual` mode, 0.01–16; 1 by default. */
  readonly scale?: number;
  /** Most sheets, 256. */
  readonly maxSheets?: number;
}

/** One sheet of a print plan. */
export interface DiagramPrintSheet {
  /** Page id. */
  readonly pageId: string;
  /** Page name. */
  readonly pageName: string;
  /** Sheet number in the whole print. */
  readonly index: number;
  /** Row of the sheet on its page. */
  readonly row: number;
  /** Column of the sheet on its page. */
  readonly column: number;
  /** World area on the sheet. */
  readonly world: DiagramBounds;
  /** Millimetres per world unit. */
  readonly scale: number;
  /** The sheet as SVG sized in millimetres. */
  readonly svg: string;
}

/** Sheets of a print, made without a browser. */
export interface DiagramPrintPlan {
  /** Paper after orientation. */
  readonly paperMm: DiagramPrintPaper;
  /** Margins. */
  readonly marginsMm: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
  /** Printable area. */
  readonly printableMm: DiagramPrintPaper;
  /** Sheets in order. */
  readonly sheets: readonly DiagramPrintSheet[];
}

/** State of a prepared print. */
export type DiagramPrintState = 'ready' | 'requested' | 'printing' | 'closed';

/** A print document in an isolated frame. */
export interface DiagramPreparedPrint {
  /** The frame. */
  readonly frame: HTMLIFrameElement;
  /** Sheets. */
  readonly pageCount: number;
  /** Current state. */
  readonly state: () => DiagramPrintState;
  /** Opens the browser print dialog; call it from a user action. */
  print(): void;
  /** Removes the frame; safe to call twice. */
  close(): void;
}
