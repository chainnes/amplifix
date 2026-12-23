import { CLARITY_MIN } from "./pitch.ts";

/** Hold a steady note this long before a guided step locks. */
export const HOLD_LOCK_MS = 1200;

/** A free-sweep note must stay steady this long before it can stretch the range. */
export const SWEEP_STABLE_MS = 450;

/** Stay within this many semitones of the candidate to count as the same note. */
export const STABILITY_SEMITONES = 0.55;

/** Brief dropouts or jumps shorter than this do not reset a hold. */
export const GLITCH_MS = 180;

export const RANGE_CLARITY_MIN = CLARITY_MIN;

export type RangeSample = {
  timeMs: number;
  midi: number | null;
  clarity: number;
};

export type HoldSnapshot = {
  candidateMidi: number | null;
  lockedMidi: number | null;
  progress: number;
  stable: boolean;
};

export type SweepSnapshot = {
  lowestMidi: number | null;
  highestMidi: number | null;
  currentMidi: number | null;
  progress: number;
  stableCount: number;
};

function usable(sample: RangeSample): boolean {
  return sample.midi != null && Number.isFinite(sample.midi) && sample.clarity >= RANGE_CLARITY_MIN;
}

function nearestMidi(midi: number): number {
  return Math.round(midi);
}

function closeEnough(midi: number, candidate: number): boolean {
  return Math.abs(midi - candidate) <= STABILITY_SEMITONES;
}

/**
 * Locks a guided note after it stays steady, while ignoring brief glitches
 * and single-frame octave jumps.
 */
export class HoldLock {
  private readonly lockMs: number;
  private candidateMidi: number | null = null;
  private lockedMidi: number | null = null;
  private holdStartedAt: number | null = null;
  private lastGoodAt: number | null = null;
  private rivalMidi: number | null = null;
  private rivalStartedAt: number | null = null;

  constructor(lockMs = HOLD_LOCK_MS) {
    this.lockMs = lockMs;
  }

  reset() {
    this.candidateMidi = null;
    this.lockedMidi = null;
    this.holdStartedAt = null;
    this.lastGoodAt = null;
    this.rivalMidi = null;
    this.rivalStartedAt = null;
  }

  snapshot(): HoldSnapshot {
    return {
      candidateMidi: this.candidateMidi,
      lockedMidi: this.lockedMidi,
      progress: this.progressAt(this.lastGoodAt ?? this.holdStartedAt ?? 0),
      stable: this.candidateMidi != null,
    };
  }

  push(sample: RangeSample): HoldSnapshot {
    if (this.lockedMidi != null) {
      return {
        candidateMidi: this.lockedMidi,
        lockedMidi: this.lockedMidi,
        progress: 1,
        stable: true,
      };
    }

    if (!usable(sample) || sample.midi == null) {
      this.noteDropout(sample.timeMs);
      return this.liveSnapshot(sample.timeMs);
    }

    const midi = sample.midi;
    const rounded = nearestMidi(midi);

    if (this.candidateMidi == null) {
      this.beginCandidate(rounded, sample.timeMs);
      return this.liveSnapshot(sample.timeMs);
    }

    if (closeEnough(midi, this.candidateMidi) || rounded === this.candidateMidi) {
      this.rivalMidi = null;
      this.rivalStartedAt = null;
      this.lastGoodAt = sample.timeMs;
      if (this.holdStartedAt == null) this.holdStartedAt = sample.timeMs;
      if (sample.timeMs - this.holdStartedAt >= this.lockMs) {
        this.lockedMidi = this.candidateMidi;
      }
      return this.liveSnapshot(sample.timeMs);
    }

    this.noteRival(rounded, sample.timeMs);
    return this.liveSnapshot(sample.timeMs);
  }

  private beginCandidate(midi: number, timeMs: number) {
    this.candidateMidi = midi;
    this.holdStartedAt = timeMs;
    this.lastGoodAt = timeMs;
    this.rivalMidi = null;
    this.rivalStartedAt = null;
  }

  private noteDropout(timeMs: number) {
    if (this.lastGoodAt == null) return;
    if (timeMs - this.lastGoodAt > GLITCH_MS) {
      this.reset();
    }
  }

  private noteRival(midi: number, timeMs: number) {
    if (this.rivalMidi !== midi) {
      this.rivalMidi = midi;
      this.rivalStartedAt = timeMs;
      return;
    }
    if (this.rivalStartedAt != null && timeMs - this.rivalStartedAt > GLITCH_MS) {
      this.beginCandidate(midi, timeMs);
    }
  }

  private progressAt(timeMs: number): number {
    if (this.lockedMidi != null) return 1;
    if (this.holdStartedAt == null) return 0;
    return Math.max(0, Math.min(1, (timeMs - this.holdStartedAt) / this.lockMs));
  }

  private liveSnapshot(timeMs: number): HoldSnapshot {
    return {
      candidateMidi: this.candidateMidi,
      lockedMidi: this.lockedMidi,
      progress: this.progressAt(timeMs),
      stable: this.candidateMidi != null && this.lastGoodAt === timeMs,
    };
  }
}

/**
 * Tracks the lowest and highest notes that stay stable during a free sweep.
 * Passing tones and octave blips do not stretch the range.
 */
export class SweepTracker {
  private readonly hold = new HoldLock(SWEEP_STABLE_MS);
  private lowestMidi: number | null = null;
  private highestMidi: number | null = null;
  private currentMidi: number | null = null;
  private stableCount = 0;
  private lastAccepted: number | null = null;

  reset() {
    this.hold.reset();
    this.lowestMidi = null;
    this.highestMidi = null;
    this.currentMidi = null;
    this.stableCount = 0;
    this.lastAccepted = null;
  }

  snapshot(): SweepSnapshot {
    const hold = this.hold.snapshot();
    return {
      lowestMidi: this.lowestMidi,
      highestMidi: this.highestMidi,
      currentMidi: this.currentMidi,
      progress: hold.progress,
      stableCount: this.stableCount,
    };
  }

  push(sample: RangeSample): SweepSnapshot {
    const hold = this.hold.push(sample);
    this.currentMidi = hold.candidateMidi;
    if (hold.lockedMidi != null && hold.lockedMidi !== this.lastAccepted) {
      this.accept(hold.lockedMidi);
      this.hold.reset();
    } else if (hold.lockedMidi != null) {
      this.hold.reset();
    }
    return this.snapshot();
  }

  private accept(midi: number) {
    this.lastAccepted = midi;
    this.stableCount += 1;
    this.lowestMidi = this.lowestMidi == null ? midi : Math.min(this.lowestMidi, midi);
    this.highestMidi = this.highestMidi == null ? midi : Math.max(this.highestMidi, midi);
  }
}

/** Drop isolated spikes from a list of rounded MIDI readings. */
export function filterOutlierMidis(midis: readonly number[], maxJump = 7): number[] {
  if (midis.length === 0) return [];
  const kept: number[] = [];
  for (let index = 0; index < midis.length; index += 1) {
    const current = midis[index];
    if (current == null) continue;
    const previous = midis[index - 1];
    const next = midis[index + 1];
    if (previous != null && next != null && Math.abs(current - previous) > maxJump && Math.abs(current - next) > maxJump) {
      continue;
    }
    kept.push(current);
  }
  return kept;
}
