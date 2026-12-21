import type { TxDiagramTranslations } from '@tectra-ng/core/i18n/types';
import type { DiagramBounds, DiagramNode, DiagramSceneNode } from '@tectra-ng/diagram/model';

/** Parts of the diagram canvas that take `pt` classes and styles. */
export type TxDiagramPart = 'root' | 'grid' | 'world' | 'node' | 'shape' | 'content' | 'label' | 'port' | 'connector' | 'connectorLabel' | 'status';

/** Paint order of connectors among node bodies: behind child bodies (`below`), above their own ends (`endpoint`) or over every body of the layer (`above`). */
export type TxDiagramEdgeLayer = 'below' | 'endpoint' | 'above';

/** Context of a node template. */
export interface TxDiagramNodeContext {
  /** The saved node. */
  readonly $implicit: DiagramNode;
  /** The saved node. */
  readonly node: DiagramNode;
  /** The node as drawn: boxes, transform, ports, visibility. */
  readonly geometry: DiagramSceneNode;
  /** Whether the node is selected. */
  readonly selected: boolean;
  /** Current zoom of the canvas, for content that keeps a readable size. */
  readonly zoom: number;
}

/** Texts a diagram renders for assistive technology; `text` on `tx-diagram` overrides them per diagram. */
export type TxDiagramText = Pick<
  TxDiagramTranslations,
  | 'diagramLabel'
  | 'diagramInstructions'
  | 'diagramStatus'
  | 'diagramSelected'
  | 'diagramConnection'
  | 'diagramFreePoint'
  | 'diagramPort'
  | 'diagramUnavailable'
  | 'diagramResizeNw'
  | 'diagramResizeNe'
  | 'diagramResizeSe'
  | 'diagramResizeSw'
  | 'diagramRotate'
  | 'diagramEditText'
  | 'diagramConnectPort'
  | 'diagramHandleSource'
  | 'diagramHandleTarget'
  | 'diagramHandleBend'
  | 'diagramHandleInsert'
  | 'diagramHandleSegment'
  | 'diagramHandleControl1'
  | 'diagramHandleControl2'
  | 'diagramResizeLane'
  | 'diagramMoveLane'
  | 'diagramOpenLink'
>;

/** Header geometry of a pool or lane node, in node-local units. */
export interface TxDiagramBand {
  /** Header box, or `null` when hidden. */
  readonly header: DiagramBounds | null;
  /** Title shown in the header. */
  readonly title: string;
  /** Whether the header text runs vertically. */
  readonly vertical: boolean;
  /** Phase headers of a pool. */
  readonly phases: readonly { readonly id: string; readonly header: DiagramBounds; readonly title: string }[];
  /** Whether a lane is collapsed. */
  readonly collapsed: boolean;
  /** Whether phase header text runs vertically (vertical pools). */
  readonly phaseVertical?: boolean;
}

/** Context of a template of custom port controls. */
export interface TxDiagramNodePortsContext {
  /** The saved node. */
  readonly $implicit: DiagramNode;
  /** The node as drawn; `ports` lists the ports with their resolved positions. */
  readonly geometry: DiagramSceneNode;
  /** Whether connections can start or end here now (the Connect tool is on or the node is selected). */
  readonly active: boolean;
}

/** Where copied diagram content goes instead of the system clipboard. */
export interface TxDiagramClipboardTransport {
  /** Stores clipboard text; a rejected promise keeps a cut from deleting. */
  write(text: string): Promise<void>;
  /** Reads clipboard text. */
  read(): Promise<string>;
}

/** How many views a canvas keeps mounted; everything else is drawn as one light SVG. */
export interface TxDiagramVirtualization {
  /** Most node views, 160. */
  readonly nodes?: number;
  /** Most connector views, 300. */
  readonly connectors?: number;
  /** Canvas pixels mounted around the visible area, 160. */
  readonly overscan?: number;
  /** Extra canvas pixels before a mounted view is dropped, 96. */
  readonly hysteresis?: number;
  /** Below this zoom only pinned items get views (overview), 0.35. */
  readonly overviewZoom?: number;
}
