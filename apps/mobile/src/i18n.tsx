import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  formatDate,
  formatTime,
  localizeDigits,
  translate,
  type Lang,
  type TranslationKey,
} from "@swami/shared";

type I18nValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  date: (value: string | null | undefined) => string;
  time: (value: string | null | undefined) => string;
  digits: (value: string) => string;
  errorText: (detail: string | null | undefined) => string;
};

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("mr");
  const setLang = useCallback((next: Lang) => setLangState(next), []);

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      setLang,
      t: (key, vars) => translate(lang, key, vars),
      date: (v) => formatDate(v, lang),
      time: (v) => formatTime(v),
      digits: (v) => localizeDigits(v, lang),
      errorText: (detail) => {
        const key = `errors.${detail ?? "generic"}` as TranslationKey;
        const text = translate(lang, key);
        return text === key ? translate(lang, "errors.generic") : text;
      },
    }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useI18n must be used inside I18nProvider");
  return context;
}
