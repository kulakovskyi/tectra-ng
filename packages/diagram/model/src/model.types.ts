/** A JSON value that a diagram can store: no functions, `undefined`, cycles or non-finite numbers. */
export type DiagramJsonValue = null | boolean | number | string | readonly DiagramJsonValue[] | DiagramJsonObject;

/** A JSON object with string keys, used for `data` and `extensions`. */
export interface DiagramJsonObject {
  readonly [key: string]: DiagramJsonValue;
}

/** A point in world units (or the local space of the owner, where a field says so). */
export interface DiagramPoint {
  /** Horizontal position, grows to the right. */
  readonly x: number;
  /** Vertical position, grows down. */
  readonly y: number;
}

/** An axis-aligned rectangle: top-left corner and size. */
export interface DiagramBounds {
  /** Left edge. */
  readonly x: number;
  /** Top edge. */
  readonly y: number;
  /** Width, greater than zero for nodes. */
  readonly width: number;
  /** Height, greater than zero for nodes. */
  readonly height: number;
}

/** Fields every record has. */
export interface DiagramRecord {
  /** Id unique in the whole model, ports and labels included: 1–128 of `A–Z a–z 0–9 . _ : -`, starting with a letter or digit. */
  readonly id: string;
  /** Application data, kept as is. */
  readonly data?: DiagramJsonObject;
  /** Data of extensions (symbols, notations, data binding), keyed by the extension. */
  readonly extensions?: DiagramJsonObject;
}

/** A page: its own canvas with its own layers. */
export interface DiagramPage extends DiagramRecord {
  /** Name shown in the page switcher. */
  readonly name: string;
}

/** A layer of a page; the order of layers is their paint order. */
export interface DiagramLayer extends DiagramRecord {
  /** Page the layer belongs to. */
  readonly pageId: string;
  /** Name shown in the layer list. */
  readonly name: string;
  /** `false` hides the layer and everything on it. */
  readonly visible?: boolean;
  /** `true` blocks edits of everything on the layer. */
  readonly locked?: boolean;
}

/** Where a node or connector lives. */
export interface DiagramOwnership {
  /** Page of the record. */
  readonly pageId: string;
  /** Layer of that page. */
  readonly layerId: string;
  /** Owning node; bounds and points are then local to it. */
  readonly parentId?: string;
}

/** How a port position is read: node-local units (`fixed`) or fractions of the node size (`dynamic`). */
export type DiagramPortMode = 'fixed' | 'dynamic';

/** Which ends a port accepts: the target end (`input`), the source end (`output`) or both. */
export type DiagramPortDirection = 'input' | 'output' | 'both';

/** A connection point on a node. */
export interface DiagramPort {
  /** Id unique in the model. */
  readonly id: string;
  /** Node-local position, or fractions 0–1 of the node size in `dynamic` mode. */
  readonly position: DiagramPoint;
  /** Position mode, `fixed` when omitted. */
  readonly mode?: DiagramPortMode;
  /** Accepted end, `both` when omitted. */
  readonly direction?: DiagramPortDirection;
  /** Compatibility tag: two ports with tags connect only when the tags match. */
  readonly connectionType?: string;
  /** Most connector ends the port takes; a self loop counts twice. */
  readonly capacity?: number;
  /** Application data; `title` names the port for assistive technology. */
  readonly data?: DiagramJsonObject;
}

/** Font of a label; omitted fields inherit the theme. */
export interface DiagramFont {
  /** Font family name. */
  readonly family?: string;
  /** Size in world units. */
  readonly size?: number;
  /** Weight 1–1000. */
  readonly weight?: number;
  /** Opaque colour `#RGB` or `#RRGGBB`. */
  readonly color?: string;
}

/** How a label on a connector turns with the path. */
export type DiagramLabelRotation = 'none' | 'tangent' | 'upright';

/** Place of a label along a connector path. */
export interface DiagramLabelPath {
  /** Share of the path length, 0–1. */
  readonly fraction: number;
  /** Shift along the path normal in world units. */
  readonly offset?: number;
  /** Shift along the path direction in world units. */
  readonly tangentOffset?: number;
  /** Turn with the path, `none` when omitted. */
  readonly rotate?: DiagramLabelRotation;
}

/** Horizontal alignment of a label at its anchor. */
export type DiagramLabelAlign = 'start' | 'center' | 'end';

