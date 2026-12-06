import type { Accidental, LeanWord } from "../types.ts";

/** Accept a detected pitch when McLeod clarity is at least this. */
export const CLARITY_MIN = 0.85;

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] as const;

/**
 * Equal-tempered conversion with A4 = 440 Hz.
 * midi = 69 + 12 * log2(frequency / 440)
 */
export function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function freqToMidi(frequency: number): number | null {
  if (!Number.isFinite(frequency) || frequency <= 0) return null;
  return 69 + 12 * Math.log2(frequency / 440);
}

export function spellMidi(midi: number, accidental: Accidental = "sharp"): string {
  const rounded = Math.round(midi);
  const pitchClass = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  const name = accidental === "flat" ? FLAT_NAMES[pitchClass] : SHARP_NAMES[pitchClass];
  return `${name}${octave}`;
}

export type NoteMatch = {
  midi: number;
  name: string;
  /** Signed cents relative to `midi`. Positive means sharp. */
  cents: number;
  frequency: number;
};

/**
 * Nearest equal-tempered note.
 * Cents stay in (-50, 50]. A pitch exactly 50 cents sharp stays on the lower note.
 */
export function nearestNote(frequency: number, accidental: Accidental = "sharp"): NoteMatch | null {
  const midiFloat = freqToMidi(frequency);
  if (midiFloat == null) return null;
  let midi = Math.floor(midiFloat);
  let cents = (midiFloat - midi) * 100;
  if (cents > 50) {
    midi += 1;
    cents -= 100;
  }
  return {
    midi,
    name: spellMidi(midi, accidental),
    cents,
    frequency,
  };
}

/** Signed cents of `frequency` above `targetMidi`. Positive means sharp. */
export function centsFromTarget(frequency: number, targetMidi: number): number | null {
  const midiFloat = freqToMidi(frequency);
  if (midiFloat == null) return null;
  return (midiFloat - targetMidi) * 100;
}

export function formatCents(cents: number): string {
  const rounded = Math.round(cents);
  if (rounded === 0) return "0¢";
  const sign = rounded > 0 ? "+" : "−";
  return `${sign}${Math.abs(rounded)}¢`;
}

export function formatHz(frequency: number): string {
  return `${Math.round(frequency)} Hz`;
}

export function leanWord(cents: number | null): LeanWord {
  if (cents == null || !Number.isFinite(cents)) return "listening";
  if (Math.abs(cents) <= 25) return "in tune";
  return cents < 0 ? "flat" : "sharp";
}

/** What the needle caption says. Close notes still name the direction. */
export function readoutLabel(cents: number | null): string {
  if (cents == null || !Number.isFinite(cents)) return "Listening";
  const distance = Math.abs(cents);
  if (distance <= 25) return "In tune";
  const side = cents < 0 ? "flat" : "sharp";
  if (distance <= 50) return `Close, ${side}`;
  return side === "flat" ? "Flat" : "Sharp";
}

export function median(values: readonly number[]): number {
  if (values.length === 0) {
    throw new Error("median of an empty list");
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}
