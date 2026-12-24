export const STEM_TAGS = [
  "soprano",
  "alto",
  "tenor",
  "baritone",
  "bass",
  "soloist",
  "beatbox",
  "mixdown",
  "other",
] as const;

export type StemTag = (typeof STEM_TAGS)[number];

export const STEM_TAG_LABEL: Record<StemTag, string> = {
  soprano: "Soprano",
  alto: "Alto",
  tenor: "Tenor",
  baritone: "Baritone",
  bass: "Bass",
  soloist: "Soloist",
  beatbox: "Beatbox",
  mixdown: "Mix Down",
  other: "Other",
};

export const STEM_TAG_COLOR: Record<StemTag, string> = {
  soprano: "#f0a0c0",
  alto: "#e6b15a",
  tenor: "#8fce9a",
  baritone: "#d4a574",
  bass: "#8eb4e8",
  soloist: "#c9a0ff",
  beatbox: "#f0c27a",
  mixdown: "#d8cfc2",
  other: "#b3a394",
};

const AUDIO_EXTENSIONS = new Set(["m4a", "mp4", "mp3", "wav", "ogg", "aac", "flac", "webm"]);
const LYRICS_EXTENSIONS = new Set(["lrc", "txt"]);

type Rule = { tag: StemTag; pattern: RegExp };

/**
 * More specific phrases first so "mix down" wins over a stray "down",
 * and "beat box" wins over a later generic token.
 */
const RULES: readonly Rule[] = [
  { tag: "mixdown", pattern: /\b(mix\s*downs?|mixdowns?|full\s*mix|bounce|master(?:ed)?)\b/ },
  { tag: "beatbox", pattern: /\b(beat\s*box(?:es|ing)?|beatbox(?:es|ing)?|btx|bbx|vocal\s*perc(?:ussion)?)\b/ },
  { tag: "soloist", pattern: /\b(soloists?|solos?)\b/ },
  { tag: "soprano", pattern: /\b(sopranos?|sop|sops|s[1-2])\b/ },
  { tag: "alto", pattern: /\b(altos?|alt|alts|a[1-2])\b/ },
  { tag: "baritone", pattern: /\b(baritones?|bari|baris|bar)\b/ },
  { tag: "tenor", pattern: /\b(tenors?|ten|tens|t[1-2])\b/ },
  { tag: "bass", pattern: /\b(basses|bass|bas|b[1-2])\b/ },
];

export function fileExtension(name: string): string {
  const trimmed = name.trim();
  const slash = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  const base = slash >= 0 ? trimmed.slice(slash + 1) : trimmed;
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "";
  return base.slice(dot + 1).toLowerCase();
}

export function stripExtension(name: string): string {
  const trimmed = name.trim();
  const slash = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  const base = slash >= 0 ? trimmed.slice(slash + 1) : trimmed;
  const ext = fileExtension(base);
  if (!ext) return base;
  return base.slice(0, base.length - ext.length - 1);
}

export function normalizeStemName(name: string): string {
  return stripExtension(name)
    .toLowerCase()
    .replace(/[_./\\-]+/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isAudioFileName(name: string, mimeType = ""): boolean {
  const ext = fileExtension(name);
  if (AUDIO_EXTENSIONS.has(ext)) return true;
  const mime = mimeType.toLowerCase();
  if (mime.startsWith("audio/")) return true;
  if (mime === "video/mp4" || mime === "video/webm") return true;
  return false;
}

export function isLyricsFileName(name: string, mimeType = ""): boolean {
  const ext = fileExtension(name);
  if (LYRICS_EXTENSIONS.has(ext)) return true;
  const mime = mimeType.toLowerCase();
  return mime === "application/x-lrc" || mime === "text/plain" || mime === "text/lrc";
}

/** Files with no extension, like "Mix Down nga niii!", are treated as possible audio. */
export function isPossibleStemFile(name: string, mimeType = ""): boolean {
  if (isLyricsFileName(name, mimeType)) return false;
  if (isAudioFileName(name, mimeType)) return true;
  return fileExtension(name) === "";
}

export function classifyStemName(name: string): StemTag {
  const normalized = normalizeStemName(name);
  if (!normalized) return "other";
  for (const rule of RULES) {
    if (rule.pattern.test(normalized)) return rule.tag;
  }
  return "other";
}

export function isStemTag(value: string): value is StemTag {
  return (STEM_TAGS as readonly string[]).includes(value);
}

export function defaultPracticeTag(tags: readonly StemTag[]): StemTag | null {
  const order: StemTag[] = ["alto", "soprano", "tenor", "bass", "baritone", "soloist"];
  for (const tag of order) {
    if (tags.includes(tag)) return tag;
  }
  return tags.find((tag) => tag !== "mixdown" && tag !== "beatbox") ?? tags[0] ?? null;
}
