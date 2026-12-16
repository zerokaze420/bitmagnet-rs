import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const translationsDir = path.resolve(__dirname, "../src/lib/i18n/translations");

const flattenEntries = (obj, prefix = "") => {
  const entries = [];
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      entries.push(...flattenEntries(value, fullKey));
    } else {
      entries.push([fullKey, value]);
    }
  }
  return entries;
};

const extractPlaceholders = (text) => {
  if (typeof text !== "string") {
    return [];
  }
  const matches = text.match(/\{\{[^}]+\}\}/g);
  return matches ? matches.sort() : [];
};

const files = fs
  .readdirSync(translationsDir)
  .filter((f) => f.endsWith(".json"))
  .sort();

if (!files.includes("en.json")) {
  console.error("Missing base translation file en.json");
  process.exit(1);
}

const enData = JSON.parse(
  fs.readFileSync(path.join(translationsDir, "en.json"), "utf8"),
);
const enMap = new Map(flattenEntries(enData));

let hasErrors = false;
for (const file of files) {
  const fullPath = path.join(translationsDir, file);
  try {
    const data = JSON.parse(fs.readFileSync(fullPath, "utf8"));
    const entries = flattenEntries(data);
    const entryMap = new Map(entries);

    const missingKeys = [...enMap.keys()].filter((k) => !entryMap.has(k));
    if (missingKeys.length > 0) {
      console.error(
        `[i18n] ${file} is missing ${missingKeys.length} key(s): ${missingKeys.join(", ")}`,
      );
      hasErrors = true;
    }

    const emptyOrPlaceholderKeys = entries
      .filter(
        ([, val]) =>
          typeof val !== "string" || val.trim() === "" || val === "__missing__",
      )
      .map(([k]) => k);
    if (emptyOrPlaceholderKeys.length > 0) {
      console.error(
        `[i18n] ${file} has ${emptyOrPlaceholderKeys.length} untranslated or blank key(s): ${emptyOrPlaceholderKeys.join(", ")}`,
      );
      hasErrors = true;
    }

    const mismatchedPlaceholders = [];
    for (const [key, enVal] of enMap.entries()) {
      if (!entryMap.has(key)) {
        continue;
      }
      const expected = extractPlaceholders(enVal).join(",");
      const actual = extractPlaceholders(entryMap.get(key)).join(",");
      if (expected !== actual) {
        mismatchedPlaceholders.push(`${key} (${expected} vs ${actual})`);
      }
    }
    if (mismatchedPlaceholders.length > 0) {
      console.error(
        `[i18n] ${file} has interpolation placeholder mismatches: ${mismatchedPlaceholders.join("; ")}`,
      );
      hasErrors = true;
    }

    const unknownKeys = [...entryMap.keys()].filter((k) => !enMap.has(k));
    if (unknownKeys.length > 0) {
      console.warn(
        `[i18n] ${file} has ${unknownKeys.length} extra key(s) not in en.json: ${unknownKeys.join(", ")}`,
      );
    }
  } catch (err) {
    console.error(`[i18n] Failed to parse ${file}:`, err);
    hasErrors = true;
  }
}

if (hasErrors) {
  process.exit(1);
}

console.log(
  `[i18n] Verified ${files.length} locale files (${enMap.size} base keys in en.json).`,
);