/** Vertical alignment of a label at its anchor. */
export type DiagramLabelVerticalAlign = 'baseline' | 'top' | 'middle' | 'bottom';

/** Whether a label paints with its owner (`owner`) or above the entities of its layer (`layer`). */
export type DiagramStacking = 'owner' | 'layer';

/** Text placed on a node or a connector. */
export interface DiagramLabel {
  /** Id unique in the model. */
  readonly id: string;
  /** Text; line breaks are kept. */
  readonly text: string;
  /** Anchor in the owner's local space. */
  readonly position: DiagramPoint;
  /** `centered-inside` centres the label in the node and clips it to the shape (nodes only). */
  readonly layout?: 'centered-inside';
  /** Horizontal alignment, `start` when omitted. */
  readonly align?: DiagramLabelAlign;
  /** Vertical alignment, `baseline` when omitted. */
  readonly verticalAlign?: DiagramLabelVerticalAlign;
  /** Rotation in degrees. */
  readonly rotation?: number;
  /** Font; omitted fields inherit the theme. */
  readonly font?: DiagramFont;
  /** Paint order of the label. */
  readonly stacking?: DiagramStacking;
  /** Place along the path (connectors only). */
  readonly path?: DiagramLabelPath;
}

/** Child placement rules of a container node. */
export interface DiagramContainer {
  /** `fixed` keeps the authored size; `children` grows around the children. */
  readonly sizing?: 'fixed' | 'children';
  /** Space between the container edge and its children. */
  readonly padding?: number;
  /** Smallest width when sized by children. */
  readonly minWidth?: number;
  /** Smallest height when sized by children. */
  readonly minHeight?: number;
  /** Clips the paint and picking of descendants to the container shape. */
  readonly clip?: boolean;
  /** `inside` rejects children placed outside the padded boundary. */
  readonly containment?: 'none' | 'inside';
  /** Hides descendants; boundary connectors dock on the container. */
  readonly collapsed?: boolean;
}

/** Side of a node border. */
export type DiagramSide = 'top' | 'right' | 'bottom' | 'left';

/** A node attached to the border of its parent (boundary events). */
export interface DiagramAttachment {
  /** Host node, the same as `parentId`. */
  readonly nodeId: string;
  /** Border side of the host. */
  readonly side: DiagramSide;
  /** Share of that side, 0–1. */
  readonly offset: number;
}

/** A link from a node to another page or a node on it. */
export interface DiagramPageReference {
  /** Target page. */
  readonly pageId: string;
  /** Target node on that page. */
  readonly nodeId?: string;
}

/** A row of a compartment (fields, attributes, operations). */
export interface DiagramCompartmentRow {
  /** Id unique in the model. */
  readonly id: string;
  /** Text of the row. */
  readonly text: string;
  /** Bold text. */
  readonly bold?: boolean;
  /** Italic text. */
  readonly italic?: boolean;
  /** Underlined text. */
  readonly underline?: boolean;
  /** Port of the node anchored at the left end of the row. */
  readonly leftPortId?: string;
  /** Port of the node anchored at the right end of the row. */
  readonly rightPortId?: string;
}

/** A titled list of rows inside a node. */
export interface DiagramCompartment {
  /** Id unique in the model. */
  readonly id: string;
  /** Heading of the compartment. */
  readonly title?: string;
  /** Second heading line. */
  readonly subtitle?: string;
  /** Bold heading. */
  readonly emphasis?: boolean;
  /** Shows the heading only; row ports move to it. */
  readonly collapsed?: boolean;
  /** Rows in order. */
  readonly rows: readonly DiagramCompartmentRow[];
}

/** A lane of a pool; its id is the id of the lane container node. */
export interface DiagramLane {
  /** Id of the lane node. */
  readonly id: string;
  /** Lane name in its header. */
  readonly name: string;
  /** Size across the pool, at least 32. */
  readonly size: number;
  /** Smallest size when resized. */
  readonly minSize?: number;
  /** Shows a 32-unit strip; content unmounts. */
  readonly collapsed?: boolean;
}

/** A phase of a pool, crossing every lane. */
export interface DiagramPhase {
  /** Id unique in the model. */
  readonly id: string;
  /** Phase name in its header. */
  readonly name: string;
  /** Size along the pool, at least 32. */
  readonly size: number;
  /** Smallest size when resized. */
  readonly minSize?: number;
}

