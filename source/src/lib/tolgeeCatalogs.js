import en from "./tolgee/en.json";
import es from "./tolgee/es.json";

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
// The existing catalogue remains a safe fallback for keys not yet migrated.
export const tolgeeTranslations = {
  en: flattenCatalog(en),
  es: flattenCatalog(es),
};
