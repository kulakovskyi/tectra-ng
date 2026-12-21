import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
  model,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { formatMessage } from '@tectra-ng/core/i18n';
import { TxStyleLoader } from '@tectra-ng/core/styles';
import { TxDiagram, injectDiagramTranslations } from '@tectra-ng/diagram';
import { type DiagramBounds, diagramRecordName } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';
import { TxToggleButton } from '@tectra-ng/ui/toggle-button';
import { type TxTreeNode, TxTree } from '@tectra-ng/ui/tree';
import { injectDiagramTarget } from './diagram-target';
import { TxDiagramEditorStyles } from './editor-styles';
import { injectTokens } from '@tectra-ng/core/config';
import { EDITOR_THEME } from './editor.theme';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { EDITOR_ICON_DEFAULTS } from './editor.icons';

function loadStyles(): void {
  inject(TxStyleLoader).load(TxDiagramEditorStyles);
}

/** Page switcher with add and remove; `page` is two-way, bind it to `pageId` of the diagram. */
@Component({
  selector: 'tx-diagram-pages',
  imports: [TxSelectButton, TxButton, FormsModule],
  template: `
    <tx-select-button
      size="small"
      [ariaLabel]="texts().diagramPages"
      [options]="pages()"
      optionLabel="name"
      optionValue="id"
      [allowEmpty]="false"
      [ngModel]="current()"
      (ngModelChange)="page.set($event)"
    />
    <button
      txButton
      size="small"
      severity="secondary"
      variant="text"
      icon="plus"
      [attr.aria-label]="texts().diagramPageAdd"
      [disabled]="readOnly()"
      (click)="add()"
    ></button>
    <button
      txButton
      size="small"
      severity="secondary"
      variant="text"
      icon="trash"
      [attr.aria-label]="texts().diagramPageRemove"
      [disabled]="readOnly() || pages().length < 2"
      (click)="remove()"
    ></button>
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-pages', role: 'group', '[attr.aria-label]': 'texts().diagramPages' },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramPages {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  private readonly translations = injectDiagramTranslations();
  readonly for = input<TxDiagram | undefined>(undefined);
  readonly page = model<string | undefined>(undefined);
  private readonly diagram = injectDiagramTarget(this.for);

  readonly texts = computed(() => this.translations());
  readonly pages = computed(() => this.diagram()?.model()?.pages ?? []);
  readonly current = computed(() => this.page() ?? this.diagram()?.activePageId() ?? undefined);
  readonly readOnly = computed(() => !!this.diagram()?.editingOptions().readOnly);

  constructor() {
    loadStyles();
  }

  add(): void {
    const model = this.diagram()?.model();
    if (!model) {
      return;
    }
    const taken = new Set([
      ...model.pages.map((page) => page.id),
      ...model.layers.map((layer) => layer.id),
      ...model.nodes.map((node) => node.id),
    ]);
    let index = model.pages.length + 1;
    while (taken.has(`page-${index}`) || taken.has(`page-${index}-layer`)) {
      index += 1;
    }
    const id = `page-${index}`;
    const result = this.diagram()
      ?.structure()
      ?.execute({
        kind: 'page-add',
        page: { id, name: formatMessage(this.texts().diagramPageName, { index }) },
        layer: {
          id: `${id}-layer`,
          name: formatMessage(this.texts().diagramLayerName, { index: 1 }),
        },
      });
    if (result?.status === 'committed') {
      this.page.set(id);
    }
  }

  remove(): void {
    const id = this.current();
    const pages = this.pages();
    if (!id || pages.length < 2) {
      return;
    }
    const result = this.diagram()?.structure()?.execute({ kind: 'page-remove', id, cascade: true });
    if (result?.status === 'committed') {
      this.page.set(pages.find((page) => page.id !== id)?.id);
    }
  }
}

/** Layers of the shown page: visibility, lock, order, add and remove (content moves to another layer). */
@Component({
  selector: 'tx-diagram-layers',
  imports: [TxToggleButton, TxButton, FormsModule],
  template: `
    @for (layer of layers(); track layer.id; let first = $first) {
      <div class="tx-diagram-layer-row" [attr.data-layer-id]="layer.id">
        <span class="tx-diagram-layer-name">{{ layer.name }}</span>
        <tx-toggle-button
          size="small"
          onLabel=""
          offLabel=""
          onIcon="eye"
          offIcon="eye-slash"
          [ariaLabel]="label('diagramLayerVisible', layer.name)"
          [ngModel]="layer.visible !== false"
          (ngModelChange)="update(layer.id, { visible: $event })"
        />
        <tx-toggle-button
          size="small"
          onLabel=""
          offLabel=""
          onIcon="lock"
          offIcon="lock-open"
          [ariaLabel]="label('diagramLayerLocked', layer.name)"
          [ngModel]="!!layer.locked"
          (ngModelChange)="update(layer.id, { locked: $event })"
        />
        <button
          txButton
          size="small"
          severity="secondary"
          variant="text"
          icon="arrow-up"
          [attr.aria-label]="label('diagramLayerUp', layer.name)"
          [disabled]="first || readOnly()"
          (click)="raise(layer.id)"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          variant="text"
          icon="trash"
          [attr.aria-label]="label('diagramLayerRemove', layer.name)"
          [disabled]="layers().length < 2 || readOnly()"
          (click)="remove(layer.id)"
        ></button>
      </div>
    }
    <button
      txButton
      size="small"
      severity="secondary"
      icon="plus"
      [label]="texts().diagramLayerAdd"
      [disabled]="readOnly()"
      (click)="add()"
    ></button>
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-layers', role: 'group', '[attr.aria-label]': 'texts().diagramLayers' },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramLayers {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  private readonly translations = injectDiagramTranslations();
  readonly for = input<TxDiagram | undefined>(undefined);
  private readonly diagram = injectDiagramTarget(this.for);

  readonly texts = computed(() => this.translations());
  readonly layers = computed(() => {
    const pageId = this.diagram()?.activePageId();
    return [
      ...(this.diagram()
        ?.model()
        ?.layers.filter((layer) => layer.pageId === pageId) ?? []),
    ].reverse();
  });
  readonly readOnly = computed(() => !!this.diagram()?.editingOptions().readOnly);

  constructor() {
    loadStyles();
  }

  label(
    key: 'diagramLayerVisible' | 'diagramLayerLocked' | 'diagramLayerUp' | 'diagramLayerRemove',
    name: string,
  ): string {
    return formatMessage(this.texts()[key], { name });
  }

  update(id: string, changes: { visible?: boolean; locked?: boolean }): void {
    this.diagram()
      ?.structure()
      ?.execute({ kind: 'layer-update', id, ...changes });
  }

  raise(id: string): void {
    const pageId = this.diagram()?.activePageId();
    const ids = [...this.layers()].reverse().map((layer) => layer.id);
    const index = ids.indexOf(id);
    if (!pageId || index >= ids.length - 1) {
      return;
    }
    [ids[index], ids[index + 1]] = [ids[index + 1], ids[index]];
    this.diagram()?.structure()?.execute({ kind: 'layer-order', pageId, ids });
  }

  remove(id: string): void {
    const relocateTo = this.layers().find((layer) => layer.id !== id)?.id;
    this.diagram()?.structure()?.execute({ kind: 'layer-remove', id, relocateTo });
  }

  add(): void {
    const model = this.diagram()?.model();
    const pageId = this.diagram()?.activePageId();
    if (!model || !pageId) {
      return;
    }
    const taken = new Set([
      ...model.layers.map((layer) => layer.id),
      ...model.pages.map((page) => page.id),
      ...model.nodes.map((node) => node.id),
    ]);
    let index = this.layers().length + 1;
    while (taken.has(`${pageId}-layer-${index}`)) {
      index += 1;
    }
    this.diagram()
      ?.structure()
      ?.execute({
        kind: 'layer-add',
        layer: {
          id: `${pageId}-layer-${index}`,
          name: formatMessage(this.texts().diagramLayerName, { index }),
          pageId,
        },
      });
  }
}

/** The nodes of the shown page as a tree by containment; choosing one selects, focuses and reveals it. */
@Component({
  selector: 'tx-diagram-explorer',
  imports: [TxTree],
  template: `
    <tx-tree
      selectionMode="single"
      [ariaLabel]="texts().diagramExplorer"
      [value]="tree()"
      [selection]="chosen()"
      (selectionChange)="choose($event)"
    />
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-explorer' },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramExplorer {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  private readonly translations = injectDiagramTranslations();
  readonly for = input<TxDiagram | undefined>(undefined);
  private readonly diagram = injectDiagramTarget(this.for);

  readonly texts = computed(() => this.translations());
  readonly tree = computed<TxTreeNode[]>(() => {
    const model = this.diagram()?.model();
    const scene = this.diagram()?.scene();
    const pageId = this.diagram()?.activePageId();
    if (!model || !scene) {
      return [];
    }
    const nodes = model.nodes.filter((node) => node.pageId === pageId);
    const build = (parentId: string | undefined): TxTreeNode[] =>
      nodes
        .filter((node) => node.parentId === parentId)
        .map((node) => {
          const children = build(node.id);
          const visible = scene.nodes.get(node.id)?.hidden === null;
          return {
            key: node.id,
            label: diagramRecordName(node),
            selectable: visible,
            disabled: !visible,
            ...(children.length ? { children, expanded: true } : {}),
          };
        });
    return build(undefined);
  });
  readonly chosen = computed(() => {
    const id = this.diagram()?.interaction()?.selectedIds[0];
    const find = (list: TxTreeNode[]): TxTreeNode | null => {
      for (const item of list) {
        if (item.key === id) {
          return item;
        }
        const inner = find(item.children ?? []);
        if (inner) {
          return inner;
        }
      }
      return null;
    };
    return id ? find(this.tree()) : null;
  });

  constructor() {
    loadStyles();
  }

  choose(node: TxTreeNode | TxTreeNode[] | null): void {
    const item = Array.isArray(node) ? node[0] : node;
    const session = this.diagram()?.session();
    if (!item?.key || !session) {
      return;
    }
    session.select([item.key]);
    session.focus(item.key);
    session.reveal(item.key);
  }
}

/** A map of the whole page with the visible area; a click centres the canvas there. */
@Component({
  selector: 'tx-diagram-overview',
  template: `
    @if (map(); as map) {
      <svg
        class="tx-diagram-overview-map"
        [attr.viewBox]="map.viewBox"
        preserveAspectRatio="xMidYMid meet"
        role="group"
        tabindex="0"
        [attr.aria-label]="texts().diagramOverview"
        (click)="centre($event, map.box)"
        (keydown)="key($event)"
      >
        @for (node of map.nodes; track node.id) {
          <rect
            class="tx-diagram-overview-node"
            [attr.x]="node.box.x"
            [attr.y]="node.box.y"
            [attr.width]="node.box.width"
            [attr.height]="node.box.height"
          />
        }
        <rect
          class="tx-diagram-overview-view"
          [attr.x]="map.view.x"
          [attr.y]="map.view.y"
          [attr.width]="map.view.width"
          [attr.height]="map.view.height"
          [attr.stroke-width]="map.stroke"
        />
      </svg>
    }
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tx-diagram-overview' },
  viewProviders: [provideTxIconDefaults(EDITOR_ICON_DEFAULTS)],
})
export class TxDiagramOverview {
  private readonly editorTheme = injectTokens(EDITOR_THEME);

  private readonly translations = injectDiagramTranslations();
  readonly for = input<TxDiagram | undefined>(undefined);
  private readonly diagram = injectDiagramTarget(this.for);

  readonly texts = computed(() => this.translations());
  readonly map = computed(() => {
    const scene = this.diagram()?.scene();
    const state = this.diagram()?.interaction();
    if (!scene?.worldBounds || !state || state.size.width === 0) {
      return null;
    }
    const { x, y, zoom } = state.viewport;
    const view: DiagramBounds = {
      x: -x / zoom,
      y: -y / zoom,
      width: state.size.width / zoom,
      height: state.size.height / zoom,
    };
    const all = scene.worldBounds;
    const left = Math.min(all.x, view.x);
    const top = Math.min(all.y, view.y);
    const box = {
      x: left,
      y: top,
      width: Math.max(all.x + all.width, view.x + view.width) - left,
      height: Math.max(all.y + all.height, view.y + view.height) - top,
    };
    const pad = Math.max(box.width, box.height) * 0.04;
    const nodes = [...scene.nodes.values()]
      .filter((node) => node.hidden === null && !node.node.parentId)
      .map((node) => ({ id: node.id, box: node.worldBounds }));
    return {
      viewBox: `${box.x - pad} ${box.y - pad} ${box.width + pad * 2} ${box.height + pad * 2}`,
      box: {
        x: box.x - pad,
        y: box.y - pad,
        width: box.width + pad * 2,
        height: box.height + pad * 2,
      },
      nodes,
      view,
      stroke: Math.max(box.width, box.height) / 120,
    };
  });

  constructor() {
    loadStyles();
  }

  key(event: KeyboardEvent): void {
    const session = this.diagram()?.session();
    if (!session) {
      return;
    }
    const { width, height } = session.state.size;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [width / 10, 0],
      ArrowRight: [-width / 10, 0],
      ArrowUp: [0, height / 10],
      ArrowDown: [0, -height / 10],
    };
    if (moves[event.key]) {
      event.preventDefault();
      session.panBy(...moves[event.key]);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      session.fit();
    }
  }

  centre(event: MouseEvent, box: DiagramBounds): void {
    const session = this.diagram()?.session();
    const target = event.currentTarget as SVGSVGElement | null;
    if (!session || !target) {
      return;
    }
    const rect = target.getBoundingClientRect();
    const scale = Math.max(
      box.width / Math.max(rect.width, 1),
      box.height / Math.max(rect.height, 1),
    );
    const offsetX = (rect.width - box.width / scale) / 2;
    const offsetY = (rect.height - box.height / scale) / 2;
    const world = {
      x: box.x + (event.clientX - rect.left - offsetX) * scale,
      y: box.y + (event.clientY - rect.top - offsetY) * scale,
    };
    const { size, viewport } = session.state;
    const current = {
      x: (size.width / 2 - viewport.x) / viewport.zoom,
      y: (size.height / 2 - viewport.y) / viewport.zoom,
    };
    session.panBy((current.x - world.x) * viewport.zoom, (current.y - world.y) * viewport.zoom);
  }
}
