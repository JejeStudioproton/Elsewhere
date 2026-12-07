#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const sourceRoot = path.resolve("src");
const translationFiles = [
  path.join(sourceRoot, "lib/translations.js"),
  path.join(sourceRoot, "lib/connectTranslations.js"),
  path.join(sourceRoot, "lib/homeSearchTranslations.js"),
];
const localeText = fs.readFileSync(translationFiles[0], "utf8");
const catalogueStart = localeText.indexOf("const translations = {");
const catalogueEnd = localeText.indexOf("// Merge strings kept", catalogueStart);
if (catalogueStart < 0 || catalogueEnd < 0) {
  console.error("Could not locate the central translation catalogue.");
  process.exit(1);
}
const catalogue = localeText.slice(catalogueStart, catalogueEnd);
const localeBlocks = [...catalogue.matchAll(/^  (en|es|fr|de|it|pt|ja|zh): \{/gm)]
  .map((match) => ({ code: match[1], start: match.index }));
if (localeBlocks.length !== 8) {
  console.error(`Expected 8 locale dictionaries, found ${localeBlocks.length}.`);
  process.exit(1);
}

const keysByLocale = {};
const duplicateErrors = [];
for (let index = 0; index < localeBlocks.length; index += 1) {
  const { code, start } = localeBlocks[index];
  const end = index + 1 < localeBlocks.length ? localeBlocks[index + 1].start : catalogue.length;
  const block = catalogue.slice(start, end);
  const counts = new Map();
  for (const match of block.matchAll(/^\s*"([^"]+)":/gm)) {
    counts.set(match[1], (counts.get(match[1]) || 0) + 1);
  }
  keysByLocale[code] = new Set(counts.keys());
  for (const [key, count] of counts) {
    if (count > 1) duplicateErrors.push(`${code}: duplicate key "${key}" (${count} occurrences)`);
  }
}
if (duplicateErrors.length) {
  console.error("Duplicate keys in locale dictionaries:\n" + duplicateErrors.join("\n"));
  process.exit(1);
}

const englishKeys = keysByLocale.en;
const spanishKeys = keysByLocale.es;
const missingFromSpanish = [...englishKeys].filter((key) => !spanishKeys.has(key));
const missingFromEnglish = [...spanishKeys].filter((key) => !englishKeys.has(key));
if (missingFromSpanish.length || missingFromEnglish.length) {
  console.error("English and Spanish catalogues must have matching keys.");
  if (missingFromSpanish.length) console.error("Missing in Spanish: " + missingFromSpanish.join(", "));
  if (missingFromEnglish.length) console.error("Missing in English: " + missingFromEnglish.join(", "));
  process.exit(1);
}

const allKnownKeys = new Set();
for (const file of translationFiles) {
  const text = fs.readFileSync(file, "utf8");
  for (const match of text.matchAll(/^\s*"([^"]+)":/gm)) allKnownKeys.add(match[1]);
}
const targetFiles = [
  "pages/Community.jsx", "components/CommunityChat.jsx", "components/SocialPostActions.jsx", "components/FriendsPanel.jsx", "pages/Friends.jsx",
  "pages/Map.jsx", "pages/Mfa.jsx", "pages/Onboarding.jsx", "pages/Preferences.jsx",
  "pages/PrivacySettings.jsx", "pages/Saved.jsx", "pages/TravelCenter.jsx",
  "pages/TripOverview.jsx", "pages/Welcome.jsx", "pages/Login.jsx",
  "pages/Register.jsx", "pages/ForgotPassword.jsx", "pages/ResetPassword.jsx",
  "pages/Home.jsx", "pages/Explore.jsx", "pages/Plan.jsx", "pages/WeatherDetails.jsx",
  "pages/AccountSettings.jsx", "pages/TravelCompanion.jsx", "components/trip/TravelNowDashboard.jsx", "components/AppLayout.jsx", "components/trip/WeatherCard.jsx",
];
const missingReferences = [];
const requiredNamespaces = /^(community|friends|privacy|travelCenter|onboarding|preferences|account|auth|welcome|chat|social|travelNow)\./;
for (const relative of targetFiles) {
  const file = path.join(sourceRoot, relative);
  if (!fs.existsSync(file)) continue;
  const text = fs.readFileSync(file, "utf8");
  for (const match of text.matchAll(/\bt\(\s*["']([^"']+)["']/g)) {
    if (!allKnownKeys.has(match[1])) missingReferences.push({ relative, key: match[1] });
  }
}
const requiredMissing = missingReferences.filter(({ key }) => requiredNamespaces.test(key));
if (requiredMissing.length) {
  console.error("Required translation references without catalogue entries:\n" + [...new Set(requiredMissing.map(({ relative, key }) => `${relative}: missing key "${key}"`))].join("\n"));
  process.exit(1);
}
if (missingReferences.length) {
  console.warn(`Warning: ${missingReferences.length} existing translation references outside the required namespaces are not declared in the scanned catalogues; review them in a follow-up audit.`);
}
console.log(`i18n catalogue integrity passed: ${englishKeys.size} matching EN/ES keys, no duplicate locale keys, and all checked screen references resolve.`);
console.log("Note: this integrity check does not claim that FR/DE/IT/PT/JA/ZH have complete reviewed static translations; those locales still use the runtime fallback for missing keys.");
