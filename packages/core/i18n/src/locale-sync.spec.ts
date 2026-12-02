import { ApplicationInitStatus, InjectionToken, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TX_LOCALE_LOADERS, TxLocaleDefinition, provideTectra } from '@tectra-ng/core/config';
import { TX_LOCALE_UA } from '@tectra-ng/core/i18n/ua';
import { Tectra } from '@tectra-ng/themes';
import { TxLocaleService } from './locale.service';
import { provideTxLocaleSync } from './locale-sync';

const APP_LANGUAGE = new InjectionToken<{ codes: string[] }>('APP_LANGUAGE', { factory: () => ({ codes: [] }) });

describe('provideTxLocaleSync', () => {
  it('mirrors the start locale and every change into the app', async () => {
    const intl: string[] = [];
    TestBed.configureTestingModule({
      providers: [
        provideTectra({ preset: Tectra, locale: 'ua' }),
        provideTxLocaleSync((code, locale) => {
          inject(APP_LANGUAGE).codes.push(code);
          intl.push(locale.intl);
        }),
      ],
    });
    await TestBed.inject(ApplicationInitStatus).donePromise;
    await TestBed.inject(TxLocaleService).whenReady();
    await Promise.resolve();
    TestBed.tick();
    const language = TestBed.inject(APP_LANGUAGE);
    expect(language.codes).toEqual(['ua']);
    await TestBed.inject(TxLocaleService).setLocale('us');
    TestBed.tick();
    expect(language.codes).toEqual(['ua', 'us']);
    expect(intl).toEqual(['uk-UA', 'en-US']);
  });

  it('waits for a remembered locale that is still loading when the app starts', async () => {
    const key = 'tx-locale-sync-spec';
    localStorage.setItem(key, 'ua');
    const loads: ((locale: TxLocaleDefinition) => void)[] = [];
    const loader = vi.spyOn(TX_LOCALE_LOADERS as Record<string, () => Promise<TxLocaleDefinition>>, 'ua');
    loader.mockImplementation(() => new Promise((resolve) => loads.push(resolve)));
    const listener = vi.fn();
    TestBed.configureTestingModule({
      providers: [provideTectra({ preset: Tectra, localeStorageKey: key }), provideTxLocaleSync((code) => listener(code))],
    });
    const service = TestBed.inject(TxLocaleService);
    expect(loads).toHaveLength(2);
    loads[0](TX_LOCALE_UA);
    await TestBed.inject(ApplicationInitStatus).donePromise;
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    expect(listener).not.toHaveBeenCalled();
    loads[1](TX_LOCALE_UA);
    await service.whenReady();
    await Promise.resolve();
    TestBed.tick();
    expect(listener.mock.calls).toEqual([['ua']]);
    loader.mockRestore();
    localStorage.removeItem(key);
  });

  it('stops when the app is gone while the start locale loads', async () => {
    const key = 'tx-locale-sync-spec';
    localStorage.setItem(key, 'ua');
    const listener = vi.fn();
    TestBed.configureTestingModule({
      providers: [provideTectra({ preset: Tectra, localeStorageKey: key }), provideTxLocaleSync(listener)],
    });
    const service = TestBed.inject(TxLocaleService);
    await TestBed.inject(ApplicationInitStatus).donePromise;
    TestBed.resetTestingModule();
    await service.whenReady();
    await Promise.resolve();
    expect(listener).not.toHaveBeenCalled();
    localStorage.removeItem(key);
  });

  it('does nothing when the app is gone before it starts', async () => {
    const listener = vi.fn();
    TestBed.configureTestingModule({ providers: [provideTxLocaleSync(listener)] });
    const status = TestBed.inject(ApplicationInitStatus);
    TestBed.resetTestingModule();
    await status.donePromise;
    await Promise.resolve();
    expect(listener).not.toHaveBeenCalled();
  });
});
