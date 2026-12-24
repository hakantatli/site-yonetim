import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  detectInitialLanguage,
  formatTemplate,
  LANGUAGE_STORAGE_KEY,
  useI18nStore,
} from './index';
import { tr } from './locales/tr';
import { en } from './locales/en';

const storageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => {
      store[key] = value.toString();
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
})();

const documentMock = {
  documentElement: { lang: 'tr' },
  title: '',
};

const navigatorMock: { language: string; languages: string[] } = {
  language: 'tr-TR',
  languages: ['tr-TR'],
};

Object.defineProperty(globalThis, 'window', {
  value: { localStorage: storageMock },
  writable: true,
  configurable: true,
});
Object.defineProperty(globalThis, 'localStorage', {
  value: storageMock,
  writable: true,
  configurable: true,
});
Object.defineProperty(globalThis, 'document', {
  value: documentMock,
  writable: true,
  configurable: true,
});
Object.defineProperty(globalThis, 'navigator', {
  value: navigatorMock,
  writable: true,
  configurable: true,
});

const originalResolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions;

function mockLocaleEnv(timeZone: string, languages: string[]) {
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (
    this: Intl.DateTimeFormat
  ) {
    return { ...originalResolvedOptions.call(this), timeZone };
  });

  navigatorMock.languages = languages;
  navigatorMock.language = languages[0] ?? '';
}

describe('i18n detection and persistence', () => {
  beforeEach(() => {
    storageMock.clear();
    documentMock.documentElement.lang = 'tr';
    documentMock.title = '';
    vi.restoreAllMocks();
  });

  it('prefers explicit localStorage choice over timezone and browser locale', () => {
    mockLocaleEnv('Europe/Istanbul', ['tr-TR']);
    storageMock.setItem(LANGUAGE_STORAGE_KEY, 'en');
    expect(detectInitialLanguage()).toBe('en');

    mockLocaleEnv('America/New_York', ['en-US']);
    storageMock.setItem(LANGUAGE_STORAGE_KEY, 'tr');
    expect(detectInitialLanguage()).toBe('tr');
  });

  it('defaults to Turkish for Turkey timezones even with English browser locale', () => {
    mockLocaleEnv('Europe/Istanbul', ['en-US']);
    expect(detectInitialLanguage()).toBe('tr');

    mockLocaleEnv('Asia/Istanbul', ['en-GB']);
    expect(detectInitialLanguage()).toBe('tr');
  });

  it('selects Turkish when browser locale starts with tr', () => {
    mockLocaleEnv('Europe/Berlin', ['tr-TR', 'en-US']);
    expect(detectInitialLanguage()).toBe('tr');
  });

  it('auto-selects English for non-Turkey timezone and non-Turkish browser locale', () => {
    mockLocaleEnv('America/New_York', ['en-US']);
    expect(detectInitialLanguage()).toBe('en');

    mockLocaleEnv('Europe/London', ['de-DE']);
    expect(detectInitialLanguage()).toBe('en');
  });

  it('interpolates template placeholders cleanly', () => {
    expect(formatTemplate('Unit {door} ({count})', { door: 4, count: 10 })).toBe('Unit 4 (10)');
    expect(formatTemplate('No vars here')).toBe('No vars here');
    expect(formatTemplate('Missing {unknown}', {})).toBe('Missing {unknown}');
  });

  it('persists language changes and updates document lang and title', () => {
    useI18nStore.getState().setLanguage('en');
    expect(storageMock.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
    expect(documentMock.documentElement.lang).toBe('en');
    expect(documentMock.title).toBe(en.landing.pageTitle);

    useI18nStore.getState().setLanguage('tr');
    expect(storageMock.getItem(LANGUAGE_STORAGE_KEY)).toBe('tr');
    expect(documentMock.documentElement.lang).toBe('tr');
    expect(documentMock.title).toBe(tr.landing.pageTitle);
  });

  it('keeps identical top-level and nested key sets between tr and en dictionaries', () => {
    const collectKeys = (obj: Record<string, unknown>, prefix = ''): string[] =>
      Object.entries(obj).flatMap(([k, v]) => {
        const path = prefix ? `${prefix}.${k}` : k;
        return typeof v === 'object' && v !== null
          ? collectKeys(v as Record<string, unknown>, path)
          : [path];
      });

    expect(collectKeys(en).sort()).toEqual(collectKeys(tr).sort());
  });
});
