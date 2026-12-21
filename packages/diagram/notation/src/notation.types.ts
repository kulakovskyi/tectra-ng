import type { DiagramModel, DiagramNotationIssue, DiagramNotationModule, DiagramStore } from '@tectra-ng/diagram/model';

/** One field of a notation form. */
export type DiagramNotationField =
  | {
      /** A line of text. */
      readonly kind: 'text';
      /** Key of the field. */
      readonly key: string;
      /** Visible label. */
      readonly label: string;
      /** Current value. */
      readonly value: string;
      /** Several lines. */
      readonly multiline?: boolean;
    }
  | {
      /** One of several values. */
      readonly kind: 'select';
      /** Key of the field. */
      readonly key: string;
      /** Visible label. */
      readonly label: string;
      /** Current value. */
      readonly value: string;
      /** Choices. */
      readonly options: readonly { readonly label: string; readonly value: string }[];
    }
  | {
      /** On or off. */
      readonly kind: 'toggle';
      /** Key of the field. */
      readonly key: string;
      /** Visible label. */
      readonly label: string;
      /** Current value. */
      readonly value: boolean;
    }
  | {
      /** Rows of their own fields, for example the fields of an entity. */
      readonly kind: 'list';
      /** Key of the field. */
      readonly key: string;
      /** Visible label. */
      readonly label: string;
      /** Label of the add button. */
      readonly addLabel: string;
      /** Rows. */
      readonly items: readonly { readonly id: string; readonly label: string; readonly fields: readonly DiagramNotationField[] }[];
    };

/** The form of one record of a notation. */
export interface DiagramNotationForm {
  /** Heading, for example `Entity` or `Task`. */
  readonly title: string;
  /** Fields in order. */
  readonly fields: readonly DiagramNotationField[];
  /** Completeness warnings of the record. */
  readonly warnings: readonly string[];
}

/** Result of a notation edit. */
export interface DiagramNotationEditResult {
  /** Outcome of the transaction. */
  readonly status: 'committed' | 'pending' | 'noop' | 'rejected';
  /** Why it was rejected. */
  readonly message?: string;
  /** Ids of records the edit created. */
  readonly createdIds?: readonly string[];
}

/** Everything the notation inspector needs: the rules, the form of a record and its edits. */
export interface DiagramNotationDefinition {
  /** Module id, as in the store. */
  readonly id: string;
  /** The notation module to install in the store. */
  readonly module: DiagramNotationModule;
  /** The form of a record, or `null` when it is not part of this notation. */
  form(model: DiagramModel, id: string): DiagramNotationForm | null;
  /** Changes one field; `path` is `[key]` or `[list, itemId, key]`. One transaction. */
  change(store: DiagramStore, id: string, path: readonly string[], value: string | boolean): DiagramNotationEditResult;
  /** Adds a row to a list field. */
  add?(store: DiagramStore, id: string, list: string): DiagramNotationEditResult;
  /** Removes a row of a list field. */
  remove?(store: DiagramStore, id: string, list: string, item: string): DiagramNotationEditResult;
  /** Moves a row of a list field by `offset`. */
  move?(store: DiagramStore, id: string, list: string, item: string, offset: number): DiagramNotationEditResult;
  /** Completeness warnings of the whole model. */
  warnings?(model: DiagramModel): readonly DiagramNotationIssue[];
}
