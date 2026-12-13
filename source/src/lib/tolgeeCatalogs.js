import en from "./tolgee/en.json";
import es from "./tolgee/es.json";
import fr from "./tolgee/fr.json";
import de from "./tolgee/de.json";
import it from "./tolgee/it.json";
import pt from "./tolgee/pt.json";
import ja from "./tolgee/ja.json";
import zh from "./tolgee/zh.json";

function flattenCatalog(value, prefix = "", result = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return result;
  for (const [key, entry] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof entry === "string") result[path] = entry;
    else if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      flattenCatalog(entry, path, result);
    }
  }
  return result;
}

// Tolgee is the reviewed source of truth when a key exists there.
// All languages currently offered by Elsewhere are loaded; the existing
// dictionaries and runtime translation remain fallbacks for missing keys.
export const tolgeeTranslations = {
  en: flattenCatalog(en),
  es: flattenCatalog(es),
  fr: flattenCatalog(fr),
  de: flattenCatalog(de),
  it: flattenCatalog(it),
  pt: flattenCatalog(pt),
  ja: flattenCatalog(ja),
  zh: flattenCatalog(zh),
};
