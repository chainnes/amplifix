import { describe, expect, it } from "vitest";
import { PART_IDS } from "./parts.ts";
import { SONGS, getSong } from "./songs.ts";
import { noteSpan } from "./timing.ts";

describe("built-in songs", () => {
  it("has unique ids and a line for every part", () => {
    const ids = SONGS.map((song) => song.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const song of SONGS) {
      for (const part of PART_IDS) {
        expect(song.parts[part].length).toBeGreaterThan(0);
      }
    }
  });

  it("keeps notes inside their phrases without overlap", () => {
    for (const song of SONGS) {
      for (const part of PART_IDS) {
        const notes = song.parts[part];
        for (let index = 1; index < notes.length; index += 1) {
          const previous = notes[index - 1];
          const note = notes[index];
          if (!previous || !note) continue;
          expect(note.startBeat).toBeGreaterThanOrEqual(previous.startBeat + previous.durationBeats - 1e-9);
          expect(note.durationBeats).toBeGreaterThan(0);
          expect(note.midi).toBeGreaterThanOrEqual(40);
          expect(note.midi).toBeLessThanOrEqual(84);
        }
        for (const note of notes) {
          const hits = song.phrases.filter(
            (phrase) => note.startBeat >= phrase.startBeat && note.startBeat < phrase.endBeat,
          );
          expect(hits).toHaveLength(1);
        }
      }
    }
  });

  it("puts the soprano scale on C major", () => {
    const scale = getSong("scale");
    expect(scale.parts.soprano.map((note) => note.midi)).toEqual([
      60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60,
    ]);
    expect(scale.parts.alto.map((note) => note.midi)[3]).toBe(58);
    expect(scale.parts.tenor.map((note) => note.midi)[6]).toBe(66);
  });

  it("stacks the arpeggio as a C major chord on every step", () => {
    const arpeggio = getSong("arpeggio");
    for (const step of [0, 1, 2, 3, 7]) {
      const classes = PART_IDS.map((part) => {
        const midi = arpeggio.parts[part][step]?.midi ?? 0;
        return ((midi % 12) + 12) % 12;
      });
      expect(new Set(classes)).toEqual(new Set([0, 4, 7]));
    }
  });

  it("follows the public-domain Silent Night melody", () => {
    const carol = getSong("silent-night");
    expect(carol.parts.soprano.map((note) => note.midi)).toEqual([
      67, 69, 67, 64, 67, 69, 67, 64, 74, 74, 71, 72, 72, 67, 69, 69, 72, 71, 69, 67, 69, 67, 64,
    ]);
    expect(carol.parts.soprano.map((note) => note.durationBeats)).toEqual([
      1.5, 0.5, 1, 3, 1.5, 0.5, 1, 3, 2, 1, 3, 2, 1, 3, 2, 1, 1.5, 0.5, 1, 1.5, 0.5, 1, 3,
    ]);
    const first = carol.parts.bass[0];
    if (!first) throw new Error("missing bass note");
    const span = noteSpan(carol, first);
    expect(span.startSec).toBeCloseTo((carol.leadInBeats * 60) / carol.bpm, 5);
    expect(span.endSec).toBeGreaterThan(span.startSec);
  });
});
