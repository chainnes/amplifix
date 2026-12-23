import { PART_IDS, partById } from "../data/parts.ts";
import { SONGS } from "../data/songs.ts";
import type { NoteEvent, PartId, Song } from "../types.ts";
import { orderRange } from "./range.ts";
import { spellMidi } from "./pitch.ts";

/** Notes this far outside the comfortable range still count as near, not fully outside. */
export const NEAR_SEMITONES = 2;

export type NoteFit = "inside" | "near" | "outside";

export type PartRange = {
  lowestMidi: number;
  highestMidi: number;
};

export type PartMatch = {
  songId: string;
  songTitle: string;
  part: PartId;
  partLabel: string;
  lowestMidi: number;
  highestMidi: number;
  lowestName: string;
  highestName: string;
  inside: number;
  near: number;
  outside: number;
  total: number;
  coverage: number;
  score: number;
  nearNotes: string[];
  outsideNotes: string[];
  edgeNotes: string[];
};

export type SongRecommendation = {
  songId: string;
  songTitle: string;
  best: PartMatch;
  parts: PartMatch[];
};

export type RangeRecommendation = {
  bestPart: PartId;
  bestPartLabel: string;
  summary: string;
  songs: SongRecommendation[];
};

export function partMidiRange(notes: readonly NoteEvent[]): PartRange | null {
  if (notes.length === 0) return null;
  let lowest = notes[0]?.midi ?? 0;
  let highest = lowest;
  for (const note of notes) {
    lowest = Math.min(lowest, note.midi);
    highest = Math.max(highest, note.midi);
  }
  return { lowestMidi: lowest, highestMidi: highest };
}

export function classifyNoteFit(midi: number, lowestMidi: number, highestMidi: number): NoteFit {
  const range = orderRange(lowestMidi, highestMidi);
  if (midi >= range.lowestMidi && midi <= range.highestMidi) return "inside";
  if (midi >= range.lowestMidi - NEAR_SEMITONES && midi <= range.highestMidi + NEAR_SEMITONES) return "near";
  return "outside";
}

export function matchPart(
  song: Song,
  part: PartId,
  lowestMidi: number,
  highestMidi: number,
): PartMatch {
  const notes = song.parts[part];
  const span = partMidiRange(notes);
  const range = orderRange(lowestMidi, highestMidi);
  const nearNotes: string[] = [];
  const outsideNotes: string[] = [];
  const edgeNotes: string[] = [];
  let inside = 0;
  let near = 0;
  let outside = 0;

  for (const note of notes) {
    const name = spellMidi(note.midi, song.accidentals[part]);
    const fit = classifyNoteFit(note.midi, range.lowestMidi, range.highestMidi);
    if (fit === "inside") {
      inside += 1;
      if (note.midi === range.lowestMidi || note.midi === range.highestMidi) {
        edgeNotes.push(name);
      }
    } else if (fit === "near") {
      near += 1;
      nearNotes.push(name);
    } else {
      outside += 1;
      outsideNotes.push(name);
    }
  }

  const total = notes.length;
  const coverage = total === 0 ? 0 : inside / total;
  const score = coverage - near * 0.08 - outside * 0.35;
  const lowest = span?.lowestMidi ?? range.lowestMidi;
  const highest = span?.highestMidi ?? range.highestMidi;

  return {
    songId: song.id,
    songTitle: song.title,
    part,
    partLabel: partById(part).label,
    lowestMidi: lowest,
    highestMidi: highest,
    lowestName: spellMidi(lowest, song.accidentals[part]),
    highestName: spellMidi(highest, song.accidentals[part]),
    inside,
    near,
    outside,
    total,
    coverage,
    score,
    nearNotes: unique(nearNotes),
    outsideNotes: unique(outsideNotes),
    edgeNotes: unique(edgeNotes),
  };
}

export function recommendParts(lowestMidi: number, highestMidi: number): RangeRecommendation {
  const songs = SONGS.map((song) => {
    const parts = PART_IDS.map((part) => matchPart(song, part, lowestMidi, highestMidi));
    const ranked = [...parts].sort(compareMatches);
    const best = ranked[0];
    if (!best) throw new Error(`No parts for ${song.id}`);
    return { songId: song.id, songTitle: song.title, best, parts };
  });

  const totals = new Map<PartId, { score: number; outside: number; near: number }>();
  for (const part of PART_IDS) totals.set(part, { score: 0, outside: 0, near: 0 });
  for (const song of songs) {
    for (const match of song.parts) {
      const current = totals.get(match.part);
      if (!current) continue;
      current.score += match.score;
      current.outside += match.outside;
      current.near += match.near;
    }
  }

  let bestPart: PartId = "soprano";
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const part of PART_IDS) {
    const total = totals.get(part);
    if (!total) continue;
    if (total.score > bestScore) {
      bestPart = part;
      bestScore = total.score;
    }
  }

  const label = partById(bestPart).label;
  const trouble = songs.flatMap((song) => {
    const match = song.parts.find((item) => item.part === bestPart);
    if (!match) return [];
    const notes = [...match.outsideNotes, ...match.nearNotes];
    if (notes.length === 0) return [];
    return [`${song.songTitle}: ${notes.join(", ")}`];
  });

  const summary =
    trouble.length === 0
      ? `${label} fits the built-in songs most closely. Every written note sits inside the detected range.`
      : `${label} fits the built-in songs most closely. Some notes sit near or outside the comfortable range: ${trouble.join("; ")}.`;

  return { bestPart, bestPartLabel: label, summary, songs };
}

function compareMatches(a: PartMatch, b: PartMatch): number {
  if (b.score !== a.score) return b.score - a.score;
  if (a.outside !== b.outside) return a.outside - b.outside;
  if (a.near !== b.near) return a.near - b.near;
  return b.coverage - a.coverage;
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}
