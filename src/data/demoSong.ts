import type { LyricLine } from "../lib/lrc.ts";

export type DemoNote = {
  midi: number;
  startSec: number;
  durationSec: number;
};

export type DemoPartId = "soprano" | "alto" | "tenor" | "bass";

export const DEMO_SONG_ID = "demo-hold-the-chord";
export const DEMO_SONG_TITLE = "Hold the Chord";
export const DEMO_BPM = 84;
export const DEMO_SAMPLE_RATE = 44100;

const BEAT = 60 / DEMO_BPM;

function note(midi: number, startBeat: number, durationBeats: number): DemoNote {
  return {
    midi,
    startSec: startBeat * BEAT,
    durationSec: durationBeats * BEAT,
  };
}

/** Original four-part practice song written for Amplifix. Not a cover. */
export const DEMO_PARTS: Record<DemoPartId, DemoNote[]> = {
  soprano: [
    note(72, 0, 2),
    note(74, 2, 2),
    note(76, 4, 2),
    note(74, 6, 2),
    note(72, 8, 2),
    note(71, 10, 2),
    note(72, 12, 4),
    note(76, 16, 2),
    note(74, 18, 2),
    note(72, 20, 2),
    note(71, 22, 2),
    note(69, 24, 2),
    note(71, 26, 2),
    note(72, 28, 4),
  ],
  alto: [
    note(67, 0, 2),
    note(67, 2, 2),
    note(69, 4, 2),
    note(67, 6, 2),
    note(65, 8, 2),
    note(64, 10, 2),
    note(64, 12, 4),
    note(69, 16, 2),
    note(67, 18, 2),
    note(65, 20, 2),
    note(64, 22, 2),
    note(64, 24, 2),
    note(64, 26, 2),
    note(64, 28, 4),
  ],
  tenor: [
    note(64, 0, 2),
    note(62, 2, 2),
    note(60, 4, 2),
    note(62, 6, 2),
    note(60, 8, 2),
    note(59, 10, 2),
    note(60, 12, 4),
    note(60, 16, 2),
    note(62, 18, 2),
    note(60, 20, 2),
    note(59, 22, 2),
    note(57, 24, 2),
    note(59, 26, 2),
    note(60, 28, 4),
  ],
  bass: [
    note(48, 0, 2),
    note(50, 2, 2),
    note(52, 4, 2),
    note(50, 6, 2),
    note(48, 8, 2),
    note(47, 10, 2),
    note(48, 12, 4),
    note(52, 16, 2),
    note(50, 18, 2),
    note(48, 20, 2),
    note(47, 22, 2),
    note(45, 24, 2),
    note(47, 26, 2),
    note(48, 28, 4),
  ],
};

export const DEMO_LYRICS: LyricLine[] = [
  { time: 0.15, text: "Hold the chord and keep it ringing" },
  { time: 4 * BEAT, text: "Every part is softly singing" },
  { time: 8 * BEAT, text: "Find your note and stay beside it" },
  { time: 12 * BEAT, text: "When we blend, the room can hear it" },
  { time: 16 * BEAT, text: "Lift the line, then let it settle" },
  { time: 20 * BEAT, text: "Match the pitch and keep the measure" },
  { time: 24 * BEAT, text: "Soprano, alto, tenor, bass" },
  { time: 28 * BEAT, text: "Hold the chord, and leave some space" },
];

export function demoDurationSec(): number {
  const last = DEMO_PARTS.soprano[DEMO_PARTS.soprano.length - 1];
  if (!last) return 0;
  return last.startSec + last.durationSec + 0.4;
}

export function demoMidiAt(part: DemoPartId, time: number): number | null {
  const notes = DEMO_PARTS[part];
  for (const item of notes) {
    if (time >= item.startSec && time < item.startSec + item.durationSec) return item.midi;
  }
  return null;
}
