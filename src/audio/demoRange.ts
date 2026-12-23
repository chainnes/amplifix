import { midiToFreq } from "../lib/pitch.ts";
import type { VoiceTypeId } from "../lib/range.ts";
import { VOICE_BANDS } from "../lib/range.ts";

export type DemoRangeVoice = {
  id: VoiceTypeId;
  label: string;
  lowestMidi: number;
  highestMidi: number;
};

export const DEMO_RANGE_VOICES: readonly DemoRangeVoice[] = VOICE_BANDS.map((band) => ({
  id: band.id,
  label: `${band.label} demo`,
  lowestMidi: band.lowMidi,
  highestMidi: band.highMidi,
}));

export function demoVoiceById(id: VoiceTypeId): DemoRangeVoice {
  const voice = DEMO_RANGE_VOICES.find((item) => item.id === id);
  if (!voice) throw new Error(`Unknown demo voice: ${id}`);
  return voice;
}

const VIBRATO_SEMITONES = 0.04;

export type DemoRangeMode = "guided" | "sweep";

/**
 * Scripted MIDI for the demo voice. Null means silence.
 * Guided: hold the lowest note, pause, then hold the highest note.
 * Sweep: glide down to the lowest note, up to the highest, then settle.
 */
export function demoRangeMidiAt(
  mode: DemoRangeMode,
  voice: DemoRangeVoice,
  timeMs: number,
): number | null {
  if (timeMs < 0) return null;
  if (mode === "guided") return guidedMidi(voice, timeMs);
  return sweepMidi(voice, timeMs);
}

export function demoRangeFrequencyAt(
  mode: DemoRangeMode,
  voice: DemoRangeVoice,
  timeMs: number,
): number | null {
  const midi = demoRangeMidiAt(mode, voice, timeMs);
  return midi == null ? null : midiToFreq(midi);
}

export function demoRangeDurationMs(mode: DemoRangeMode): number {
  return mode === "guided" ? 5200 : 9000;
}

function vibrato(timeMs: number, midi: number): number {
  return midi + Math.sin(timeMs / 90) * VIBRATO_SEMITONES;
}

function guidedMidi(voice: DemoRangeVoice, timeMs: number): number | null {
  if (timeMs < 350) return null;
  if (timeMs < 2300) return vibrato(timeMs, voice.lowestMidi);
  if (timeMs < 2800) return null;
  if (timeMs < 4750) return vibrato(timeMs, voice.highestMidi);
  return null;
}

function sweepMidi(voice: DemoRangeVoice, timeMs: number): number | null {
  const mid = (voice.lowestMidi + voice.highestMidi) / 2;
  if (timeMs < 300) return null;
  if (timeMs < 1800) {
    const t = (timeMs - 300) / 1500;
    return vibrato(timeMs, mid + (voice.lowestMidi - mid) * t);
  }
  if (timeMs < 2800) return vibrato(timeMs, voice.lowestMidi);
  if (timeMs < 5600) {
    const t = (timeMs - 2800) / 2800;
    return vibrato(timeMs, voice.lowestMidi + (voice.highestMidi - voice.lowestMidi) * t);
  }
  if (timeMs < 6800) return vibrato(timeMs, voice.highestMidi);
  if (timeMs < 8200) {
    const t = (timeMs - 6800) / 1400;
    return vibrato(timeMs, voice.highestMidi + (mid - voice.highestMidi) * t);
  }
  return null;
}
