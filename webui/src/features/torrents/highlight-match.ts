export type HighlightSegment = {
  text: string;
  matched: boolean;
};

const tokenRegex =
  /(!)?(?:([a-zA-Z]+):)?(?:"([^"]*)"|([a-zA-Z0-9\u00C0-\uFFFF]+)\*?)/g;

const nonFileFieldPrefixes = new Set(["name", "title", "meta", "group"]);
const fileFieldPrefixes = new Set(["file", "files"]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function extractHighlightTerms(query?: string | null): string[] {
  if (!query?.trim()) {
    return [];
  }

  const seen = new Set<string>();
  const terms: string[] = [];

  const addTerm = (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) {
      return;
    }
    const lower = trimmed.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      terms.push(trimmed);
    }
  };

  for (const match of query.matchAll(tokenRegex)) {
    const negated = Boolean(match[1]);
    if (negated) {
      continue;
    }
    const field = match[2];
    const quoted = match[3];
    const raw = match[4];

    if (field) {
      const lowerField = field.toLowerCase();
      if (nonFileFieldPrefixes.has(lowerField)) {
        continue;
      }
      if (!fileFieldPrefixes.has(lowerField)) {
        addTerm(field);
      }
    }

    if (quoted !== undefined) {
      for (const word of quoted.split(/[^a-zA-Z0-9\u00C0-\uFFFF]+/)) {
        addTerm(word);
      }
    } else if (raw) {
      addTerm(raw);
    }
  }

  terms.sort((a, b) => b.length - a.length);
  return terms;
}

export function getHighlightSegments(
  text: string,
  query?: string | null,
): HighlightSegment[] {
  if (!text) {
    return [];
  }
  const terms = extractHighlightTerms(query);
  if (terms.length === 0) {
    return [{ text, matched: false }];
  }
  const pattern = new RegExp(`(${terms.map(escapeRegex).join("|")})`, "gi");
  const parts = text.split(pattern);
  const termSet = new Set(terms.map((t) => t.toLowerCase()));
  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      matched: termSet.has(part.toLowerCase()),
    }));
}
