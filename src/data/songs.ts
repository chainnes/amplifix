import type { Accidental, NoteEvent, PartId, Phrase, Song } from "../types.ts";

const SHARP: Record<PartId, Accidental> = {
  soprano: "sharp",
  alto: "sharp",
  tenor: "sharp",
  bass: "sharp",
};

const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12] as const;

function scaleMidis(tonic: number): number[] {
  const up = MAJOR.map((step) => tonic + step);
  const down = MAJOR.slice(0, -1)
    .reverse()
    .map((step) => tonic + step);
  return [...up, ...down];
}

function heldLine(midis: readonly number[], beatsEach: number): NoteEvent[] {
  return midis.map((midi, index) => ({
    midi,
    startBeat: index * beatsEach,
    durationBeats: beatsEach,
  }));
}

const scaleParts: Record<PartId, NoteEvent[]> = {
  soprano: heldLine(scaleMidis(60), 2),
  alto: heldLine(scaleMidis(53), 2),
  tenor: heldLine(scaleMidis(55), 2),
  bass: heldLine(scaleMidis(48), 2),
};

const scalePhrases: Phrase[] = [
  { id: "up", label: "Up the scale", startBeat: 0, endBeat: 16 },
  { id: "down", label: "Down the scale", startBeat: 16, endBeat: 30 },
];

const arpeggioPattern: Record<PartId, number[]> = {
  soprano: [60, 64, 67, 72, 67, 64, 60],
  alto: [55, 60, 64, 67, 64, 60, 55],
  tenor: [52, 55, 60, 64, 60, 55, 52],
  bass: [48, 52, 55, 60, 55, 52, 48],
};

const arpeggioParts = {
  soprano: heldLine([...arpeggioPattern.soprano, ...arpeggioPattern.soprano], 2),
  alto: heldLine([...arpeggioPattern.alto, ...arpeggioPattern.alto], 2),
  tenor: heldLine([...arpeggioPattern.tenor, ...arpeggioPattern.tenor], 2),
  bass: heldLine([...arpeggioPattern.bass, ...arpeggioPattern.bass], 2),
} satisfies Record<PartId, NoteEvent[]>;

const arpeggioPhrases: Phrase[] = [
  { id: "up-1", label: "Up", startBeat: 0, endBeat: 8 },
  { id: "down-1", label: "Down", startBeat: 8, endBeat: 14 },
  { id: "up-2", label: "Up again", startBeat: 14, endBeat: 22 },
  { id: "down-2", label: "Down again", startBeat: 22, endBeat: 28 },
];

/**
 * Opening of Silent Night in C, 3/4.
 * Rhythm follows the familiar public-domain form:
 * dotted quarter, eighth, quarter, dotted half — then the later bars.
 * Melody: Franz Xaver Gruber, 1818. The chords are a simple practice voicing.
 */
const SILENT_NIGHT: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
  // Silent night
  [0, 1.5, 67, 64, 60, 48],
  [1.5, 0.5, 69, 64, 60, 48],
  [2, 1, 67, 64, 60, 48],
  [3, 3, 64, 60, 55, 48],
  // Holy night
  [6, 1.5, 67, 64, 60, 48],
  [7.5, 0.5, 69, 64, 60, 48],
  [8, 1, 67, 64, 60, 48],
  [9, 3, 64, 60, 55, 48],
  // All is calm
  [12, 2, 74, 71, 62, 55],
  [14, 1, 74, 71, 62, 55],
  [15, 3, 71, 67, 62, 55],
  // All is bright
  [18, 2, 72, 67, 64, 48],
  [20, 1, 72, 67, 64, 48],
  [21, 3, 67, 64, 60, 48],
  // Round yon virgin
  [24, 2, 69, 65, 60, 53],
  [26, 1, 69, 65, 60, 53],
  [27, 1.5, 72, 67, 64, 48],
  [28.5, 0.5, 71, 67, 62, 55],
  [29, 1, 69, 65, 60, 53],
  // Mother and child
  [30, 1.5, 67, 64, 60, 48],
  [31.5, 0.5, 69, 64, 60, 48],
  [32, 1, 67, 64, 60, 48],
  [33, 3, 64, 60, 55, 48],
];

function choir(
  blocks: ReadonlyArray<readonly [number, number, number, number, number, number]>,
): Record<PartId, NoteEvent[]> {
  const parts: Record<PartId, NoteEvent[]> = { soprano: [], alto: [], tenor: [], bass: [] };
  for (const [startBeat, durationBeats, soprano, alto, tenor, bass] of blocks) {
    parts.soprano.push({ midi: soprano, startBeat, durationBeats });
    parts.alto.push({ midi: alto, startBeat, durationBeats });
    parts.tenor.push({ midi: tenor, startBeat, durationBeats });
    parts.bass.push({ midi: bass, startBeat, durationBeats });
  }
  return parts;
}

const silentNightParts = choir(SILENT_NIGHT);

const silentNightPhrases: Phrase[] = [
  { id: "silent", label: "Silent night", startBeat: 0, endBeat: 6 },
  { id: "holy", label: "Holy night", startBeat: 6, endBeat: 12 },
  { id: "calm", label: "All is calm", startBeat: 12, endBeat: 18 },
  { id: "bright", label: "All is bright", startBeat: 18, endBeat: 24 },
  { id: "virgin", label: "Round yon virgin", startBeat: 24, endBeat: 30 },
  { id: "child", label: "Mother and child", startBeat: 30, endBeat: 36 },
];

export const SONGS: readonly Song[] = [
  {
    id: "scale",
    title: "Major scale",
    kicker: "Warm-up",
    summary:
      "Sing a major scale up and back down. Each note is held long enough to settle. The other parts sit this one out.",
    bpm: 72,
    beatsPerBar: 4,
    leadInBeats: 4,
    texture: "solo",
    phrases: scalePhrases,
    accidentals: {
      soprano: "sharp",
      alto: "flat",
      tenor: "sharp",
      bass: "sharp",
    },
    parts: scaleParts,
  },
  {
    id: "arpeggio",
    title: "C major arpeggio",
    kicker: "Exercise",
    summary:
      "Each part outlines C major in its own octave. Turn the other parts on and you are singing inside a chord.",
    bpm: 80,
    beatsPerBar: 4,
    leadInBeats: 4,
    texture: "satb",
    phrases: arpeggioPhrases,
    accidentals: SHARP,
    parts: arpeggioParts,
  },
  {
    id: "silent-night",
    title: "Silent Night",
    kicker: "Carol",
    summary:
      "The opening of Silent Night in four parts. Sing your line and let the others hold the harmony.",
    credit: "Melody: Franz Xaver Gruber, 1818, public domain. Harmony written for this practice tool.",
    bpm: 66,
    beatsPerBar: 3,
    leadInBeats: 3,
    texture: "satb",
    phrases: silentNightPhrases,
    accidentals: SHARP,
    parts: silentNightParts,
  },
];

export function getSong(id: string): Song {
  const song = SONGS.find((item) => item.id === id);
  if (!song) throw new Error(`Unknown song: ${id}`);
  return song;
}
