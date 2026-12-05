function normalizeName(value) {
  return value.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

export function createNameLocalizer(nameMaps) {
  function localizeName(langCode, value, category, fallback) {
    if (langCode !== "te" || typeof value !== "string") return value;
    const translation = nameMaps[category]?.[value];
    return translation || fallback || value;
  }

  function resolveLocalizedSearchTerms(
    langCode,
    query,
    categories = ["crops", "varieties"]
  ) {
    const value = typeof query === "string" ? query.trim() : "";
    if (!value) return [];
    if (langCode !== "te") return [value];

    const normalized = normalizeName(value);
    const entries = categories.flatMap((category) =>
      Object.entries(nameMaps[category] || {})
    );
    const exactSources = entries
      .filter(([source]) => normalizeName(source) === normalized)
      .map(([source]) => source);
    if (exactSources.length) return [...new Set(exactSources)];

    const exactTranslations = entries
      .filter(([, translation]) => normalizeName(translation) === normalized)
      .map(([source]) => source);
    if (exactTranslations.length) return [...new Set(exactTranslations)];

    if ([...normalized].length < 3) return [value];
    const partialSources = [
      ...new Set(
        entries
          .filter(([, translation]) => normalizeName(translation).startsWith(normalized))
          .map(([source]) => source)
      ),
    ];
    return partialSources.length > 0 && partialSources.length <= 5
      ? partialSources
      : [value];
  }

  return { localizeName, resolveLocalizedSearchTerms };
}
