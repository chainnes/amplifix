export type LyricLine = {
  time: number | null;
  text: string;
};

export type LyricDocument = {
  lines: LyricLine[];
  meta: Record<string, string>;
};

const TIME_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const META_TAG = /^\[([a-zA-Z]+):([^\]]*)\]$/;

export function parseTimestamp(minutes: string, seconds: string, fraction = ""): number {
  const min = Number(minutes);
  const sec = Number(seconds);
  if (!Number.isFinite(min) || !Number.isFinite(sec)) return 0;
  let frac = 0;
  if (fraction) {
    const padded = fraction.padEnd(3, "0").slice(0, 3);
    frac = Number(padded) / 1000;
  }
  return min * 60 + sec + frac;
}

export function formatLrcTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const totalCs = Math.round(clamped * 100);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60);
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

export function parseLrc(source: string): LyricDocument {
  const meta: Record<string, string> = {};
  const lines: LyricLine[] = [];
  const rawLines = source.replace(/^\uFEFF/, "").split(/\r?\n/);

  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const metaMatch = META_TAG.exec(trimmed);
    const hasTime = /\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]/.test(trimmed);
    if (metaMatch && !hasTime) {
      meta[metaMatch[1]?.toLowerCase() ?? ""] = (metaMatch[2] ?? "").trim();
      continue;
    }
    const stamps: number[] = [];
    let match: RegExpExecArray | null = TIME_TAG.exec(trimmed);
    while (match) {
      stamps.push(parseTimestamp(match[1] ?? "0", match[2] ?? "0", match[3] ?? ""));
      match = TIME_TAG.exec(trimmed);
    }
    const text = trimmed.replace(TIME_TAG, "").trim();
    TIME_TAG.lastIndex = 0;
    if (stamps.length === 0) {
      if (text) lines.push({ time: null, text });
      continue;
    }
    for (const time of stamps) {
      lines.push({ time, text });
    }
  }

  const timed = lines.filter((line) => line.time != null);
  const untimed = lines.filter((line) => line.time == null);
  timed.sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
  return { lines: [...timed, ...untimed], meta };
}

export function parsePlainLyrics(source: string): LyricLine[] {
  return source
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((text) => ({ time: null, text }));
}

export function looksLikeLrc(source: string): boolean {
  return /\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]/.test(source);
}

export function parseLyrics(source: string): LyricDocument {
  if (looksLikeLrc(source)) return parseLrc(source);
  return { lines: parsePlainLyrics(source), meta: {} };
}

export function serializeLrc(lines: readonly LyricLine[], meta: Record<string, string> = {}): string {
  const header = Object.entries(meta)
    .filter(([, value]) => value.length > 0)
    .map(([key, value]) => `[${key}:${value}]`);
  const body = lines
    .filter((line) => line.text.trim().length > 0)
    .map((line) => {
      if (line.time == null) return line.text;
      return `[${formatLrcTime(line.time)}]${line.text}`;
    });
  return [...header, ...body, ""].join("\n");
}

export function activeLyricIndex(lines: readonly LyricLine[], time: number): number {
  let active = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const stamp = lines[i]?.time;
    if (stamp == null) continue;
    if (stamp <= time + 0.02) active = i;
    else break;
  }
  return active;
}

export function applyTapTimes(lines: readonly LyricLine[], taps: readonly number[]): LyricLine[] {
  return lines.map((line, index) => ({
    text: line.text,
    time: taps[index] ?? line.time,
  }));
}

export function nextUntimedIndex(lines: readonly LyricLine[]): number {
  return lines.findIndex((line) => line.time == null);
}

export function lyricsAreSynced(lines: readonly LyricLine[]): boolean {
  return lines.length > 0 && lines.every((line) => line.time != null);
}

/** Spread untimed lines evenly across the song so they can scroll before Tap-to-Sync. */
export function distributeLyricTimes(lines: readonly LyricLine[], duration: number): LyricLine[] {
  if (lines.length === 0) return [];
  const span = Math.max(duration, lines.length * 1.6, 1);
  const start = Math.min(0.35, span * 0.03);
  const usable = Math.max(0.4, span - start - 0.35);
  return lines.map((line, index) => ({
    text: line.text,
    time: line.time ?? start + (usable * index) / lines.length,
  }));
}

export function ensureTimedLyrics(lines: readonly LyricLine[], duration: number): LyricLine[] {
  if (lines.length === 0) return [];
  if (lyricsAreSynced(lines)) return lines.map((line) => ({ ...line }));
  return distributeLyricTimes(lines, duration);
}

export type KaraokeWindow = {
  previous: LyricLine | null;
  active: LyricLine | null;
  next: LyricLine | null;
  activeIndex: number;
};

/** Current karaoke window. Before the first timestamp, preview the opening line. */
export function karaokeLyricWindow(lines: readonly LyricLine[], time: number): KaraokeWindow {
  if (lines.length === 0) {
    return { previous: null, active: null, next: null, activeIndex: -1 };
  }
  let activeIndex = activeLyricIndex(lines, time);
  if (activeIndex < 0) activeIndex = 0;
  return {
    previous: activeIndex > 0 ? (lines[activeIndex - 1] ?? null) : null,
    active: lines[activeIndex] ?? null,
    next: lines[activeIndex + 1] ?? null,
    activeIndex,
  };
}
