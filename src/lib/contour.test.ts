import { describe, expect, it } from "vitest";
import { midiToFreq } from "./pitch.ts";
import {
  barsFromFrames,
  contourMidiAt,
  extractContourFromPcm,
  fitContourToRange,
  resampleLinear,
  runningAccuracy,
  scorePitchAgainstTarget,
  sineTone,
} from "./contour.ts";

describe("offline pitch contour extraction", () => {
  it("finds A4 in a steady sine wave", () => {
    const samples = sineTone(440, 0.8, 16000);
    const contour = extractContourFromPcm(samples, 16000, 0.8);
    const voiced = contour.frames.filter((frame) => frame.midi != null);
    expect(voiced.length).toBeGreaterThan(8);
    const mid = voiced[Math.floor(voiced.length / 2)]?.midi ?? 0;
    expect(mid).toBeGreaterThan(68.6);
    expect(mid).toBeLessThan(69.4);
    expect(contour.bars.length).toBeGreaterThan(0);
    expect(contour.bars[0]?.name).toBe("A4");
  });

  it("tracks a two-note phrase and labels the bars", () => {
    const first = sineTone(midiToFreq(60), 0.5, 16000);
    const second = sineTone(midiToFreq(64), 0.5, 16000);
    const samples = new Float32Array(first.length + second.length);
    samples.set(first, 0);
    samples.set(second, first.length);
    const contour = extractContourFromPcm(samples, 16000, 1);
    const names = contour.bars.map((bar) => bar.name);
    expect(names).toContain("C4");
    expect(names).toContain("E4");
    const atFirst = contourMidiAt(contour, 0.25);
    const atSecond = contourMidiAt(contour, 0.75);
    expect(atFirst).not.toBeNull();
    expect(atSecond).not.toBeNull();
    expect(Math.abs((atFirst ?? 0) - 60)).toBeLessThan(0.6);
    expect(Math.abs((atSecond ?? 0) - 64)).toBeLessThan(0.6);
  });

  it("resamples without changing a constant signal", () => {
    const input = new Float32Array([0.2, 0.2, 0.2, 0.2]);
    const output = resampleLinear(input, 16000, 8000);
    expect(output.length).toBe(2);
    expect(output[0]).toBeCloseTo(0.2, 5);
  });

  it("groups nearby frames into one bar", () => {
    const bars = barsFromFrames([
      { time: 0.1, midi: 60.1, clarity: 0.9 },
      { time: 0.14, midi: 60.0, clarity: 0.9 },
      { time: 0.18, midi: 59.9, clarity: 0.9 },
      { time: 0.22, midi: null, clarity: 0.2 },
      { time: 0.3, midi: 64.0, clarity: 0.95 },
      { time: 0.36, midi: 64.1, clarity: 0.95 },
      { time: 0.42, midi: 64.0, clarity: 0.95 },
    ]);
    expect(bars).toHaveLength(2);
    expect(bars[0]?.midi).toBe(60);
    expect(bars[1]?.midi).toBe(64);
  });
});

describe("contour scoring and range fit", () => {
  it("scores live pitch against the target contour", () => {
    expect(scorePitchAgainstTarget(69.1, 69).band).toBe("in tune");
    expect(scorePitchAgainstTarget(69.4, 69).band).toBe("close");
    expect(scorePitchAgainstTarget(70.2, 69).band).toBe("off");
    expect(scorePitchAgainstTarget(null, 69).band).toBe("listening");
    expect(
      runningAccuracy([
        { liveMidi: 60, targetMidi: 60 },
        { liveMidi: 60.2, targetMidi: 60 },
        { liveMidi: 62, targetMidi: 60 },
      ]),
    ).toBe(67);
  });

  it("reports how a contour sits in a saved vocal range", () => {
    const samples = sineTone(midiToFreq(72), 0.6, 16000);
    const contour = extractContourFromPcm(samples, 16000, 0.6);
    const fit = fitContourToRange(contour, 60, 76);
    expect(fit.total).toBeGreaterThan(0);
    expect(fit.inside).toBe(fit.total);
    const tight = fitContourToRange(contour, 48, 60);
    expect(tight.outside).toBeGreaterThan(0);
    expect(tight.outsideNames).toContain("C5");
  });
});
