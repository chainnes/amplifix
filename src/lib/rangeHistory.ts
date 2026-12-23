import { midiToFreq, spellMidi } from "./pitch.ts";
import { isVoiceTypeId, orderRange, summarizeRange, type VoiceTypeId } from "./range.ts";

export const RANGE_HISTORY_KEY = "amplifix.rangeHistory";
export const RANGE_HISTORY_LIMIT = 40;

export type RangeMode = "guided" | "sweep" | "demo";

export type RangeCheckin = {
  id: string;
  at: number;
  lowestMidi: number;
  highestMidi: number;
  lowestName: string;
  highestName: string;
  lowestHz: number;
  highestHz: number;
  semitones: number;
  octaves: number;
  voiceType: VoiceTypeId;
  voiceLabel: string;
  mode: RangeMode;
};

export type RangeStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
};

export function createMemoryStore(initial: Record<string, string> = {}): RangeStore {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.get(key) ?? null;
    },
    setItem(key, value) {
      map.set(key, value);
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

function browserStore(): RangeStore | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

function isRangeMode(value: unknown): value is RangeMode {
  return value === "guided" || value === "sweep" || value === "demo";
}

function parseCheckin(value: unknown): RangeCheckin | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (typeof item.id !== "string" || item.id.length === 0) return null;
  if (typeof item.at !== "number" || !Number.isFinite(item.at)) return null;
  if (typeof item.lowestMidi !== "number" || typeof item.highestMidi !== "number") return null;
  if (!Number.isFinite(item.lowestMidi) || !Number.isFinite(item.highestMidi)) return null;
  if (typeof item.voiceType !== "string" || !isVoiceTypeId(item.voiceType)) return null;
  if (!isRangeMode(item.mode)) return null;
  const summary = summarizeRange(item.lowestMidi, item.highestMidi);
  return {
    id: item.id,
    at: item.at,
    lowestMidi: summary.lowestMidi,
    highestMidi: summary.highestMidi,
    lowestName: typeof item.lowestName === "string" ? item.lowestName : summary.lowestName,
    highestName: typeof item.highestName === "string" ? item.highestName : summary.highestName,
    lowestHz: typeof item.lowestHz === "number" ? item.lowestHz : summary.lowestHz,
    highestHz: typeof item.highestHz === "number" ? item.highestHz : summary.highestHz,
    semitones: typeof item.semitones === "number" ? item.semitones : summary.semitones,
    octaves: typeof item.octaves === "number" ? item.octaves : summary.octaves,
    voiceType: summary.voiceType,
    voiceLabel: typeof item.voiceLabel === "string" ? item.voiceLabel : summary.voiceLabel,
    mode: item.mode,
  };
}

export function loadRangeHistory(store: RangeStore | null = browserStore()): RangeCheckin[] {
  if (!store) return [];
  try {
    const raw = store.getItem(RANGE_HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(parseCheckin)
      .filter((item): item is RangeCheckin => item != null)
      .sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

export function saveRangeHistory(entries: readonly RangeCheckin[], store: RangeStore | null = browserStore()) {
  if (!store) return;
  try {
    store.setItem(RANGE_HISTORY_KEY, JSON.stringify(entries.slice(0, RANGE_HISTORY_LIMIT)));
  } catch {
    // Private mode and blocked storage should not break a range check.
  }
}

export function buildCheckin(options: {
  lowestMidi: number;
  highestMidi: number;
  mode: RangeMode;
  at?: number;
  id?: string;
}): RangeCheckin {
  const summary = summarizeRange(options.lowestMidi, options.highestMidi);
  const at = options.at ?? Date.now();
  return {
    id: options.id ?? `range-${at}-${summary.lowestMidi}-${summary.highestMidi}`,
    at,
    lowestMidi: summary.lowestMidi,
    highestMidi: summary.highestMidi,
    lowestName: summary.lowestName,
    highestName: summary.highestName,
    lowestHz: Math.round(summary.lowestHz * 10) / 10,
    highestHz: Math.round(summary.highestHz * 10) / 10,
    semitones: summary.semitones,
    octaves: summary.octaves,
    voiceType: summary.voiceType,
    voiceLabel: summary.voiceLabel,
    mode: options.mode,
  };
}

export function addRangeCheckin(
  entry: RangeCheckin,
  store: RangeStore | null = browserStore(),
): RangeCheckin[] {
  const next = [entry, ...loadRangeHistory(store).filter((item) => item.id !== entry.id)].slice(
    0,
    RANGE_HISTORY_LIMIT,
  );
  saveRangeHistory(next, store);
  return next;
}

export function deleteRangeCheckin(id: string, store: RangeStore | null = browserStore()): RangeCheckin[] {
  const next = loadRangeHistory(store).filter((item) => item.id !== id);
  saveRangeHistory(next, store);
  return next;
}

export function formatCheckinDate(at: number): string {
  return new Date(at).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function checkinSpanLabel(entry: RangeCheckin): string {
  const range = orderRange(entry.lowestMidi, entry.highestMidi);
  return `${spellMidi(range.lowestMidi)}–${spellMidi(range.highestMidi)}`;
}

export function checkinHzLabel(entry: RangeCheckin): string {
  return `${Math.round(entry.lowestHz || midiToFreq(entry.lowestMidi))}–${Math.round(entry.highestHz || midiToFreq(entry.highestMidi))} Hz`;
}
