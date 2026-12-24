import { GOOGLE_API_KEY_KEY, GOOGLE_CLIENT_ID_KEY, envGoogleApiKey, envGoogleClientId } from "./driveQuery.ts";
import type { LyricLine } from "./lrc.ts";

export const LYRIC_SYNC_PREFIX = "amplifix.lyricSync.";

export type MixerStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
};

function browserStore(): MixerStore | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

function read(key: string, store: MixerStore | null): string {
  if (!store) return "";
  try {
    return store.getItem(key)?.trim() ?? "";
  } catch {
    return "";
  }
}

function write(key: string, value: string, store: MixerStore | null) {
  if (!store) return;
  try {
    if (!value) store.removeItem?.(key);
    else store.setItem(key, value);
  } catch {
    // Private mode should not break the mixer.
  }
}

export function loadGoogleClientId(store: MixerStore | null = browserStore()): string {
  return read(GOOGLE_CLIENT_ID_KEY, store) || envGoogleClientId();
}

export function saveGoogleClientId(clientId: string, store: MixerStore | null = browserStore()) {
  write(GOOGLE_CLIENT_ID_KEY, clientId.trim(), store);
}

export function loadGoogleApiKey(store: MixerStore | null = browserStore()): string {
  return read(GOOGLE_API_KEY_KEY, store) || envGoogleApiKey();
}

export function saveGoogleApiKey(apiKey: string, store: MixerStore | null = browserStore()) {
  write(GOOGLE_API_KEY_KEY, apiKey.trim(), store);
}

export function lyricSyncKey(songId: string): string {
  return `${LYRIC_SYNC_PREFIX}${songId}`;
}

export function loadLyricSync(songId: string, store: MixerStore | null = browserStore()): LyricLine[] | null {
  if (!store) return null;
  try {
    const raw = store.getItem(lyricSyncKey(songId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const lines: LyricLine[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      if (typeof row.text !== "string") return null;
      const time = row.time == null ? null : Number(row.time);
      if (time != null && !Number.isFinite(time)) return null;
      lines.push({ text: row.text, time });
    }
    return lines;
  } catch {
    return null;
  }
}

export function saveLyricSync(songId: string, lines: readonly LyricLine[], store: MixerStore | null = browserStore()) {
  if (!store) return;
  try {
    store.setItem(lyricSyncKey(songId), JSON.stringify(lines));
  } catch {
    // Ignore storage failures.
  }
}