/** A pool of lanes and phases (swimlanes). */
export interface DiagramPool {
  /** `horizontal` stacks lanes from top to bottom; `vertical` from left to right. */
  readonly orientation: 'horizontal' | 'vertical';
  /** Side of the pool header. */
  readonly headerPosition?: 'top' | 'left';
  /** Pool header size, 32 when omitted; 0 hides it. */
  readonly headerSize?: number;
  /** Lane header size, 80 when omitted; 0 hides it. */
  readonly laneHeaderSize?: number;
  /** Phase header size, 28 when omitted; 0 hides it. */
  readonly phaseHeaderSize?: number;
  /** Content length along the lanes when there are no phases. */
  readonly length?: number;
  /** Lanes in order, at least one. */
  readonly lanes: readonly DiagramLane[];
  /** Phases in order. */
  readonly phases?: readonly DiagramPhase[];
}

/** A shape on the canvas. */
export interface DiagramNode extends DiagramRecord, DiagramOwnership {
  /** Node type: a built-in shape, `symbol`, `container`, `pool`, `lane` or an application type with its own template. */
  readonly type: string;
  /** Bounds in the parent's local space (page world without a parent). */
  readonly bounds: DiagramBounds;
  /** Rotation about the centre in degrees, clockwise. */
  readonly rotation: number;
  /** Connection points. */
  readonly ports: readonly DiagramPort[];
  /** Text on the node. */
  readonly labels: readonly DiagramLabel[];
  /** Makes the node a container for children. */
  readonly container?: DiagramContainer;
  /** A visual frame: border-only picking, no children, ports or connections. */
  readonly frame?: boolean;
  /** Attachment to the border of the parent. */
  readonly attachment?: DiagramAttachment;
  /** Link to another page or node. */
  readonly link?: DiagramPageReference;
  /** Row lists (ER entities, UML classes). */
  readonly compartments?: readonly DiagramCompartment[];
  /** Makes the node a pool of lanes. */
  readonly pool?: DiagramPool;
  /** Pool of a lane node. */
  readonly laneOf?: string;
  /** Phase of a node placed in a lane. */
  readonly phaseId?: string;
}

/** End of a connector: a node (and its port) or a free point. */
export type DiagramEndpoint =
  | { readonly kind: 'node'; readonly nodeId: string; readonly portId?: string }
  | { readonly kind: 'point'; readonly point: DiagramPoint };

/** Path geometry of a connector. */
export type DiagramConnectorType = 'straight' | 'polyline' | 'orthogonal' | 'bezier';

/** Marker drawn at a connector end. */
export type DiagramDecoratorKind =
  | 'arrow'
  | 'open-arrow'
  | 'diamond'
  | 'open-diamond'
  | 'circle'
  | 'open-circle'
  | 'slash'
  | 'hollow-triangle'
  | 'hollow-diamond'
  | 'crow-foot';

/** Cardinality of a crow's foot marker; the maximum sits next to the entity. */
export type DiagramCardinality = '0..1' | '1..1' | '0..many' | '1..many';

/** A marker at a connector end. */
export interface DiagramDecorator {
  /** Marker shape. */
  readonly kind: DiagramDecoratorKind;
  /** Size in world units, at least 0.01. */
  readonly size: number;
  /** Cardinality, required by `crow-foot` and allowed only there. */
  readonly cardinality?: DiagramCardinality;
}

/** Two control points of a single cubic span. */
export interface DiagramBezierControls {
  /** Control point near the source. */
  readonly control1: DiagramPoint;
  /** Control point near the target. */
  readonly control2: DiagramPoint;
}

/** A small upright graphic at the middle of a connector path. */
export interface DiagramMidpointAdornment {
  /** Closed outline, 3–32 points relative to the midpoint, each coordinate within ±256. */
  readonly outline: readonly DiagramPoint[];
  /** Open strokes, up to 16 of 2–32 points. */
  readonly strokes?: readonly (readonly DiagramPoint[])[];
  /** Fill of the outline from the theme: the canvas surface, a muted tone or the colour of the line. */
  readonly fill: 'surface' | 'muted' | 'line';
  /** `path` turns the outline and strokes with the path at the midpoint: x runs along the path, y across it. */
  readonly align?: 'path';
}

