import { ensureTimedLyrics, parseLyrics, type LyricLine } from "./lrc.ts";

export const LRCLIB_SEARCH_URL = "https://lrclib.net/api/search";
export const LRCLIB_CLIENT = "Amplifix 0.1.0 (https://github.com/chainnes/amplifix)";

export type LrcLibHit = {
  id: number;
  trackName: string;
  artistName: string;
  albumName: string;
  duration: number;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
};

const NOISE_WORDS = new Set([
  "official",
  "video",
  "lyrics",
  "lyric",
  "audio",
  "hd",
  "hq",
  "4k",
  "visualizer",
  "karaoke",
  "instrumental",
  "acapella",
  "cappella",
  "stems",
  "stem",
]);

export function cleanSongTitle(raw: string): string {
  const base = raw
    .trim()
    .replace(/\\/g, "/")
    .split("/")
    .pop() ?? raw;
  const withoutExt = base.replace(/\.(m4a|mp4|mp3|wav|ogg|lrc|txt)$/i, "");
  const withoutTrack = withoutExt.replace(/^\d{1,3}[\s._-]+/, "");
  const withoutParens = withoutTrack.replace(/[([{][^)\]}]*[)\]}]/g, " ");
  const tokens = withoutParens
    .replace(/[_]+/g, " ")
    .replace(/[^\p{L}\p{N}\s'’x×+-]/giu, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0 && !NOISE_WORDS.has(token.toLowerCase()));
  return tokens.join(" ").replace(/\s+/g, " ").trim();
}

export function hitHasLyrics(hit: LrcLibHit): boolean {
  if (hit.instrumental) return false;
  return Boolean(hit.syncedLyrics?.trim() || hit.plainLyrics?.trim());
}

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function titleSimilarity(query: string, trackName: string): number {
  const left = new Set(normalizeForMatch(query).split(" ").filter(Boolean));
  const right = new Set(normalizeForMatch(trackName).split(" ").filter(Boolean));
  if (left.size === 0 || right.size === 0) return 0;
  let overlap = 0;
  for (const token of left) {
    if (right.has(token)) overlap += 1;
  }
  return overlap / Math.max(left.size, right.size);
}

export function rankLrcLibHits(hits: readonly LrcLibHit[], duration: number, query: string): LrcLibHit[] {
  return hits
    .filter(hitHasLyrics)
    .slice()
    .sort((a, b) => {
      const aSync = a.syncedLyrics?.trim() ? 1 : 0;
      const bSync = b.syncedLyrics?.trim() ? 1 : 0;
      if (aSync !== bSync) return bSync - aSync;
      const aDur = Math.abs((Number.isFinite(a.duration) ? a.duration : 0) - duration);
      const bDur = Math.abs((Number.isFinite(b.duration) ? b.duration : 0) - duration);
      if (Math.abs(aDur - bDur) > 0.05) return aDur - bDur;
      return titleSimilarity(query, b.trackName) - titleSimilarity(query, a.trackName);
    });
}

export function pickBestLrcLibHit(hits: readonly LrcLibHit[], duration: number, query: string): LrcLibHit | null {
  return rankLrcLibHits(hits, duration, query)[0] ?? null;
}

export function lyricsFromHit(hit: LrcLibHit, duration: number): { lines: LyricLine[]; synced: boolean } {
  if (hit.syncedLyrics?.trim()) {
    return { lines: parseLyrics(hit.syncedLyrics).lines, synced: true };
  }
  const plain = hit.plainLyrics?.trim() ?? "";
  return { lines: ensureTimedLyrics(parseLyrics(plain).lines, duration), synced: false };
}

export function shiftLyricTimes(lines: readonly LyricLine[], offsetSec: number): LyricLine[] {
  if (!offsetSec) return lines.map((line) => ({ ...line }));
  return lines.map((line) => ({
    text: line.text,
    time: line.time == null ? null : Math.max(0, line.time + offsetSec),
  }));
}

export function lyricSourceLabel(hit: LrcLibHit, synced: boolean): string {
  const kind = synced ? "Synced lyrics loaded" : "Plain lyrics loaded";
  const artist = hit.artistName.trim();
  const track = hit.trackName.trim();
  if (artist && track) return `${kind} · ${track} — ${artist}`;
  return `${kind} · ${track || artist || "LRCLIB"}`;
}

function asHit(value: unknown): LrcLibHit | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "number" || typeof row.trackName !== "string") return null;
  return {
    id: row.id,
    trackName: row.trackName,
    artistName: typeof row.artistName === "string" ? row.artistName : "",
    albumName: typeof row.albumName === "string" ? row.albumName : "",
    duration: typeof row.duration === "number" ? row.duration : 0,
    instrumental: row.instrumental === true,
    plainLyrics: typeof row.plainLyrics === "string" ? row.plainLyrics : null,
    syncedLyrics: typeof row.syncedLyrics === "string" ? row.syncedLyrics : null,
  };
}

export async function searchLrcLib(query: string, signal?: AbortSignal): Promise<LrcLibHit[]> {
  const cleaned = query.trim();
  if (!cleaned) return [];
  const url = `${LRCLIB_SEARCH_URL}?q=${encodeURIComponent(cleaned)}`;
  const response = await fetch(url, {
    signal,
    headers: {
      "X-User-Agent": LRCLIB_CLIENT,
      "Lrclib-Client": LRCLIB_CLIENT,
    },
  });
  if (response.status === 429) {
    throw new Error("LRCLIB asked Amplifix to wait before searching again.");
  }
  if (!response.ok) {
    throw new Error(`LRCLIB search failed (${response.status}).`);
  }
  const body: unknown = await response.json();
  if (!Array.isArray(body)) return [];
  return body.map(asHit).filter((hit): hit is LrcLibHit => hit != null);
}
