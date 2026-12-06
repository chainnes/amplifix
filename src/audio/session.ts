import type { PartId, Phrase, SessionMode, Song } from "../types.ts";
import type { HudModel } from "../types.ts";
import { PART_IDS, partById } from "../data/parts.ts";
import { noteSpan, songDurationSec } from "../data/timing.ts";
import { demoMidiAt } from "./demoSinger.ts";
import { GuideSynth, type SynthNote } from "./guideSynth.ts";
import { PitchReader, type PitchReading } from "./pitchReader.ts";
import { estimateLatencyMs } from "../lib/latency.ts";
import { midiToFreq, nearestNote, spellMidi, leanWord } from "../lib/pitch.ts";
import {
  analysisWindow,
  buildScoreReport,
  scoreFrames,
  streakStats,
  percentScore,
  type FrameSample,
  type ScoreReport,
  type ScoredNote,
} from "../lib/scoring.ts";

export type RunResult = ScoreReport & {
  mode: SessionMode;
  songId: string;
  songTitle: string;
  part: PartId;
  partLabel: string;
  totalNotes: number;
  early: boolean;
  notes: ScoredNote[];
};

type TimedNote = {
  id: string;
  midi: number;
  name: string;
  phraseId: string;
  phraseLabel: string;
  startSec: number;
  endSec: number;
  windowStart: number;
  windowEnd: number;
};

type Captured = {
  songTimeRaw: number;
  midi: number | null;
  clarity: number;
};

export type LaneNote = {
  midi: number;
  startSec: number;
  endSec: number;
  judgment: ScoredNote["judgment"] | null;
};

export class PracticeSession {
  private song: Song;
  private part: PartId;
  private mode: SessionMode;
  private synth: GuideSynth;
  private reader: PitchReader | null = null;
  private timed: TimedNote[];
  private frames: Captured[] = [];
  private scored: ScoredNote[] = [];
  private scoredThrough = 0;
  private scoreLatency = Number.NaN;
  private latencyMs: number;
  private latest: PitchReading = { frequency: null, midi: null, clarity: 0 };
  private started = false;
  private userFinished = false;
  private estimateTimer = 0;
  private onEstimate: ((ms: number) => void) | null;
  readonly duration: number;
  readonly minMidi: number;
  readonly maxMidi: number;

  constructor(options: {
    ctx: AudioContext;
    song: Song;
    part: PartId;
    mode: SessionMode;
    stream: MediaStream | null;
    latencyMs: number;
    guide: boolean;
    harmony: boolean;
    volume: number;
    onEstimate?: (ms: number) => void;
  }) {
    this.song = options.song;
    this.part = options.part;
    this.mode = options.mode;
    this.latencyMs = options.mode === "mic" ? options.latencyMs : 0;
    this.onEstimate = options.onEstimate ?? null;
    this.duration = songDurationSec(options.song);
    this.timed = timedNotes(options.song, options.part);
    const midis = this.timed.map((note) => note.midi);
    const lowest = Math.min(...midis);
    const highest = Math.max(...midis);
    let minMidi = lowest - 3;
    let maxMidi = highest + 3;
    if (maxMidi - minMidi < 12) {
      const middle = (lowest + highest) / 2;
      minMidi = Math.round(middle - 6);
      maxMidi = minMidi + 12;
    }
    this.minMidi = minMidi;
    this.maxMidi = maxMidi;
    const satb = options.song.texture === "satb";
    const synthNotes = collectSynthNotes(options.song, options.part, satb);
    this.synth = new GuideSynth(
      options.ctx,
      synthNotes,
      options.song.bpm,
      options.song.leadInBeats,
      options.volume,
    );
    for (const id of PART_IDS) {
      const enabled = id === options.part ? options.guide : satb && options.harmony;
      this.synth.setPartEnabled(id, enabled, true);
    }
    if (options.mode === "mic") {
      if (!options.stream) throw new Error("Microphone practice needs a live stream.");
      this.reader = new PitchReader(options.ctx, options.stream);
    }
  }

