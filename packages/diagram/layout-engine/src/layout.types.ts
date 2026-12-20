import type { DiagramBounds, DiagramPoint } from '@tectra-ng/diagram/model';

/** Growth direction of a layout. */
export type DiagramLayoutDirection = 'down' | 'up' | 'right' | 'left';

/** Why a layout did not run or was not applied. */
export type DiagramLayoutDiagnosticCode = 'unsupported' | 'invalid-input' | 'budget' | 'constraint' | 'stale' | 'cancelled' | 'execution';

/** A problem found by a layout. */
export interface DiagramLayoutDiagnostic {
  /** Kind of problem. */
  readonly code: DiagramLayoutDiagnosticCode;
  /** What happened, in English. */
  readonly message: string;
  /** Records it is about. */
  readonly ids?: readonly string[];
}

/** Options of the force layout. */
export interface DiagramForceOptions {
  /** Seed of the random start, an unsigned 32-bit integer; 1 by default. */
  readonly seed?: number;
  /** Most iterations, 1–500; 150 by default. */
  readonly iterations?: number;
  /** Preferred connector length, 1–10,000; 120 by default. */
  readonly idealLength?: number;
  /** Stops early when the largest move of an iteration is below this, 0–10; 0.1 by default. */
  readonly convergence?: number;
}

/** Options of the bracket layout. */
export interface DiagramBracketOptions {
  /** Every entrant in seed-slot order. */
  readonly leafOrder?: readonly string[];
}

/** A partnership of the family layout. */
export interface DiagramFamilyUnion {
  /** The node between the partners. */
  readonly junctionId: string;
  /** One or two partners. */
  readonly partnerIds: readonly string[];
  /** Children of the union. */
  readonly childIds: readonly string[];
}

/** Options of the family layout. */
export interface DiagramFamilyOptions {
  /** Partnerships. */
  readonly unions: readonly DiagramFamilyUnion[];
}

/** Options of a structured layout, by kind. */
export type DiagramStructuredOptions =
  | {
      /** Cells of a grid. */
      readonly kind: 'grid';
      /** Rows, 1–2,000. */
      readonly rows: number;
      /** Columns, 1–2,000. */
      readonly columns: number;
      /** Cell of every unit, zero-based. */
      readonly slots: readonly { readonly id: string; readonly row: number; readonly column: number }[];
    }
  | {
      /** Events on a time axis. */
      readonly kind: 'timeline';
      /** Time at the axis start. */
      readonly origin: number;
      /** Canvas units per time unit, above 0 and at most 1,000,000. */
      readonly scale: number;
      /** Time and lane of every unit. */
      readonly events: readonly { readonly id: string; readonly time: number; readonly lane: number }[];
    }
  | {
      /** A path that turns at every row. */
      readonly kind: 'serpentine';
      /** Every unit in path order. */
      readonly order: readonly string[];
      /** Units per row, 1–2,000. */
      readonly wrap: number;
    }
  | {
      /** Explicit layers. */
      readonly kind: 'neural';
      /** Units of every layer. */
      readonly layers: readonly (readonly string[])[];
      /** `reject` reports connectors that go back or stay in a layer. */
      readonly recurrent?: 'allow' | 'reject';
    };

/** A cause of a fishbone branch. */
export interface DiagramFishboneCause {
  /** The cause node. */
  readonly id: string;
  /** Where it meets the branch. */
  readonly junctionId: string;
}

/** A branch of a fishbone. */
export interface DiagramFishboneBranch {
  /** Where the branch meets the spine. */
  readonly junctionId: string;
  /** The category node. */
  readonly categoryId: string;
  /** Causes, at most 32. */
  readonly causes: readonly DiagramFishboneCause[];
}

/** Options of a specialized layout, by kind. */
export type DiagramSpecializedOptions =
  | {
      /** An Archimedean spiral. */
      readonly kind: 'spiral';
      /** Every unit from the centre out. */
      readonly order: readonly string[];
      /** Turns clockwise. */
      readonly clockwise?: boolean;
    }
  | {
      /** Funnel stages stacked in order. */
      readonly kind: 'funnel';
      /** Every unit from the widest stage. */
      readonly order: readonly string[];
    }
  | {
      /** A cause-and-effect diagram. */
      readonly kind: 'fishbone';
      /** Start of the spine. */
      readonly tailId: string;
      /** The effect at the head. */
      readonly effectId: string;
      /** Branches, at most 128. */
      readonly branches: readonly DiagramFishboneBranch[];
    };

