#!/usr/bin/env node
/**
 * Heuristic audit of likely user-facing literals in JSX/TSX.
 * Reports candidates for migration; never rewrites source automatically.
 * Usage: node scripts/audit-i18n.mjs [--json]
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve("src");
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules" && !entry.name.startsWith(".")) walk(full);
    } else if (/\.(jsx|tsx)$/.test(entry.name) && !full.includes(path.sep + "components" + path.sep + "ui" + path.sep)) {
      files.push(full);
    }
  }
}
walk(root);

const candidates = [];
const textPattern = />\s*([^<>{}\n][^<>{}]*?)\s*</g;
const attributePattern = /\b(placeholder|title|aria-label|alt|label|description|emptyMessage|loadingText|confirmText|cancelText)\s*=\s*(["'])(.*?)\2/g;
const objectMessagePattern = /\b(title|description)\s*:\s*(["'])(.*?)\2/g;
const feedbackCallPattern = /\b(?:new\s+Error|alert|confirm|setError|setCurrencyError|setTranslationError|setVoiceError|setPositionError|setShareMessage|setPlaceMessage)\s*\(\s*(["'])(.*?)\1/g;
function isLikelyUiText(value) {
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || text.length < 2 || !/[A-Za-zÀ-ž\u3040-\u30ff\u3400-\u9fff]/.test(text)) return false;
  if (/^(https?:|mailto:|tel:|#[\w-]+|\$\{.*\})/.test(text)) return false;
  if (/^[\w./:@-]+$/.test(text) && !/\s/.test(text)) return false;
  if (/^(flex|grid|block|inline|hidden|relative|absolute|static|true|false|null|undefined)$/i.test(text)) return false;
  return true;
}
for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  const relative = path.relative(process.cwd(), file).split(path.sep).join("/");
  for (const match of source.matchAll(textPattern)) {
    const value = match[1].replace(/\{[^}]*\}/g, "").trim();
    if (isLikelyUiText(value)) candidates.push({ file: relative, kind: "jsx-text", line: source.slice(0, match.index).split("\n").length, text: value.slice(0, 120) });
  }
  for (const match of source.matchAll(attributePattern)) {
    const value = match[3].trim();
    if (isLikelyUiText(value)) candidates.push({ file: relative, kind: match[1], line: source.slice(0, match.index).split("\n").length, text: value.slice(0, 120) });
  }
  for (const [pattern, kind] of [[objectMessagePattern, "message-property"], [feedbackCallPattern, "feedback-message"]]) {
    for (const match of source.matchAll(pattern)) {
      const value = (kind === "message-property" ? match[3] : match[2]).trim();
      if (isLikelyUiText(value)) candidates.push({ file: relative, kind, line: source.slice(0, match.index).split("\n").length, text: value.slice(0, 120) });
    }
  }
}
const unique = [...new Map(candidates.map((item) => [item.file + ":" + item.line + ":" + item.kind + ":" + item.text, item])).values()];
const byFile = unique.reduce((acc, item) => { (acc[item.file] ||= []).push(item); return acc; }, {});
const report = {
  scannedFiles: files.length,
  candidateLiterals: unique.length,
  filesWithCandidates: Object.keys(byFile).length,
  note: "Heuristic audit only; candidates require human review. It checks JSX text, common attributes, toast/message properties and common feedback calls. Dynamic user content and strings assembled in JavaScript may not be detected.",
  files: byFile,
};
if (process.argv.includes("--json")) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log("i18n audit: scanned " + report.scannedFiles + " JSX/TSX files; found " + report.candidateLiterals + " likely hard-coded UI text candidates in " + report.filesWithCandidates + " files.");
  console.log(report.note);
  for (const file of Object.keys(byFile).sort()) {
    const items = byFile[file];
    console.log("\n" + file + " (" + items.length + ")");
    for (const item of items.slice(0, 12)) console.log("  L" + item.line + " [" + item.kind + "] " + item.text);
    if (items.length > 12) console.log("  ... " + (items.length - 12) + " more");
  }
}
