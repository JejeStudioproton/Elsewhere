import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { translate, LANG_CODE_MAP, preloadLanguage } from "@/lib/translations";

// I18n context — provides the current language and a t() function to all
// components. The language is stored in localStorage for instant loading
// and synced with the Preference entity when it loads.
//
// Usage:
//   const { t, language, setLanguage } = useI18n();
//   <h1>{t("explore.title")}</h1>

const I18nContext = createContext(null);

const STORAGE_KEY = "elsewhere_language";
const DEFAULT_LANGUAGE = "English";

function readStoredLanguage() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return Object.hasOwn(LANG_CODE_MAP, stored) ? stored : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

function persistLanguage(language) {
  try {
    window.localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // The app remains usable when storage is disabled or full.
  }
}

export function I18nProvider({ children, initialLanguage }) {
  const [language, setLanguageState] = useState(Object.hasOwn(LANG_CODE_MAP, initialLanguage) ? initialLanguage : readStoredLanguage());
  const [, setTranslationRevision] = useState(0);

  // Persist to localStorage whenever the language changes
  useEffect(() => {
    persistLanguage(language);
    // Update the document lang attribute for accessibility
    const code = LANG_CODE_MAP[language] || "en";
    document.documentElement.lang = code;
    let active = true;
    preloadLanguage(language, () => {
      if (active) setTranslationRevision(revision => revision + 1);
    }).catch(() => {
      if (active) setTranslationRevision(revision => revision + 1);
    });
    return () => { active = false; };
  }, [language]);

  const setLanguage = useCallback((lang) => {
    if (Object.hasOwn(LANG_CODE_MAP, lang)) setLanguageState(lang);
  }, []);

  const t = useCallback((key, params) => translate(key, language, params), [language]);

  return (
    <I18nContext.Provider value={{ t, language, setLanguage }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    // Fallback for components outside the provider (e.g., auth pages)
    return {
      t: (key, params) => translate(key, "English", params),
      language: "English",
      setLanguage: () => {},
    };
  }
  return ctx;
}