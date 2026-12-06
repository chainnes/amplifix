import type { NoteEvent, Song } from "../types.ts";
import { PART_IDS } from "./parts.ts";

export function songDurationSec(song: Song): number {
  let endBeat = song.leadInBeats;
  for (const part of PART_IDS) {
    for (const note of song.parts[part]) {
      endBeat = Math.max(endBeat, song.leadInBeats + note.startBeat + note.durationBeats);
    }
  }
  return (endBeat * 60) / song.bpm;
}

export function noteSpan(song: Song, note: NoteEvent): { startSec: number; endSec: number } {
  const secondsPerBeat = 60 / song.bpm;
  const startSec = (song.leadInBeats + note.startBeat) * secondsPerBeat;
  return {
    startSec,
    endSec: startSec + note.durationBeats * secondsPerBeat,
  };
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safe / 60);
  const remain = safe % 60;
  return `${minutes}:${remain.toString().padStart(2, "0")}`;
}