/** Options of the Venn layout. */
export interface DiagramVennOptions {
  /** Two or three circle nodes. */
  readonly sets: readonly string[];
  /** Region labels and the circles that contain them (`[]` is outside all), at most 24. */
  readonly members?: readonly { readonly id: string; readonly sets: readonly string[] }[];
  /** Space kept inside a circle edge, 0–1,000 and under a quarter of the radius; 8 by default. */
  readonly padding?: number;
}

/** What a layout run does. */
export interface DiagramLayoutOptions {
  /** Growth direction; `down` by default (`right` for Venn); not for force. */
  readonly direction?: DiagramLayoutDirection;
  /** Least space between ranks, 0–100,000; 64 by default. */
  readonly rankGap?: number;
  /** Least space between neighbours, 0–100,000; 32 by default (8 for Venn). */
  readonly nodeGap?: number;
  /** Least space between unconnected parts, 0–100,000; 96 by default. */
  readonly componentGap?: number;
  /** Keeps the current order (and, for force, the current positions) as the start. */
  readonly incremental?: boolean;
  /** Units that keep their exact position. */
  readonly pinnedIds?: readonly string[];
  /** Arranges the children of this expanded container instead of the page. */
  readonly parentId?: string;
  /** Sides of the root's children in a mind map. */
  readonly branchSides?: Readonly<Record<string, 'primary' | 'opposite'>>;
  /** Force options. */
  readonly force?: DiagramForceOptions;
  /** Bracket options. */
  readonly bracket?: DiagramBracketOptions;
  /** Family options. */
  readonly family?: DiagramFamilyOptions;
  /** Structured options. */
  readonly structured?: DiagramStructuredOptions;
  /** Specialized options. */
  readonly specialized?: DiagramSpecializedOptions;
  /** Venn options. */
  readonly venn?: DiagramVennOptions;
}

/** A node that moves as one piece: a top-level node of the scope with its descendants. */
export interface DiagramLayoutUnit {
  /** Node id. */
  readonly id: string;
  /** Box around the body, its descendants and ports, in the scope frame. */
  readonly footprint: DiagramBounds;
  /** Kept in place (pinned, locked or not movable). */
  readonly fixed: boolean;
  /** Node type. */
  readonly type: string;
  /** Rotation in degrees. */
  readonly rotation: number;
  /** Body bounds in the scope frame (without descendants). */
  readonly body: DiagramBounds;
  /** Plain ellipse with no ports or children (a Venn circle). */
  readonly ellipse: boolean;
  /** Plain rectangle with no children (a Venn region label). */
  readonly rectangle: boolean;
}

/** A connector between two units. */
export interface DiagramLayoutEdge {
  /** Connector id. */
  readonly id: string;
  /** Source unit. */
  readonly source: string;
  /** Target unit. */
  readonly target: string;
  /** Position of the source port along the source footprint, 0–1, when the end uses a port. */
  readonly sourceOrder?: number;
  /** Position of the target port along the target footprint, 0–1, when the end uses a port. */
  readonly targetOrder?: number;
  /** Largest label of the connector. */
  readonly label?: { readonly width: number; readonly height: number };
}

/** Everything a provider reads: captured once and never changed. */
export interface DiagramLayoutInput {
  /** Format version. */
  readonly version: 1;
  /** Request id; the result must repeat it. */
  readonly requestId: string;
  /** Store revision it was captured at. */
  readonly revision: number;
  /** Page id. */
  readonly pageId: string;
  /** Options of the run. */
  readonly options: DiagramLayoutOptions;
  /** Units in model order. */
  readonly units: readonly DiagramLayoutUnit[];
  /** Connectors between units, in model order. */
  readonly edges: readonly DiagramLayoutEdge[];
  /** The container whose children are arranged, with its padded inner box when it keeps a fixed size. */
  readonly container?: { readonly id: string; readonly inner: DiagramBounds | null };
}

/** Progress of a running layout. */
export interface DiagramLayoutProgress {
  /** Phase name, for example `ranks` or `forces`. */
  readonly phase: string;
  /** Steps done in the phase. */
  readonly completed: number;
  /** Steps of the phase. */
  readonly total: number;
}

/** What a provider returns. */
export interface DiagramLayoutResult {
  /** Format version. */
  readonly version: 1;
  /** The request id of the input. */
  readonly requestId: string;
  /** Top-left corner of the footprint of every unit. */
  readonly positions: readonly { readonly id: string; readonly x: number; readonly y: number }[];
  /** Problems; any problem rejects the result. */
  readonly diagnostics: readonly DiagramLayoutDiagnostic[];
  /** Connectors laid out against their direction to break cycles (metadata only). */
  readonly reversedEdges?: readonly string[];
}

