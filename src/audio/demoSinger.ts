/** Fixed cents offsets so a preview run shows in-tune, close, flat, and sharp notes. */
export const DEMO_CENTS = [
  0, 8, -12, 16, -20, 32, -38, 44, -44, 12, -8, 4, 36, -16, 20, -32, 6, -14, 10, 34, -22, 18, -6, 40,
] as const;

const GLIDE_SEC = 0.12;
const VIBRATO_CENTS = 3;

export type DemoNote = {
  midi: number;
  startSec: number;
  endSec: number;
};

/** Scripted pitch, in fractional MIDI, for the demo singer. Null means silence. */
export function demoMidiAt(notes: readonly DemoNote[], songTime: number): number | null {
  const index = notes.findIndex((note) => songTime >= note.startSec && songTime < note.endSec);
  if (index < 0) return null;
  const note = notes[index];
  if (!note) return null;
  const bias = (DEMO_CENTS[index % DEMO_CENTS.length] ?? 0) / 100;
  const target = note.midi + bias;
  let midi = target;
  const into = songTime - note.startSec;
  const previous = index > 0 ? notes[index - 1] : undefined;
  if (into < GLIDE_SEC && previous && note.startSec - previous.endSec < 0.06) {
    const previousBias = (DEMO_CENTS[(index - 1) % DEMO_CENTS.length] ?? 0) / 100;
    const from = previous.midi + previousBias;
    midi = from + (target - from) * (into / GLIDE_SEC);
  }
  return midi + Math.sin(songTime * 16) * (VIBRATO_CENTS / 100);
}
