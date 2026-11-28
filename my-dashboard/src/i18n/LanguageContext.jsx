import { useState, useEffect, useCallback, useMemo } from "react";
import { translations, SUPPORTED_LANGUAGES, DEFAULT_LANGUAGE } from "./translations";
import { LanguageContext } from "./languageContext";

const LANGUAGE_STORAGE_KEY = "retailsuite_language";

function readStoredLanguage() {
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return SUPPORTED_LANGUAGES.includes(stored) ? stored : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

function resolveKey(language, key) {
  const parts = key.split(".");
  let node = translations[language];
  for (const part of parts) {
    node = node?.[part];
    if (node === undefined) return undefined;
  }
  return node;
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(readStoredLanguage);

  useEffect(() => {
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((next) => {
    if (!SUPPORTED_LANGUAGES.includes(next)) return;
    localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    setLanguageState(next);
  }, []);

  const t = useCallback(
    (key) => {
      return resolveKey(language, key) ?? resolveKey(DEFAULT_LANGUAGE, key) ?? key;
    },
    [language]
  );

  const value = useMemo(
    () => ({ language, setLanguage, t, dir: language === "ar" ? "rtl" : "ltr" }),
    [language, setLanguage, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
