import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  formatDate,
  formatTime,
  localizeDigits,
  translate,
  type Lang,
  type TranslationKey,
} from "@shared/i18n";

const LANG_KEY = "ssm_lang";

type I18nContextValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  date: (value: string | null | undefined) => string;
  time: (value: string | null | undefined) => string;
  digits: (value: string) => string;
  errorText: (detail: string | null | undefined) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

function initialLang(): Lang {
  const stored = localStorage.getItem(LANG_KEY);
  return stored === "en" ? "en" : "mr";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem(LANG_KEY, lang);
  }, [lang]);

  const setLang = useCallback((next: Lang) => setLangState(next), []);

  const value = useMemo<I18nContextValue>(() => {
    const t = (key: TranslationKey, vars?: Record<string, string | number>) =>
      translate(lang, key, vars);
    return {
      lang,
      setLang,
      t,
      date: (v) => formatDate(v, lang),
      time: (v) => formatTime(v),
      digits: (v) => localizeDigits(v, lang),
      errorText: (detail) => {
        const key = `errors.${detail ?? "generic"}` as TranslationKey;
        const text = translate(lang, key);
        if (text === key) return translate(lang, "errors.generic");
        return text;
      },
    };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useI18n must be used inside I18nProvider");
  return context;
}