  start() {
    this.started = true;
    this.synth.start();
    if (this.reader && this.onEstimate) {
      this.estimateTimer = window.setTimeout(() => {
        if (!this.reader) return;
        this.onEstimate?.(estimateLatencyMs(this.reader.latencyInput()));
      }, 400);
    }
  }

  get paused(): boolean {
    return this.synth.paused;
  }

  pause() {
    this.synth.pause();
  }

  resume() {
    this.synth.resume();
  }

  setLatency(ms: number) {
    if (this.mode !== "mic") return;
    this.latencyMs = ms;
  }

  setGuide(on: boolean) {
    this.synth.setPartEnabled(this.part, on);
  }

  setHarmony(on: boolean) {
    if (this.song.texture !== "satb") return;
    for (const id of PART_IDS) {
      if (id === this.part) continue;
      this.synth.setPartEnabled(id, on);
    }
  }

  setVolume(value: number) {
    this.synth.setVolume(value);
  }

  requestFinish() {
    this.userFinished = true;
  }

  get finished(): boolean {
    if (!this.started) return false;
    if (this.userFinished) return true;
    if (this.paused) return false;
    return this.synth.songTime() >= this.duration + 0.35;
  }

  tick() {
    if (!this.started || this.paused) return;
    if (this.mode === "listen") return;
    const songTimeRaw = this.synth.songTime();
    const reading = this.mode === "demo" ? this.readDemo(songTimeRaw) : (this.reader?.read() ?? this.latest);
    this.latest = reading;
    // Keep silent frames. Coverage is voiced time divided by all samples in the note.
    this.frames.push({ songTimeRaw, midi: reading.midi, clarity: reading.clarity });
  }

  snapshot(): HudModel {
    const songTime = this.synth.songTime();
    this.refreshScores(songTime);
    const stats = streakStats(this.scored.map((note) => note.judgment));
    const target = this.targetAt(songTime);
    const heard = this.latest.midi != null && this.latest.frequency != null;
    let cents: number | null = null;
    let targetName: string | null = null;
    let heardName: string | null = null;
    if (target) {
      targetName = target.name;
      if (heard && this.latest.midi != null) {
        cents = (this.latest.midi - target.midi) * 100;
        heardName = spellMidi(Math.round(this.latest.midi), this.song.accidentals[this.part]);
      }
    } else if (heard && this.latest.frequency != null) {
      const nearest = nearestNote(this.latest.frequency, this.song.accidentals[this.part]);
      if (nearest) {
        heardName = nearest.name;
        cents = nearest.cents;
      }
    }
    return {
      songTime,
      duration: this.duration,
      paused: this.paused,
      phrase: this.phraseLabel(songTime),
      countIn: this.countIn(songTime),
      targetName,
      heardName,
      cents,
      lean: this.mode === "listen" ? "listening" : leanWord(cents),
      frequency: heard ? this.latest.frequency : null,
      combo: stats.current,
      bestCombo: stats.best,
      percent: this.scored.length === 0 ? null : percentScore(this.scored),
      scoredCount: this.scored.length,
    };
  }

  laneNotes(): LaneNote[] {
    const judged = new Map(this.scored.map((note) => [note.id, note.judgment]));
    return this.timed.map((note) => ({
      midi: note.midi,
      startSec: note.startSec,
      endSec: note.endSec,
      judgment: judged.get(note.id) ?? null,
    }));
  }

  trace(): { songTime: number; midi: number }[] {
    const latency = this.latencyMs / 1000;
    return this.frames
      .filter((frame): frame is Captured & { midi: number } => frame.midi != null)
      .map((frame) => ({ songTime: frame.songTimeRaw - latency, midi: frame.midi }));
  }

  head(): { songTime: number; midi: number } | null {
    if (this.latest.midi == null) return null;
    return {
      songTime: this.synth.songTime() - this.latencyMs / 1000,
      midi: this.latest.midi,
    };
  }