/** Cap of the connector stroke. */
export type DiagramLineCap = 'butt' | 'round' | 'square';

/** A line between two endpoints. */
export interface DiagramConnector extends DiagramRecord, DiagramOwnership {
  /** Path geometry. */
  readonly type: DiagramConnectorType;
  /** Start end. */
  readonly source: DiagramEndpoint;
  /** Finish end. */
  readonly target: DiagramEndpoint;
  /** Authored bends in the connector's local space. */
  readonly waypoints: readonly DiagramPoint[];
  /** Text on the connector. */
  readonly labels: readonly DiagramLabel[];
  /** Explicit Bézier controls of a single span (no waypoints). */
  readonly controls?: DiagramBezierControls;
  /** Dash pattern: 1–8 lengths of 0–64 world units, at least one above zero. */
  readonly strokeDash?: readonly number[];
  /** Stroke cap, `butt` when omitted. */
  readonly lineCap?: DiagramLineCap;
  /** Rounds the bends of polyline and orthogonal paths with this radius, 0–200 world units; square bends when omitted. */
  readonly cornerRadius?: number;
  /** Marker at the source end. */
  readonly sourceDecorator?: DiagramDecorator;
  /** Marker at the target end. */
  readonly targetDecorator?: DiagramDecorator;
  /** Graphic at the middle of the path. */
  readonly midpointAdornment?: DiagramMidpointAdornment;
  /** Paint order of the connector. */
  readonly stacking?: DiagramStacking;
}

/** A complete, validated diagram document (schema version 1). */
export interface DiagramModel extends DiagramRecord {
  /** Version of the document schema. */
  readonly schemaVersion: 1;
  /** Pages in order. */
  readonly pages: readonly DiagramPage[];
  /** Layers of every page in paint order. */
  readonly layers: readonly DiagramLayer[];
  /** Nodes in paint order. */
  readonly nodes: readonly DiagramNode[];
  /** Connectors in paint order. */
  readonly connectors: readonly DiagramConnector[];
}

/** Name of a record collection of the model. */
export type DiagramCollection = 'pages' | 'layers' | 'nodes' | 'connectors';

/** Record type of each collection. */
export interface DiagramCollectionRecords {
  /** Pages. */
  readonly pages: DiagramPage;
  /** Layers. */
  readonly layers: DiagramLayer;
  /** Nodes. */
  readonly nodes: DiagramNode;
  /** Connectors. */
  readonly connectors: DiagramConnector;
}

/** A page in short input; its first layer is added when it has none. */
export type DiagramPageInput = DiagramPage;

/** A layer in short input; `pageId` may be omitted while the model has one page. */
export type DiagramLayerInput = Omit<DiagramLayer, 'pageId'> & { readonly pageId?: string };

/** A node in short input: page, layer, rotation, ports and labels may be omitted. */
export type DiagramNodeInput = Omit<DiagramNode, 'pageId' | 'layerId' | 'rotation' | 'ports' | 'labels'> & {
  readonly pageId?: string;
  readonly layerId?: string;
  readonly rotation?: number;
  readonly ports?: readonly DiagramPort[];
  readonly labels?: readonly DiagramLabel[];
};

/** A connector in short input: page, layer, waypoints and labels may be omitted. */
export type DiagramConnectorInput = Omit<DiagramConnector, 'pageId' | 'layerId' | 'waypoints' | 'labels'> & {
  readonly pageId?: string;
  readonly layerId?: string;
  readonly waypoints?: readonly DiagramPoint[];
  readonly labels?: readonly DiagramLabel[];
};

/** A diagram as written by hand: only `nodes` is required; pages, layers and ownership are filled in. */
export interface DiagramModelInput {
  /** Must be 1 when given. */
  readonly schemaVersion?: 1;
  /** Document id, `diagram` when omitted. */
  readonly id?: string;
  /** Pages; one page is added when there are none. */
  readonly pages?: readonly DiagramPageInput[];
  /** Layers; every page without one gets a layer. */
  readonly layers?: readonly DiagramLayerInput[];
  /** Nodes. */
  readonly nodes: readonly DiagramNodeInput[];
  /** Connectors. */
  readonly connectors?: readonly DiagramConnectorInput[];
  /** Application data. */
  readonly data?: DiagramJsonObject;
  /** Data of extensions. */
  readonly extensions?: DiagramJsonObject;
}
