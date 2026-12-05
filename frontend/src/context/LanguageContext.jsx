import React, { Children, cloneElement, createContext, isValidElement, useContext, useEffect, useState } from "react";
import {
  localizeName,
  resolveLocalizedSearchTerms,
  SUPPORTED_LANGUAGES,
  translate,
  translateText,
} from "../i18n";

const LanguageContext = createContext(null);

export function LocalizedContent({ language, children }) {
  return Children.map(children, (child) => {
    if (typeof child === "string") return translateText(language, child);
    if (!isValidElement(child)) return child;

    const props = {};
    for (const name of ["aria-label", "alt", "placeholder", "title"]) {
      if (typeof child.props[name] === "string") {
        props[name] = translateText(language, child.props[name]);
      }
    }
    if (child.props.children !== undefined) {
      props.children = <LocalizedContent language={language}>{child.props.children}</LocalizedContent>;
    }
    return cloneElement(child, props);
  });
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(
    () => localStorage.getItem("sfml_lang") || "en"
  );

  const setLanguage = (code) => {
    const next = SUPPORTED_LANGUAGES[code] ? code : "en";
    localStorage.setItem("sfml_lang", next);
    setLanguageState(next);
  };

  const t = (keyPath, fallback) => translate(language, keyPath, fallback);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        t,
        localizeName: (value, category, fallback) =>
          localizeName(language, value, category, fallback),
        resolveLocalizedSearchTerms: (query, categories) =>
          resolveLocalizedSearchTerms(language, query, categories),
        translateText: (text) => translateText(language, text),
        supportedLanguages: Object.values(SUPPORTED_LANGUAGES),
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used within LanguageProvider");
  return ctx;
}
