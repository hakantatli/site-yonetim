import { create } from 'zustand';
import { tr, type TranslationDict } from './locales/tr';
import { en } from './locales/en';

export type Language = 'tr' | 'en';

export const LANGUAGE_STORAGE_KEY = 'app_lang';

const dictionaries: Record<Language, TranslationDict> = { tr, en };

const TURKEY_TIMEZONES = new Set(['Europe/Istanbul', 'Asia/Istanbul']);

function getStoredLanguage(): Language | null {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return null;
  }
  const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  return stored === 'tr' || stored === 'en' ? stored : null;
}

export function detectInitialLanguage(): Language {
  const stored = getStoredLanguage();
  if (stored) return stored;

  if (typeof window === 'undefined') {
    return 'tr';
  }

  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timeZone && TURKEY_TIMEZONES.has(timeZone)) {
      return 'tr';
    }

    const navLangs =
      typeof navigator !== 'undefined'
        ? (navigator.languages?.length ? navigator.languages : [navigator.language])
        : [];
    const primary = (navLangs[0] || '').toLowerCase();
    if (primary.startsWith('tr')) {
      return 'tr';
    }
    if (primary && !primary.startsWith('tr')) {
      return 'en';
    }
    if (timeZone && !TURKEY_TIMEZONES.has(timeZone)) {
      return 'en';
    }
  } catch {
    return 'tr';
  }

  return 'tr';
}

function applyDocumentLanguage(lang: Language): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.title = dictionaries[lang].landing.pageTitle;
}

interface I18nState {
  language: Language;
  setLanguage: (lang: Language) => void;
}

const initialLanguage = detectInitialLanguage();
applyDocumentLanguage(initialLanguage);

export const useI18nStore = create<I18nState>((set) => ({
  language: initialLanguage,
  setLanguage: (lang: Language) => {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    }
    applyDocumentLanguage(lang);
    set({ language: lang });
  },
}));

export function formatTemplate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`
  );
}

export function getTranslations(): TranslationDict {
  return dictionaries[useI18nStore.getState().language];
}

export function useI18n() {
  const language = useI18nStore((s) => s.language);
  const setLanguage = useI18nStore((s) => s.setLanguage);
  const dict = dictionaries[language];
  const locale = language === 'en' ? 'en-US' : 'tr-TR';

  return {
    language,
    setLanguage,
    locale,
    t: dict,
    fmt: formatTemplate,
  };
}
