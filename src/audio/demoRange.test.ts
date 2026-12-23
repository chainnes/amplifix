import { describe, expect, it } from "vitest";
import { classifyVoiceType } from "../lib/range.ts";
import { HoldLock, SweepTracker } from "../lib/rangeStability.ts";
import { demoRangeDurationMs, demoRangeMidiAt, demoVoiceById } from "./demoRange.ts";

describe("demo range voice", () => {
  it("holds the lowest note, then the highest note, in guided mode", () => {
    const voice = demoVoiceById("alto");
    expect(demoRangeMidiAt("guided", voice, 100)).toBeNull();
    const low = demoRangeMidiAt("guided", voice, 1200);
    const high = demoRangeMidiAt("guided", voice, 3600);
    expect(low).not.toBeNull();
    expect(high).not.toBeNull();
    expect(Math.abs((low ?? 0) - voice.lowestMidi)).toBeLessThan(0.1);
    expect(Math.abs((high ?? 0) - voice.highestMidi)).toBeLessThan(0.1);
  });

  it("lets the stability filter lock a guided demo range", () => {
    const voice = demoVoiceById("tenor");
    const lowLock = new HoldLock();
    const highLock = new HoldLock();
    let lowest: number | null = null;
    let highest: number | null = null;
    for (let time = 0; time <= demoRangeDurationMs("guided"); time += 40) {
      const midi = demoRangeMidiAt("guided", voice, time);
      const sample = { timeMs: time, midi, clarity: midi == null ? 0 : 1 };
      if (lowest == null) {
        lowest = lowLock.push(sample).lockedMidi;
      } else if (highest == null) {
        highest = highLock.push(sample).lockedMidi;
      }
    }
    expect(lowest).toBe(voice.lowestMidi);
    expect(highest).toBe(voice.highestMidi);
    expect(classifyVoiceType(lowest ?? 0, highest ?? 0).id).toBe("tenor");
  });

  it("lets a free sweep collect the demo extremes", () => {
    const voice = demoVoiceById("bass");
    const tracker = new SweepTracker();
    for (let time = 0; time <= demoRangeDurationMs("sweep"); time += 40) {
      const midi = demoRangeMidiAt("sweep", voice, time);
      tracker.push({ timeMs: time, midi, clarity: midi == null ? 0 : 1 });
    }
    const snapshot = tracker.snapshot();
    expect(snapshot.lowestMidi).toBe(voice.lowestMidi);
    expect(snapshot.highestMidi).toBe(voice.highestMidi);
  });
});