/** What a provider can do. */
export interface DiagramLayoutCapabilities {
  /** Directions it accepts. */
  readonly directions: readonly DiagramLayoutDirection[];
  /** Accepts cycles. */
  readonly cycles: boolean;
  /** Accepts unconnected parts. */
  readonly disconnected: boolean;
  /** Containers move as rigid units of one scope. */
  readonly compounds: 'rigid-scoped';
  /** Uses measured sizes. */
  readonly measuredBodies: boolean;
  /** Reads port order and connector labels. */
  readonly portsAndLabels: boolean;
  /** Accepts pinned units. */
  readonly pinned: boolean;
  /** Accepts `incremental`. */
  readonly incremental: boolean;
  /** Most units. */
  readonly maxUnits: number;
  /** Most connectors. */
  readonly maxEdges: number;
}

/** A layout algorithm: a generator that reports progress and returns positions; it never writes to the store. */
export interface DiagramLayoutProvider {
  /** Provider id. */
  readonly id: string;
  /** What it can do. */
  readonly capabilities: DiagramLayoutCapabilities;
  /** Option keys it reads besides the shared ones. */
  readonly optionKeys: readonly (keyof DiagramLayoutOptions)[];
  /** Starts a run. */
  create(input: DiagramLayoutInput): Generator<DiagramLayoutProgress, DiagramLayoutResult, void>;
}

/** A running job of an executor. */
export interface DiagramLayoutJob {
  /** Settles with the provider's result, or rejects with an `Error` whose `name` is a diagnostic code. */
  readonly result: Promise<DiagramLayoutResult>;
  /** Stops the job. */
  cancel(): void;
}

/** Runs a provider on an input. */
export type DiagramLayoutExecutor = (provider: DiagramLayoutProvider, input: DiagramLayoutInput, progress: (progress: DiagramLayoutProgress) => void) => DiagramLayoutJob;

/** Status of a layout controller. */
export type DiagramLayoutStatus = 'idle' | 'running' | 'committed' | 'noop' | 'pending' | 'cancelled' | 'failed';

/** State of a layout controller. */
export interface DiagramLayoutState {
  /** Status. */
  readonly status: DiagramLayoutStatus;
  /** Id of the current or last run. */
  readonly requestId?: string;
  /** Problems of the last run. */
  readonly diagnostics: readonly DiagramLayoutDiagnostic[];
  /** Id of the committed or proposed transaction. */
  readonly transaction?: string;
  /** Progress while running. */
  readonly progress?: DiagramLayoutProgress;
  /** Connectors laid out against their direction. */
  readonly reversedEdges?: readonly string[];
}

/** One stage of a funnel. */
export interface DiagramFunnelStageInput {
  /** Stage id. */
  readonly id: string;
  /** Value: not negative, never growing, the first above 0. */
  readonly value: number;
}

/** Input of `createDiagramFunnelGeometry`. */
export interface DiagramFunnelGeometryOptions {
  /** 1–200 stages. */
  readonly stages: readonly DiagramFunnelStageInput[];
  /** Width of the first stage. */
  readonly maxWidth: number;
  /** Width of the narrowest end. */
  readonly minWidth: number;
  /** Height of every stage, 1–10,000. */
  readonly stageHeight: number;
  /** Space between stages, 0–10,000; 24 by default. */
  readonly gap?: number;
  /** Inset of the label box, 8 by default. */
  readonly padding?: number;
  /** Direction the funnel narrows to; `down` by default. */
  readonly direction?: DiagramLayoutDirection;
}

/** One stage of a funnel geometry. */
export interface DiagramFunnelStage {
  /** Stage id. */
  readonly id: string;
  /** Stage value. */
  readonly value: number;
  /** Bounds of the stage node. */
  readonly bounds: DiagramBounds;
  /** Outline in node-local coordinates. */
  readonly polygon: readonly DiagramPoint[];
  /** Label box in node-local coordinates. */
  readonly labelBounds: DiagramBounds;
  /** Width where the stage starts. */
  readonly entry: number;
  /** Width where the stage ends. */
  readonly exit: number;
}

/** Result of `createDiagramFunnelGeometry`. */
export type DiagramFunnelGeometry = { readonly ok: true; readonly stages: readonly DiagramFunnelStage[] } | { readonly ok: false; readonly message: string };
