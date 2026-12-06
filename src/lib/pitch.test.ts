import { describe, expect, it } from "vitest";
import {
  centsFromTarget,
  formatCents,
  freqToMidi,
  leanWord,
  median,
  readoutLabel,
  midiToFreq,
  nearestNote,
  spellMidi,
} from "./pitch.ts";

describe("frequency and midi", () => {
  it("maps A4 to 440 Hz and back", () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 8);
    expect(freqToMidi(440)).toBeCloseTo(69, 8);
  });

  it("maps the octave below A4 to 220 Hz", () => {
    expect(midiToFreq(57)).toBeCloseTo(220, 8);
    expect(freqToMidi(220)).toBeCloseTo(57, 8);
  });

  it("maps middle C close to 261.63 Hz", () => {
    expect(midiToFreq(60)).toBeCloseTo(261.6256, 3);
    expect(freqToMidi(midiToFreq(60))).toBeCloseTo(60, 6);
  });

  it("round-trips a handful of midi notes", () => {
    for (const midi of [36, 48, 55, 64, 72, 81]) {
      expect(freqToMidi(midiToFreq(midi))).toBeCloseTo(midi, 6);
    }
  });

  it("rejects frequencies that are not positive", () => {
    expect(freqToMidi(0)).toBeNull();
    expect(freqToMidi(-10)).toBeNull();
    expect(freqToMidi(Number.NaN)).toBeNull();
    expect(freqToMidi(Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe("cents", () => {
  it("is zero when the frequency is the target", () => {
    expect(centsFromTarget(440, 69)).toBeCloseTo(0, 6);
  });

  it("is +50 when the frequency is one quarter tone sharp", () => {
    expect(centsFromTarget(midiToFreq(69.5), 69)).toBeCloseTo(50, 5);
  });

  it("is -50 when the frequency is one quarter tone flat", () => {
    expect(centsFromTarget(midiToFreq(68.5), 69)).toBeCloseTo(-50, 5);
  });

  it("is about +100 one semitone up, before nearest-note wrapping", () => {
    expect(centsFromTarget(midiToFreq(70), 69)).toBeCloseTo(100, 5);
  });

  it("returns null for a silent frequency", () => {
    expect(centsFromTarget(0, 69)).toBeNull();
  });
});

describe("nearest note", () => {
  it("names A4 at 0 cents for 440 Hz", () => {
    const note = nearestNote(440);
    expect(note).not.toBeNull();
    expect(note?.name).toBe("A4");
    expect(note?.midi).toBe(69);
    expect(note?.cents).toBeCloseTo(0, 5);
  });

  it("keeps a pitch that is exactly 50 cents sharp on the lower note", () => {
    const note = nearestNote(midiToFreq(69.5));
    expect(note?.name).toBe("A4");
    expect(note?.cents).toBeCloseTo(50, 4);
  });

  it("labels a pitch just past the halfway point as the upper note, flat", () => {
    const note = nearestNote(midiToFreq(69.6), "sharp");
    expect(note?.name).toBe("A#4");
    expect(note?.cents).toBeCloseTo(-40, 4);
  });

  it("shows about −10 cents when the singer is 10 cents flat of C4", () => {
    const note = nearestNote(midiToFreq(60 - 0.1));
    expect(note?.name).toBe("C4");
    expect(note?.midi).toBe(60);
    expect(note?.cents).toBeCloseTo(-10, 4);
  });

  it("returns null for an unusable frequency", () => {
    expect(nearestNote(-1)).toBeNull();
  });
});

describe("spelling", () => {
  it("spells accidentals with sharps or flats", () => {
    expect(spellMidi(60)).toBe("C4");
    expect(spellMidi(61, "sharp")).toBe("C#4");
    expect(spellMidi(61, "flat")).toBe("Db4");
    expect(spellMidi(70, "sharp")).toBe("A#4");
    expect(spellMidi(70, "flat")).toBe("Bb4");
    expect(spellMidi(58, "flat")).toBe("Bb3");
    expect(spellMidi(66, "sharp")).toBe("F#4");
  });
});

describe("readout helpers", () => {
  it("formats signed cents", () => {
    expect(formatCents(0)).toBe("0¢");
    expect(formatCents(3.4)).toBe("+3¢");
    expect(formatCents(-12.2)).toBe("−12¢");
  });

  it("names the lean from the cent window", () => {
    expect(leanWord(null)).toBe("listening");
    expect(leanWord(0)).toBe("in tune");
    expect(leanWord(25)).toBe("in tune");
    expect(leanWord(-25)).toBe("in tune");
    expect(leanWord(-25.2)).toBe("flat");
    expect(leanWord(40)).toBe("sharp");
  });

  it("labels close notes with a direction, and far notes as flat or sharp", () => {
    expect(readoutLabel(null)).toBe("Listening");
    expect(readoutLabel(10)).toBe("In tune");
    expect(readoutLabel(-30)).toBe("Close, flat");
    expect(readoutLabel(42)).toBe("Close, sharp");
    expect(readoutLabel(50)).toBe("Close, sharp");
    expect(readoutLabel(60)).toBe("Sharp");
    expect(readoutLabel(-70)).toBe("Flat");
  });

  it("takes the middle of an odd or even list", () => {
    expect(median([4, 1, 9])).toBe(4);
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });
});
