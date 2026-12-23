import { describe, expect, it } from "vitest";
import {
  classifyVoiceType,
  formatOctaves,
  formatSemitones,
  octaveSpan,
  orderRange,
  scoreVoiceBand,
  semitoneSpan,
  summarizeRange,
  voiceBand,
} from "./range.ts";

describe("range span", () => {
  it("orders swapped ends and counts semitones and octaves", () => {
    expect(orderRange(72, 60)).toEqual({ lowestMidi: 60, highestMidi: 72 });
    expect(semitoneSpan(60, 72)).toBe(12);
    expect(octaveSpan(57, 81)).toBe(2);
    expect(formatSemitones(1)).toBe("1 semitone");
    expect(formatSemitones(24)).toBe("24 semitones");
    expect(formatOctaves(2)).toBe("2.0 octaves");
    expect(formatOctaves(1)).toBe("1.0 octave");
  });
});

describe("voice type classification", () => {
  it("classifies the typical comfortable band of each voice type", () => {
    expect(classifyVoiceType(60, 84).id).toBe("soprano");
    expect(classifyVoiceType(57, 81).id).toBe("mezzo-soprano");
    expect(classifyVoiceType(53, 77).id).toBe("alto");
    expect(classifyVoiceType(48, 72).id).toBe("tenor");
    expect(classifyVoiceType(45, 69).id).toBe("baritone");
    expect(classifyVoiceType(40, 64).id).toBe("bass");
  });

  it("still classifies when the ends are given high then low", () => {
    expect(classifyVoiceType(84, 60).label).toBe("Soprano");
    expect(classifyVoiceType(64, 40).label).toBe("Bass");
  });

  it("uses the midpoint when a range sits between neighboring bands", () => {
    expect(classifyVoiceType(59, 83).id).toBe("soprano");
    expect(classifyVoiceType(50, 74).id).toBe("tenor");
    expect(classifyVoiceType(42, 62).id).toBe("bass");
  });

  it("scores a matching band higher than a distant one", () => {
    const soprano = voiceBand("soprano");
    const bass = voiceBand("bass");
    expect(scoreVoiceBand(60, 84, soprano)).toBeGreaterThan(scoreVoiceBand(60, 84, bass));
    expect(scoreVoiceBand(40, 64, bass)).toBeGreaterThan(scoreVoiceBand(40, 64, soprano));
  });

  it("summarizes names, hertz, span, and voice type", () => {
    const summary = summarizeRange(57, 81);
    expect(summary.lowestName).toBe("A3");
    expect(summary.highestName).toBe("A5");
    expect(summary.lowestHz).toBeCloseTo(220, 5);
    expect(summary.highestHz).toBeCloseTo(880, 5);
    expect(summary.semitones).toBe(24);
    expect(summary.octaves).toBe(2);
    expect(summary.voiceType).toBe("mezzo-soprano");
    expect(summary.voiceLabel).toBe("Mezzo-Soprano");
  });
});
