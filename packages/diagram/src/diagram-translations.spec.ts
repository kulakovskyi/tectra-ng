import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTectra } from '@tectra-ng/core/config';
import { TxLocaleService } from '@tectra-ng/core/i18n';
import { Tectra } from '@tectra-ng/themes';
import { TX_DIAGRAM_TRANSLATIONS_US, injectDiagramTranslations } from './diagram-translations';

@Component({ selector: 'tx-diagram-translations-host', template: '' })
class Host {
  readonly translations = injectDiagramTranslations();
}

describe('diagram translations', () => {
  it('fills the diagram texts from English and lets the locale and the config replace them', async () => {
    TestBed.configureTestingModule({
      providers: [provideTectra({ preset: Tectra, translations: { diagramRotate: 'Turn' } })],
    });
    const host = TestBed.createComponent(Host).componentInstance;
    expect(host.translations().diagramLabel).toBe(TX_DIAGRAM_TRANSLATIONS_US.diagramLabel);
    expect(host.translations().diagramRotate).toBe('Turn');
    expect(host.translations().clear).toBeTruthy();
    await TestBed.inject(TxLocaleService).setLocale('ua');
    expect(host.translations().diagramLabel).toBe('Діаграма');
  });
});