  buildResult(): RunResult {
    this.refreshScores(this.userFinished ? this.synth.songTime() : Math.max(this.synth.songTime(), this.duration));
    const report = buildScoreReport(this.song.phrases, this.mode === "listen" ? [] : this.scored);
    return {
      ...report,
      mode: this.mode,
      songId: this.song.id,
      songTitle: this.song.title,
      part: this.part,
      partLabel: partById(this.part).label,
      totalNotes: this.timed.length,
      early: this.mode !== "listen" && this.scored.length < this.timed.length,
      notes: this.mode === "listen" ? [] : this.scored.slice(),
    };
  }

  stop() {
    window.clearTimeout(this.estimateTimer);
    this.synth.stop();
    this.reader?.close();
    this.reader = null;
    this.started = false;
  }

  private readDemo(songTime: number): PitchReading {
    const midi = demoMidiAt(this.timed, songTime);
    if (midi == null) return { frequency: null, midi: null, clarity: 0 };
    return { frequency: midiToFreq(midi), midi, clarity: 1 };
  }

  private refreshScores(songTime: number) {
    if (this.mode === "listen") return;
    if (this.scoreLatency !== this.latencyMs) {
      this.scored = [];
      this.scoredThrough = 0;
      this.scoreLatency = this.latencyMs;
    }
    while (this.scoredThrough < this.timed.length) {
      const note = this.timed[this.scoredThrough];
      if (!note || songTime < note.endSec) break;
      this.scored.push(this.evaluate(note));
      this.scoredThrough += 1;
    }
  }

  private evaluate(note: TimedNote): ScoredNote {
    const latency = this.latencyMs / 1000;
    const frames: FrameSample[] = [];
    for (const frame of this.frames) {
      const time = frame.songTimeRaw - latency;
      if (time < note.windowStart || time >= note.windowEnd) continue;
      frames.push({ midi: frame.midi, clarity: frame.clarity });
    }
    const score = scoreFrames(note.midi, frames);
    return {
      id: note.id,
      phraseId: note.phraseId,
      phraseLabel: note.phraseLabel,
      midi: note.midi,
      name: note.name,
      ...score,
    };
  }

  private targetAt(songTime: number): TimedNote | null {
    return this.timed.find((note) => songTime >= note.startSec && songTime < note.endSec) ?? null;
  }

  private phraseLabel(songTime: number): string {
    const beat = (songTime * this.song.bpm) / 60 - this.song.leadInBeats;
    const phrase: Phrase | undefined = this.song.phrases.find(
      (item) => beat >= item.startBeat && beat < item.endBeat,
    );
    if (phrase) return phrase.label;
    if (songTime < (this.song.leadInBeats * 60) / this.song.bpm) return "Count-in";
    return "Last notes";
  }

  private countIn(songTime: number): number | null {
    const lead = (this.song.leadInBeats * 60) / this.song.bpm;
    if (songTime < 0 || songTime >= lead) return null;
    const beat = Math.floor((songTime * this.song.bpm) / 60);
    return this.song.leadInBeats - beat;
  }
}

function timedNotes(song: Song, part: PartId): TimedNote[] {
  return song.parts[part].map((note, index) => {
    const span = noteSpan(song, note);
    const [windowStart, windowEnd] = analysisWindow(span.startSec, span.endSec - span.startSec);
    const phrase = song.phrases.find((item) => note.startBeat >= item.startBeat && note.startBeat < item.endBeat);
    return {
      id: `${part}-${index}`,
      midi: note.midi,
      name: spellMidi(note.midi, song.accidentals[part]),
      phraseId: phrase?.id ?? "song",
      phraseLabel: phrase?.label ?? song.title,
      startSec: span.startSec,
      endSec: span.endSec,
      windowStart,
      windowEnd,
    };
  });
}

function collectSynthNotes(song: Song, part: PartId, satb: boolean): SynthNote[] {
  const parts = satb ? PART_IDS : [part];
  const notes: SynthNote[] = [];
  for (const id of parts) {
    song.parts[id].forEach((note, index) => {
      const span = noteSpan(song, note);
      notes.push({
        id: `${id}-${index}`,
        part: id,
        frequency: midiToFreq(note.midi),
        startSec: span.startSec,
        endSec: span.endSec,
      });
    });
  }
  return notes;
}
