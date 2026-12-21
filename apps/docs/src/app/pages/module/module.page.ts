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
  readonly demos = signal<{ key: string; label: string; doc: DocComponent; example: DocExample }[]>([]);
  readonly active = signal<string | null>(null);
  readonly component = signal<Type<unknown> | null>(null);
  readonly pagePath = modulePagePath;
  readonly pageTitle = pageTitle;

  readonly demoTabs = computed<TxTabItem[]>(() => this.demos().map((demo) => ({ value: demo.key, label: demo.label })));
  readonly current = computed(() => this.demos().find((demo) => demo.key === this.active()) ?? null);
  readonly example = computed<DocExample | null>(() => this.current()?.example ?? null);
  readonly currentPage = computed(() => this.current()?.doc.name ?? this.entry()?.showcase.page ?? '');
  readonly pages = computed(() =>
    (this.entry()?.groups ?? []).map((group) => ({
      title: group.title,
      pages: group.pages.map((name) => ({ name, title: pageTitle(name), summary: DOC_COMPONENTS.find((entry) => entry.name === name)?.summary ?? '' })),
    })),
  );

  constructor() {
    effect(() => {
      const module = this.entry();
      this.demos.set([]);
      this.component.set(null);
      if (!module) {
        return;
      }
      const wanted = module.showcase.demos ?? [{ page: module.showcase.page, example: '' }];
      const names = [...new Set(wanted.map((demo) => demo.page))];
      Promise.all(names.map((name) => DOC_COMPONENTS.find((component) => component.name === name)?.load() ?? Promise.resolve(null))).then((docs) => {
        const byName = new Map(docs.filter((doc): doc is DocComponent => !!doc).map((doc) => [doc.name, doc]));
        const demos = wanted.flatMap(({ page, example }) => {
          const doc = byName.get(page);
          const examples = doc ? (example ? doc.examples.filter((entry) => entry.id === example) : doc.examples) : [];
          return doc ? examples.map((entry) => ({ key: `${doc.name}/${entry.id}`, label: names.length > 1 ? doc.title : entry.title, doc, example: entry })) : [];
        });
        this.demos.set(demos);
        this.active.set(demos[0]?.key ?? null);
      });
    });
    effect(() => {
      const demo = this.current();
      if (!demo) {
        return;
      }
      const cached = this.loader.getCached(demo.doc.name, [demo.example]);
      if (cached) {
        this.component.set(cached.get(demo.example.id) ?? null);
        return;
      }
      this.component.set(null);
      this.loader.loadAll(demo.doc.name, [demo.example]).then((components) => {
        if (this.active() === demo.key) {
          this.component.set(components.get(demo.example.id) ?? null);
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
