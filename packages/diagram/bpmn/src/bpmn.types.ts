/** Loop marker of an activity. */
export type DiagramBpmnLoop = 'standard' | 'parallel' | 'sequential';

/** Kind of task. */
export type DiagramBpmnTaskType = 'none' | 'user' | 'service' | 'script' | 'send' | 'receive' | 'manual' | 'business-rule';

/** Trigger or result of an event. */
export type DiagramBpmnEventDefinition = 'none' | 'message' | 'timer' | 'error' | 'signal' | 'escalation' | 'conditional' | 'compensation' | 'link' | 'terminate' | 'cancel' | 'multiple';

/** Kind of gateway. */
export type DiagramBpmnGatewayType = 'exclusive' | 'inclusive' | 'parallel' | 'event-based' | 'complex';

/** Data of a BPMN element node. */
export type DiagramBpmnElement =
  | { readonly kind: 'task'; readonly name: string; readonly task: DiagramBpmnTaskType; readonly loop?: DiagramBpmnLoop; readonly compensation?: boolean }
  | { readonly kind: 'subprocess'; readonly name: string; readonly expanded?: boolean; readonly event?: boolean; readonly transaction?: boolean; readonly loop?: DiagramBpmnLoop; readonly compensation?: boolean }
  | { readonly kind: 'call'; readonly name: string; readonly calledElement?: string; readonly loop?: DiagramBpmnLoop }
  | { readonly kind: 'event'; readonly name: string; readonly position: 'start' | 'intermediate' | 'end' | 'boundary'; readonly definition: DiagramBpmnEventDefinition; readonly throwing?: boolean; readonly interrupting?: boolean }
  | { readonly kind: 'gateway'; readonly name: string; readonly gateway: DiagramBpmnGatewayType }
  | { readonly kind: 'data-object'; readonly name: string; readonly collection?: boolean; readonly direction?: 'input' | 'output' }
  | { readonly kind: 'data-store'; readonly name: string }
  | { readonly kind: 'annotation'; readonly text: string }
  | { readonly kind: 'group'; readonly name: string };

/** Data of a BPMN connector. */
export type DiagramBpmnFlow =
  | { readonly kind: 'sequence'; readonly name?: string; readonly condition?: string; readonly default?: boolean }
  | { readonly kind: 'message'; readonly name?: string }
  | { readonly kind: 'association'; readonly directed?: boolean }
  | { readonly kind: 'data-association' };
