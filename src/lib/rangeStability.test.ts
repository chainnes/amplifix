import { describe, expect, it } from "vitest";
import {
  filterOutlierMidis,
  GLITCH_MS,
  HOLD_LOCK_MS,
  HoldLock,
  RANGE_CLARITY_MIN,
  SWEEP_STABLE_MS,
  SweepTracker,
  type RangeSample,
} from "./rangeStability.ts";

function holdNote(lock: HoldLock, midi: number, startMs: number, durationMs: number, step = 40, clarity = 0.96) {
  let snapshot = lock.snapshot();
  for (let time = startMs; time <= startMs + durationMs; time += step) {
    snapshot = lock.push({ timeMs: time, midi, clarity });
  }
  return snapshot;
}

describe("HoldLock", () => {
  it("locks a steady note after the hold window", () => {
    const lock = new HoldLock();
    const before = holdNote(lock, 57, 0, HOLD_LOCK_MS - 80);
    expect(before.lockedMidi).toBeNull();
    expect(before.progress).toBeGreaterThan(0.8);
    const after = lock.push({ timeMs: HOLD_LOCK_MS, midi: 57.08, clarity: 0.97 });
    expect(after.lockedMidi).toBe(57);
    expect(after.progress).toBe(1);
  });

  it("does not lock a note with weak clarity", () => {
    const lock = new HoldLock();
    const snapshot = holdNote(lock, 60, 0, HOLD_LOCK_MS + 200, 40, RANGE_CLARITY_MIN - 0.1);
    expect(snapshot.lockedMidi).toBeNull();
    expect(snapshot.candidateMidi).toBeNull();
  });

  it("ignores a brief octave jump and still locks the original note", () => {
    const lock = new HoldLock();
    holdNote(lock, 52, 0, 700);
    lock.push({ timeMs: 740, midi: 64, clarity: 0.95 });
    lock.push({ timeMs: 780, midi: 64.1, clarity: 0.94 });
    const snapshot = holdNote(lock, 52.05, 820, HOLD_LOCK_MS);
    expect(snapshot.lockedMidi).toBe(52);
  });

  it("ignores a short dropout without resetting the hold", () => {
    const lock = new HoldLock();
    holdNote(lock, 48, 0, 600);
    lock.push({ timeMs: 640, midi: null, clarity: 0.2 });
    lock.push({ timeMs: 640 + GLITCH_MS - 40, midi: null, clarity: 0.1 });
    const snapshot = holdNote(lock, 48, 800, HOLD_LOCK_MS);
    expect(snapshot.lockedMidi).toBe(48);
  });

  it("restarts the hold when a new note is sustained", () => {
    const lock = new HoldLock();
    holdNote(lock, 55, 0, 500);
    const switched = holdNote(lock, 60, 700, GLITCH_MS + 80);
    expect(switched.lockedMidi).toBeNull();
    expect(switched.candidateMidi).toBe(60);
    const locked = holdNote(lock, 60, 700 + GLITCH_MS + 80, HOLD_LOCK_MS);
    expect(locked.lockedMidi).toBe(60);
  });

  it("resets after a long silence", () => {
    const lock = new HoldLock();
    holdNote(lock, 50, 0, 400);
    const snapshot = lock.push({ timeMs: 400 + GLITCH_MS + 50, midi: null, clarity: 0 });
    expect(snapshot.candidateMidi).toBeNull();
    expect(snapshot.progress).toBe(0);
  });
});

describe("SweepTracker", () => {
  function feed(tracker: SweepTracker, midi: number | null, startMs: number, durationMs: number, clarity = 0.96) {
    let snapshot = tracker.snapshot();
    for (let time = startMs; time <= startMs + durationMs; time += 40) {
      const sample: RangeSample = { timeMs: time, midi, clarity };
      snapshot = tracker.push(sample);
    }
    return snapshot;
  }

  it("records lowest and highest notes that stay stable", () => {
    const tracker = new SweepTracker();
    feed(tracker, 60, 0, SWEEP_STABLE_MS + 40);
    feed(tracker, 48, 700, SWEEP_STABLE_MS + 40);
    const snapshot = feed(tracker, 72, 1400, SWEEP_STABLE_MS + 40);
    expect(snapshot.lowestMidi).toBe(48);
    expect(snapshot.highestMidi).toBe(72);
    expect(snapshot.stableCount).toBeGreaterThanOrEqual(3);
  });

  it("does not stretch the range for a brief passing tone or octave blip", () => {
    const tracker = new SweepTracker();
    feed(tracker, 55, 0, SWEEP_STABLE_MS + 80);
    tracker.push({ timeMs: 700, midi: 67, clarity: 0.95 });
    tracker.push({ timeMs: 740, midi: 79, clarity: 0.93 });
    const snapshot = feed(tracker, 55, 780, 200);
    expect(snapshot.lowestMidi).toBe(55);
    expect(snapshot.highestMidi).toBe(55);
  });

  it("ignores unstable glides until a note settles", () => {
    const tracker = new SweepTracker();
    let time = 0;
    for (let midi = 50; midi <= 62; midi += 0.8) {
      tracker.push({ timeMs: time, midi, clarity: 0.95 });
      time += 40;
    }
    expect(tracker.snapshot().lowestMidi).toBeNull();
    const settled = feed(tracker, 62, time, SWEEP_STABLE_MS + 280);
    expect(settled.lowestMidi).toBe(62);
    expect(settled.highestMidi).toBe(62);
  });
});

describe("filterOutlierMidis", () => {
  it("drops an isolated spike between neighboring notes", () => {
    expect(filterOutlierMidis([60, 60, 72, 61, 61])).toEqual([60, 60, 61, 61]);
  });

  it("keeps a real leap that continues", () => {
    expect(filterOutlierMidis([60, 64, 67, 67])).toEqual([60, 64, 67, 67]);
  });
});
