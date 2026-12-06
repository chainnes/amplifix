import { describe, expect, it } from "vitest";
import { DEMO_CENTS, demoMidiAt } from "./demoSinger.ts";

describe("demo singer", () => {
  const notes = [
    { midi: 60, startSec: 2, endSec: 4 },
    { midi: 62, startSec: 4, endSec: 6 },
  ];

  it("is silent before the first note", () => {
    expect(demoMidiAt(notes, 0.4)).toBeNull();
    expect(demoMidiAt(notes, 6)).toBeNull();
  });

  it("sits on the written note plus that note's cents offset", () => {
    const songTime = 3;
    const midi = demoMidiAt(notes, songTime);
    const expected = 60 + (DEMO_CENTS[0] ?? 0) / 100 + Math.sin(songTime * 16) * 0.03;
    expect(midi).toBeCloseTo(expected, 5);
  });

  it("moves to the next written note", () => {
    const songTime = 5;
    const midi = demoMidiAt(notes, songTime);
    expect(midi).not.toBeNull();
    expect(Math.abs((midi ?? 0) - 62)).toBeLessThan(0.5);
  });
});
