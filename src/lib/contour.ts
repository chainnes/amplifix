import { PitchDetector } from "pitchy";
import { freqToMidi, median, spellMidi } from "./pitch.ts";
import { classifyNoteFit, type NoteFit } from "./rangeMatch.ts";

export const CONTOUR_SAMPLE_RATE = 16000;
export const CONTOUR_WINDOW = 2048;
export const CONTOUR_HOP = 512;
const MIN_HZ = 70;
const MAX_HZ = 1600;
const CLARITY_MIN = 0.82;

export type ContourFrame = {
  time: number;
  midi: number | null;
  clarity: number;
};

export type PitchBar = {
  start: number;
  end: number;
  midi: number;
  name: string;
};

export type PitchContour = {
  frames: ContourFrame[];
  bars: PitchBar[];
  minMidi: number;
  maxMidi: number;
  duration: number;
};

export type ContourFit = {
  inside: number;
  near: number;
  outside: number;
  total: number;
  coverage: number;
  outsideNames: string[];
};

export function resampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input;
  if (input.length === 0) return new Float32Array(0);
  const ratio = fromRate / toRate;
  const length = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const src = i * ratio;
    const left = Math.floor(src);
    const right = Math.min(input.length - 1, left + 1);
    const frac = src - left;
    const a = input[left] ?? 0;
    const b = input[right] ?? 0;
    output[i] = a + (b - a) * frac;
  }
  return output;
}

export function mixToMono(channels: readonly Float32Array[]): Float32Array {
  const first = channels[0];
  if (!first) return new Float32Array(0);
  if (channels.length === 1) return first;
  const mixed = new Float32Array(first.length);
  for (let i = 0; i < first.length; i += 1) {
    let sum = 0;
    for (const channel of channels) sum += channel[i] ?? 0;
    mixed[i] = sum / channels.length;
  }
  return mixed;
}

function stabilize(recent: number[], midi: number, held: number | null): { midi: number; held: number; recent: number[] } {
  if (held != null && Math.abs(held - midi) > 1.5) {
    return { midi: held, held, recent };
  }
  const next = [...recent, midi];
  if (next.length > 4) next.shift();
  const stable = median(next);
  return { midi: stable, held: stable, recent: next };
}

export function extractContourFromPcm(
  samples: Float32Array,
  sampleRate: number,
  duration = samples.length / sampleRate,
): PitchContour {
  const mono = sampleRate === CONTOUR_SAMPLE_RATE ? samples : resampleLinear(samples, sampleRate, CONTOUR_SAMPLE_RATE);
  const detector = PitchDetector.forFloat32Array(CONTOUR_WINDOW);
  detector.clarityThreshold = CLARITY_MIN;
  detector.minVolumeDecibels = -46;
  const window = new Float32Array(CONTOUR_WINDOW);
  const frames: ContourFrame[] = [];
  let recent: number[] = [];
  let held: number | null = null;
  let pending: number | null = null;
  let pendingCount = 0;

  for (let offset = 0; offset + CONTOUR_WINDOW <= mono.length; offset += CONTOUR_HOP) {
    window.set(mono.subarray(offset, offset + CONTOUR_WINDOW));
    const time = (offset + CONTOUR_WINDOW / 2) / CONTOUR_SAMPLE_RATE;
    let frequency = 0;
    let clarity = 0;
    try {
      [frequency, clarity] = detector.findPitch(window, CONTOUR_SAMPLE_RATE);
    } catch {
      frames.push({ time, midi: null, clarity: 0 });
      recent = [];
      held = null;
      continue;
    }
    if (frequency < MIN_HZ || frequency > MAX_HZ || clarity < CLARITY_MIN) {
      frames.push({ time, midi: null, clarity });
      recent = [];
      held = null;
      pending = null;
      pendingCount = 0;
      continue;
    }
    const midi = freqToMidi(frequency);
    if (midi == null) {
      frames.push({ time, midi: null, clarity });
      continue;
    }
    if (held != null && Math.abs(held - midi) > 1.5) {
      if (pending != null && Math.abs(pending - midi) < 0.7) pendingCount += 1;
      else {
        pending = midi;
        pendingCount = 1;
      }
      if (pendingCount < 2) {
        frames.push({ time, midi: held, clarity });
        continue;
      }
      held = midi;
      recent = [midi];
      pending = null;
      pendingCount = 0;
      frames.push({ time, midi, clarity });
      continue;
    }
    pending = null;
    pendingCount = 0;
    const stable = stabilize(recent, midi, held);
    recent = stable.recent;
    held = stable.held;
    frames.push({ time, midi: stable.midi, clarity });
  }

  const bars = barsFromFrames(frames);
  const voiced = frames.filter((frame) => frame.midi != null).map((frame) => frame.midi ?? 60);
  const minMidi = voiced.length ? Math.min(...voiced) - 2 : 48;
  const maxMidi = voiced.length ? Math.max(...voiced) + 2 : 72;
  return {
    frames,
    bars,
    minMidi: Math.max(36, Math.floor(minMidi)),
    maxMidi: Math.min(84, Math.ceil(maxMidi)),
    duration,
  };
}

