import { DOCUMENT, NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, Type, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TxIcon } from '@tectra-ng/icons';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSkeleton } from '@tectra-ng/ui/skeleton';
import { TxTabItem, TxTabValue, TxTabs } from '@tectra-ng/ui/tabs';
import { DOC_COMPONENTS } from '../../../generated/registry';
import { DOC_MODULES, modulePagePath, pageTitle } from '../../data/modules.data';
import { CodeBlock } from '../../doc-ui/code-block/code-block';
import { DocsCopyButton } from '../../doc-ui/copy/copy-button';
import { ExampleLoader } from '../../doc-ui/example-loader.service';
import { DocComponent, DocExample } from '../../types/doc-component.interface';
import { jumpToAnchor } from '../../page-scroll';
import { DocsModuleArt } from './module-art';

@Component({
  selector: 'docs-module-page',
  imports: [NgComponentOutlet, RouterLink, TxIcon, TxButton, TxSkeleton, TxTabs, CodeBlock, DocsCopyButton, DocsModuleArt],
  templateUrl: './module.page.html',
  styleUrl: './module.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DocsModulePage {
  private readonly loader = inject(ExampleLoader);
  private readonly document = inject(DOCUMENT);

  readonly module = input.required<string>();
  readonly entry = computed(() => DOC_MODULES.find((candidate) => candidate.id === this.module()) ?? null);
  readonly showcase = signal<DocComponent | null>(null);
  readonly active = signal<string | null>(null);
  readonly component = signal<Type<unknown> | null>(null);
  readonly pagePath = modulePagePath;
  readonly pageTitle = pageTitle;

  readonly demoTabs = computed<TxTabItem[]>(() => (this.showcase()?.examples ?? []).map((example) => ({ value: example.id, label: example.title })));
  readonly example = computed<DocExample | null>(() => this.showcase()?.examples.find((entry) => entry.id === this.active()) ?? null);
  readonly pages = computed(() =>
    (this.entry()?.groups ?? []).map((group) => ({
      title: group.title,
      pages: group.pages.map((name) => ({ name, title: pageTitle(name), summary: DOC_COMPONENTS.find((entry) => entry.name === name)?.summary ?? '' })),
    })),
  );

  constructor() {
    effect(() => {
      const module = this.entry();
      const entry = module && DOC_COMPONENTS.find((component) => component.name === module.showcase.page);
      this.showcase.set(null);
      this.component.set(null);
      if (entry) {
        entry.load().then((doc) => {
          this.showcase.set(doc);
          this.active.set(doc.examples[0]?.id ?? null);
        });
      }
    });
    effect(() => {
      const doc = this.showcase();
      const example = this.example();
      if (!doc || !example) {
        return;
      }
      const cached = this.loader.getCached(doc.name, [example]);
      if (cached) {
        this.component.set(cached.get(example.id) ?? null);
        return;
      }
      this.component.set(null);
      this.loader.loadAll(doc.name, [example]).then((components) => {
        if (this.active() === example.id) {
          this.component.set(components.get(example.id) ?? null);
        }
      });
    });
  }

  jump(event: MouseEvent, path: string, id: string): void {
    jumpToAnchor(event, this.document, `${path}#${id}`, id);
  }

  select(value: TxTabValue): void {
    this.active.set(String(value));
  }
}
