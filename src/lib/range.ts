import { midiToFreq, spellMidi } from "./pitch.ts";

export const VOICE_TYPE_IDS = [
  "soprano",
  "mezzo-soprano",
  "alto",
  "tenor",
  "baritone",
  "bass",
] as const;

export type VoiceTypeId = (typeof VOICE_TYPE_IDS)[number];

export type VoiceBand = {
  id: VoiceTypeId;
  label: string;
  /** Typical comfortable low MIDI, used as a practice guide. */
  lowMidi: number;
  /** Typical comfortable high MIDI, used as a practice guide. */
  highMidi: number;
  centerMidi: number;
  rangeLabel: string;
};

/**
 * Typical comfortable bands for a practice suggestion.
 * These are not a formal voice classification.
 */
export const VOICE_BANDS: readonly VoiceBand[] = [
  { id: "soprano", label: "Soprano", lowMidi: 60, highMidi: 84, centerMidi: 72, rangeLabel: "C4–C6" },
  { id: "mezzo-soprano", label: "Mezzo-Soprano", lowMidi: 57, highMidi: 81, centerMidi: 69, rangeLabel: "A3–A5" },
  { id: "alto", label: "Alto", lowMidi: 53, highMidi: 77, centerMidi: 65, rangeLabel: "F3–F5" },
  { id: "tenor", label: "Tenor", lowMidi: 48, highMidi: 72, centerMidi: 60, rangeLabel: "C3–C5" },
  { id: "baritone", label: "Baritone", lowMidi: 45, highMidi: 69, centerMidi: 57, rangeLabel: "A2–A4" },
  { id: "bass", label: "Bass", lowMidi: 40, highMidi: 64, centerMidi: 52, rangeLabel: "E2–E4" },
];

export type OrderedRange = {
  lowestMidi: number;
  highestMidi: number;
};

export type RangeSummary = OrderedRange & {
  lowestName: string;
  highestName: string;
  lowestHz: number;
  highestHz: number;
  semitones: number;
  octaves: number;
  voiceType: VoiceTypeId;
  voiceLabel: string;
};

export function isVoiceTypeId(value: string): value is VoiceTypeId {
  return (VOICE_TYPE_IDS as readonly string[]).includes(value);
}

export function voiceBand(id: VoiceTypeId): VoiceBand {
  const band = VOICE_BANDS.find((item) => item.id === id);
  if (!band) throw new Error(`Unknown voice type: ${id}`);
  return band;
}

export function orderRange(a: number, b: number): OrderedRange {
  const first = Math.round(a);
  const second = Math.round(b);
  return {
    lowestMidi: Math.min(first, second),
    highestMidi: Math.max(first, second),
  };
}

export function semitoneSpan(lowestMidi: number, highestMidi: number): number {
  const range = orderRange(lowestMidi, highestMidi);
  return range.highestMidi - range.lowestMidi;
}

export function octaveSpan(lowestMidi: number, highestMidi: number): number {
  return semitoneSpan(lowestMidi, highestMidi) / 12;
}

export function formatOctaves(octaves: number): string {
  const rounded = Math.round(octaves * 10) / 10;
  return `${rounded.toFixed(1)} ${rounded === 1 ? "octave" : "octaves"}`;
}

export function formatSemitones(semitones: number): string {
  return `${semitones} ${semitones === 1 ? "semitone" : "semitones"}`;
}

/**
 * Score how well a detected comfortable range matches a typical voice band.
 * Midpoint, both ends, and overlap all contribute.
 */
export function scoreVoiceBand(lowestMidi: number, highestMidi: number, band: VoiceBand): number {
  const range = orderRange(lowestMidi, highestMidi);
  const span = Math.max(1, range.highestMidi - range.lowestMidi);
  const overlap = Math.max(0, Math.min(range.highestMidi, band.highMidi) - Math.max(range.lowestMidi, band.lowMidi));
  const coverage = overlap / span;
  const mid = (range.lowestMidi + range.highestMidi) / 2;
  const centerDist = Math.abs(mid - band.centerMidi);
  const lowDist = Math.abs(range.lowestMidi - band.lowMidi);
  const highDist = Math.abs(range.highestMidi - band.highMidi);
  return coverage * 5 - centerDist * 0.22 - lowDist * 0.1 - highDist * 0.1;
}

export function classifyVoiceType(lowestMidi: number, highestMidi: number): VoiceBand {
  const range = orderRange(lowestMidi, highestMidi);
  let best = VOICE_BANDS[0];
  if (!best) throw new Error("Voice bands are missing.");
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const band of VOICE_BANDS) {
    const score = scoreVoiceBand(range.lowestMidi, range.highestMidi, band);
    if (score > bestScore + 1e-9) {
      best = band;
      bestScore = score;
    } else if (Math.abs(score - bestScore) <= 1e-9) {
      const mid = (range.lowestMidi + range.highestMidi) / 2;
      if (Math.abs(mid - band.centerMidi) < Math.abs(mid - best.centerMidi)) {
        best = band;
      }
    }
  }
  return best;
}

export function summarizeRange(lowestMidi: number, highestMidi: number): RangeSummary {
  const range = orderRange(lowestMidi, highestMidi);
  const voice = classifyVoiceType(range.lowestMidi, range.highestMidi);
  const semitones = range.highestMidi - range.lowestMidi;
  return {
    ...range,
    lowestName: spellMidi(range.lowestMidi),
    highestName: spellMidi(range.highestMidi),
    lowestHz: midiToFreq(range.lowestMidi),
    highestHz: midiToFreq(range.highestMidi),
    semitones,
    octaves: semitones / 12,
    voiceType: voice.id,
    voiceLabel: voice.label,
  };
}

/** Piano drawing range: C2 through C6, wide enough for the built-in voices. */
export const PIANO_LOW_MIDI = 36;
export const PIANO_HIGH_MIDI = 84;

export function midiOnPiano(midi: number): number {
  return Math.max(PIANO_LOW_MIDI, Math.min(PIANO_HIGH_MIDI, Math.round(midi)));
}

export function isBlackKey(midi: number): boolean {
  const pitchClass = ((Math.round(midi) % 12) + 12) % 12;
  return pitchClass === 1 || pitchClass === 3 || pitchClass === 6 || pitchClass === 8 || pitchClass === 10;
}
