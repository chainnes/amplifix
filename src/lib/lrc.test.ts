import { describe, expect, it } from "vitest";
import {
  activeLyricIndex,
  applyTapTimes,
  formatLrcTime,
  looksLikeLrc,
  lyricsAreSynced,
  parseLrc,
  parseLyrics,
  parsePlainLyrics,
  serializeLrc,
} from "./lrc.ts";

describe("LRC parsing and serialization", () => {
  it("reads timestamps, metadata, and repeated tags", () => {
    const source = `[ti:Hold the Chord]
[ar:Amplifix]
[00:00.80]Hold the chord and keep it ringing
[00:04.00][00:12.00]Every part is softly singing
[00:08.5]Find your note
`;
    const doc = parseLrc(source);
    expect(doc.meta.ti).toBe("Hold the Chord");
    expect(doc.meta.ar).toBe("Amplifix");
    expect(doc.lines.map((line) => line.text)).toEqual([
      "Hold the chord and keep it ringing",
      "Every part is softly singing",
      "Find your note",
      "Every part is softly singing",
    ]);
    expect(doc.lines[0]?.time).toBeCloseTo(0.8, 5);
    expect(doc.lines[1]?.time).toBeCloseTo(4, 5);
    expect(doc.lines[2]?.time).toBeCloseTo(8.5, 5);
    expect(doc.lines[3]?.time).toBeCloseTo(12, 5);
  });

  it("round-trips timed lyrics through serialize", () => {
    const lines = [
      { time: 0.8, text: "Hold the chord and keep it ringing" },
      { time: 4, text: "Every part is softly singing" },
    ];
    const text = serializeLrc(lines, { ti: "Hold the Chord" });
    expect(text).toContain("[ti:Hold the Chord]");
    expect(text).toContain("[00:00.80]Hold the chord and keep it ringing");
    const parsed = parseLrc(text);
    expect(parsed.lines).toEqual(lines);
  });

  it("parses plain lyrics and detects LRC", () => {
    expect(looksLikeLrc("Just a line")).toBe(false);
    expect(looksLikeLrc("[00:01.00]Just a line")).toBe(true);
    expect(parsePlainLyrics("One\n\nTwo\n")).toEqual([
      { time: null, text: "One" },
      { time: null, text: "Two" },
    ]);
    expect(parseLyrics("One\nTwo").lines[0]?.time).toBeNull();
  });

  it("formats LRC times with centiseconds", () => {
    expect(formatLrcTime(0)).toBe("00:00.00");
    expect(formatLrcTime(65.04)).toBe("01:05.04");
  });
});

describe("tap to sync helpers", () => {
  it("finds the active line for a playback time", () => {
    const lines = [
      { time: 0.5, text: "A" },
      { time: 2, text: "B" },
      { time: 4, text: "C" },
    ];
    expect(activeLyricIndex(lines, 0)).toBe(-1);
    expect(activeLyricIndex(lines, 0.5)).toBe(0);
    expect(activeLyricIndex(lines, 3.2)).toBe(1);
    expect(activeLyricIndex(lines, 9)).toBe(2);
  });

  it("applies tap timestamps in order", () => {
    const lines = parsePlainLyrics("A\nB\nC");
    const synced = applyTapTimes(lines, [1.2, 3.4]);
    expect(synced[0]?.time).toBeCloseTo(1.2);
    expect(synced[1]?.time).toBeCloseTo(3.4);
    expect(synced[2]?.time).toBeNull();
    expect(lyricsAreSynced(synced)).toBe(false);
    expect(lyricsAreSynced(applyTapTimes(lines, [1, 2, 3]))).toBe(true);
  });
});
