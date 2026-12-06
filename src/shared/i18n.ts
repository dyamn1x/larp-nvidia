// Ported from crates/larp-core/src/i18n.rs

export interface LocaleCatalog {
  tag: string;
  name: string;
  aliases: string[];
  messages: Record<string, string>;
}

export function normalizeLanguageTag(input: string, catalogs: LocaleCatalog[]): string | null {
  const cleaned = input.trim().split(/[.@]/)[0]?.replace(/_/g, '-') ?? '';
  if (!cleaned) return null;
  let candidate = cleaned;
  while (candidate) {
    const lower = candidate.toLowerCase();
    const match = catalogs.find(
      (loc) =>
        loc.tag.toLowerCase() === lower ||
        loc.aliases.some((alias) => alias.toLowerCase() === lower)
    );
    if (match) return match.tag;
    const dash = candidate.lastIndexOf('-');
    if (dash === -1) break;
    candidate = candidate.slice(0, dash);
  }
  return null;
}

export function formatI18nMessage(template: string, args: Array<string | number>): string {
  return template.replace(/\{(\d+)\}/g, (full, idxStr) => {
    const idx = Number.parseInt(idxStr, 10);
    return idx >= 0 && idx < args.length ? String(args[idx]) : full;
  });
}

export function translateKey(
  catalog: LocaleCatalog | undefined,
  english: LocaleCatalog | undefined,
  key: string,
  fallback?: string
): string {
  return catalog?.messages[key] ?? english?.messages[key] ?? fallback ?? key;
}

export function charDisplayWidth(ch: string): number {
  const cp = ch.codePointAt(0) ?? 0;
  if (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0x303e) ||
    (cp >= 0x3040 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe10 && cp <= 0xfe6f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x20000 && cp <= 0x2fffd)
  ) {
    return 2;
  }
  return 1;
}

export function displayWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    width += charDisplayWidth(ch);
  }
  return width;
}
