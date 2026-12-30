import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { money as formatMoney, tr, type L, type Lang } from '../engine';

export const LANG_KEY = 'university-parking-tycoon:lang';

export const LANGUAGES: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'zh', label: '简体中文' },
];

function initialLang(): Lang {
  try {
    const saved = window.localStorage.getItem(LANG_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    /* storage unavailable */
  }
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('zh')) return 'zh';
  return 'en';
}

export interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** Interface text, written in both languages where it is used. */
  t: (en: string, zh: string) => string;
  /** Pick the current language from engine-generated bilingual text. */
  tx: (text: L) => string;
  /** Money formatted for the current language. */
  money: (n: number) => string;
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      window.localStorage.setItem(LANG_KEY, l);
    } catch {
      /* preference just won't persist */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = lang === 'zh' ? '大学停车大亨' : 'University Parking Tycoon';
  }, [lang]);

  const value = useMemo<I18n>(
    () => ({
      lang,
      setLang,
      t: (en, zh) => (lang === 'zh' ? zh : en),
      tx: (text) => tr(text, lang),
      money: (n) => formatMoney(n, lang),
    }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