export function barsFromFrames(frames: readonly ContourFrame[]): PitchBar[] {
  const bars: PitchBar[] = [];
  let start: number | null = null;
  let bucket: number[] = [];

  const flush = (end: number) => {
    if (start == null || bucket.length === 0) {
      start = null;
      bucket = [];
      return;
    }
    const midi = Math.round(median(bucket));
    if (end - start >= 0.08) {
      bars.push({ start, end, midi, name: spellMidi(midi) });
    }
    start = null;
    bucket = [];
  };

  for (let i = 0; i < frames.length; i += 1) {
    const frame = frames[i];
    if (!frame) continue;
    if (frame.midi == null) {
      flush(frame.time);
      continue;
    }
    if (start == null) {
      start = frame.time;
      bucket = [frame.midi];
      continue;
    }
    const current = Math.round(median(bucket));
    if (Math.abs(frame.midi - current) > 0.7) {
      flush(frame.time);
      start = frame.time;
      bucket = [frame.midi];
      continue;
    }
    bucket.push(frame.midi);
  }
  const last = frames[frames.length - 1];
  flush(last ? last.time + CONTOUR_HOP / CONTOUR_SAMPLE_RATE : 0);
  return bars;
}

export function contourMidiAt(contour: PitchContour, time: number): number | null {
  const { frames } = contour;
  if (frames.length === 0) return null;
  let best: ContourFrame | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const frame of frames) {
    const dist = Math.abs(frame.time - time);
    if (dist < bestDist) {
      best = frame;
      bestDist = dist;
    }
    if (frame.time > time && dist > bestDist) break;
  }
  if (!best || bestDist > 0.08) return best?.midi ?? null;
  return best.midi;
}

export function scorePitchAgainstTarget(liveMidi: number | null, targetMidi: number | null): {
  cents: number | null;
  band: "in tune" | "close" | "off" | "listening";
} {
  if (liveMidi == null || targetMidi == null) return { cents: null, band: "listening" };
  const cents = (liveMidi - targetMidi) * 100;
  const distance = Math.abs(cents);
  if (distance <= 25) return { cents, band: "in tune" };
  if (distance <= 50) return { cents, band: "close" };
  return { cents, band: "off" };
}

export function runningAccuracy(
  samples: readonly { liveMidi: number | null; targetMidi: number | null }[],
): number | null {
  const scored = samples.filter((sample) => sample.liveMidi != null && sample.targetMidi != null);
  if (scored.length === 0) return null;
  const hits = scored.filter((sample) => Math.abs(((sample.liveMidi ?? 0) - (sample.targetMidi ?? 0)) * 100) <= 50);
  return Math.round((hits.length / scored.length) * 100);
}

export function fitContourToRange(
  contour: PitchContour,
  lowestMidi: number,
  highestMidi: number,
): ContourFit {
  const names = new Set<string>();
  let inside = 0;
  let near = 0;
  let outside = 0;
  for (const bar of contour.bars) {
    const fit: NoteFit = classifyNoteFit(bar.midi, lowestMidi, highestMidi);
    if (fit === "inside") inside += 1;
    else if (fit === "near") near += 1;
    else {
      outside += 1;
      names.add(bar.name);
    }
  }
  const total = contour.bars.length;
  return {
    inside,
    near,
    outside,
    total,
    coverage: total === 0 ? 0 : Math.round((inside / total) * 100),
    outsideNames: [...names],
  };
}

export function barFit(midi: number, lowestMidi: number | null, highestMidi: number | null): NoteFit | null {
  if (lowestMidi == null || highestMidi == null) return null;
  return classifyNoteFit(midi, lowestMidi, highestMidi);
}

export function sineTone(frequency: number, seconds: number, sampleRate: number, amplitude = 0.4): Float32Array {
  const length = Math.max(1, Math.round(seconds * sampleRate));
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    samples[i] = Math.sin((2 * Math.PI * frequency * i) / sampleRate) * amplitude;
  }
  return samples;
}
