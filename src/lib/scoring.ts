import { CLARITY_MIN, median } from "./pitch.ts";
import type { Judgment } from "../types.ts";

export const PERFECT_CENTS = 25;
export const GOOD_CENTS = 50;
export const LEAN_CENTS = 15;

export const POINTS: Record<Judgment, number> = {
  perfect: 100,
  good: 80,
  off: 0,
  unheard: 0,
};

export type FrameSample = {
  midi: number | null;
  clarity: number;
};

export type NoteScore = {
  cents: number | null;
  judgment: Judgment;
  points: number;
};

export type ScoredNote = NoteScore & {
  id: string;
  phraseId: string;
  phraseLabel: string;
  midi: number;
  name: string;
};

export type PhraseSummary = {
  id: string;
  label: string;
  percent: number;
  perfect: number;
  good: number;
  off: number;
  unheard: number;
  notes: number;
};

export type PitchLean = {
  name: string;
  count: number;
  averageCents: number;
};

export type ScoreReport = {
  percent: number;
  grade: string;
  bestCombo: number;
  phrases: PhraseSummary[];
  flat: PitchLean[];
  sharp: PitchLean[];
  counts: Record<Judgment, number>;
};

/** Trim the attack and the release so scooping into a note is not the whole score. */
export function analysisWindow(startSec: number, durationSec: number): [number, number] {
  const lead = Math.min(0.16, durationSec * 0.22);
  const tail = Math.min(0.08, durationSec * 0.12);
  let start = startSec + lead;
  let end = startSec + durationSec - tail;
  if (end - start < 0.08) {
    start = startSec + durationSec * 0.2;
    end = startSec + durationSec * 0.85;
  }
  return [start, end];
}

export function scoreFrames(targetMidi: number, frames: readonly FrameSample[]): NoteScore {
  if (frames.length === 0) {
    return { cents: null, judgment: "unheard", points: 0 };
  }
  const voiced = frames.filter(
    (frame) => frame.midi != null && frame.clarity >= CLARITY_MIN,
  );
  if (voiced.length < 3 || voiced.length / frames.length < 0.4) {
    return { cents: null, judgment: "unheard", points: 0 };
  }
  const cents = median(voiced.map((frame) => ((frame.midi ?? targetMidi) - targetMidi) * 100));
  const distance = Math.abs(cents);
  if (distance <= PERFECT_CENTS) {
    return { cents, judgment: "perfect", points: POINTS.perfect };
  }
  if (distance <= GOOD_CENTS) {
    return { cents, judgment: "good", points: POINTS.good };
  }
  return { cents, judgment: "off", points: POINTS.off };
}

export function streakStats(judgments: readonly Judgment[]): { current: number; best: number } {
  let current = 0;
  let best = 0;
  for (const judgment of judgments) {
    if (judgment === "perfect" || judgment === "good") {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 0;
    }
  }
  return { current, best };
}

export function percentScore(notes: readonly { points: number }[]): number {
  if (notes.length === 0) return 0;
  const got = notes.reduce((sum, note) => sum + note.points, 0);
  return Math.round((got / (notes.length * 100)) * 100);
}

export function gradeLabel(percent: number): string {
  if (percent >= 92) return "Section leader";
  if (percent >= 80) return "In the pocket";
  if (percent >= 60) return "Holding the line";
  if (percent >= 40) return "Finding the center";
  return "Warm-up lap";
}

export function judgmentLabel(judgment: Judgment): string {
  switch (judgment) {
    case "perfect":
      return "In tune";
    case "good":
      return "Close";
    case "off":
      return "Out of tune";
    case "unheard":
      return "Missed";
  }
}

export function buildScoreReport(
  phrases: readonly { id: string; label: string }[],
  notes: readonly ScoredNote[],
): ScoreReport {
  const counts: Record<Judgment, number> = { perfect: 0, good: 0, off: 0, unheard: 0 };
  for (const note of notes) counts[note.judgment] += 1;

  const phraseRows: PhraseSummary[] = [];
  for (const phrase of phrases) {
    const group = notes.filter((note) => note.phraseId === phrase.id);
    if (group.length === 0) continue;
    phraseRows.push({
      id: phrase.id,
      label: phrase.label,
      percent: percentScore(group),
      perfect: group.filter((note) => note.judgment === "perfect").length,
      good: group.filter((note) => note.judgment === "good").length,
      off: group.filter((note) => note.judgment === "off").length,
      unheard: group.filter((note) => note.judgment === "unheard").length,
      notes: group.length,
    });
  }

  const buckets = new Map<string, { flat: number[]; sharp: number[] }>();
  for (const note of notes) {
    if (note.cents == null || Math.abs(note.cents) < LEAN_CENTS) continue;
    const bucket = buckets.get(note.name) ?? { flat: [], sharp: [] };
    if (note.cents < 0) bucket.flat.push(note.cents);
    else bucket.sharp.push(note.cents);
    buckets.set(note.name, bucket);
  }

  const toLeans = (direction: "flat" | "sharp"): PitchLean[] => {
    const leans: PitchLean[] = [];
    for (const [name, bucket] of buckets) {
      const values = bucket[direction];
      if (values.length === 0) continue;
      const averageCents = values.reduce((sum, value) => sum + value, 0) / values.length;
      leans.push({ name, count: values.length, averageCents });
    }
    leans.sort((a, b) => b.count - a.count || Math.abs(b.averageCents) - Math.abs(a.averageCents));
    return leans.slice(0, 3);
  };

  const percent = percentScore(notes);
  return {
    percent,
    grade: gradeLabel(percent),
    bestCombo: streakStats(notes.map((note) => note.judgment)).best,
    phrases: phraseRows,
    flat: toLeans("flat"),
    sharp: toLeans("sharp"),
    counts,
  };
}
