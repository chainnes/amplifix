import { describe, expect, it } from "vitest";
import { getSong } from "../data/songs.ts";
import { classifyNoteFit, matchPart, partMidiRange, recommendParts } from "./rangeMatch.ts";

describe("note fit", () => {
  it("marks notes inside, near, or outside the comfortable range", () => {
    expect(classifyNoteFit(60, 55, 72)).toBe("inside");
    expect(classifyNoteFit(55, 55, 72)).toBe("inside");
    expect(classifyNoteFit(53, 55, 72)).toBe("near");
    expect(classifyNoteFit(74, 55, 72)).toBe("near");
    expect(classifyNoteFit(50, 55, 72)).toBe("outside");
    expect(classifyNoteFit(76, 55, 72)).toBe("outside");
  });
});

describe("SATB part matching", () => {
  it("reads the written span of a built-in part", () => {
    const carol = getSong("silent-night");
    expect(partMidiRange(carol.parts.soprano)).toEqual({ lowestMidi: 64, highestMidi: 74 });
    expect(partMidiRange(carol.parts.bass)).toEqual({ lowestMidi: 48, highestMidi: 55 });
  });

  it("flags Silent Night soprano notes that sit outside a narrow alto range", () => {
    const match = matchPart(getSong("silent-night"), "soprano", 53, 69);
    expect(match.outsideNotes).toContain("D5");
    expect(match.outside).toBeGreaterThan(0);
    expect(match.coverage).toBeLessThan(1);
  });

  it("gives a full inside score when the part sits in the detected range", () => {
    const match = matchPart(getSong("silent-night"), "bass", 45, 60);
    expect(match.inside).toBe(match.total);
    expect(match.near).toBe(0);
    expect(match.outside).toBe(0);
    expect(match.coverage).toBe(1);
  });

  it("recommends soprano for a high comfortable range", () => {
    const recommendation = recommendParts(60, 84);
    expect(recommendation.bestPart).toBe("soprano");
    expect(recommendation.songs).toHaveLength(3);
    const carol = recommendation.songs.find((song) => song.songId === "silent-night");
    expect(carol?.best.part).toBe("soprano");
  });

  it("recommends bass for a low comfortable range", () => {
    const recommendation = recommendParts(40, 64);
    expect(recommendation.bestPart).toBe("bass");
    const scale = recommendation.songs.find((song) => song.songId === "scale");
    expect(scale?.best.part).toBe("bass");
  });

  it("notes when recommended-part notes sit near or outside the range", () => {
    const recommendation = recommendParts(60, 70);
    expect(recommendation.summary.toLowerCase()).toMatch(/near or outside|fits the built-in songs/);
    const carol = recommendation.songs.find((song) => song.songId === "silent-night");
    const soprano = carol?.parts.find((part) => part.part === "soprano");
    expect((soprano?.outside ?? 0) + (soprano?.near ?? 0)).toBeGreaterThan(0);
  });
});
