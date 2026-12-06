import type { PartId } from "../types.ts";

export type SynthNote = {
  id: string;
  part: PartId;
  frequency: number;
  startSec: number;
  endSec: number;
};

type ActiveVoice = {
  osc: OscillatorNode;
  gain: GainNode;
};

const TONE: Record<PartId, { wave: OscillatorType; cutoff: number; peak: number }> = {
  soprano: { wave: "triangle", cutoff: 2200, peak: 0.14 },
  alto: { wave: "triangle", cutoff: 1600, peak: 0.13 },
  tenor: { wave: "triangle", cutoff: 1100, peak: 0.15 },
  bass: { wave: "sawtooth", cutoff: 620, peak: 0.11 },
};

export class GuideSynth {
  private ctx: AudioContext;
  private notes: SynthNote[];
  private bpm: number;
  private leadInBeats: number;
  private master: GainNode;
  private partGain: Record<PartId, GainNode>;
  private scheduled = new Set<string>();
  private active = new Set<ActiveVoice>();
  private timer = 0;
  private songStart = 0;
  private pausedAt: number | null = null;
  private running = false;

  constructor(ctx: AudioContext, notes: SynthNote[], bpm: number, leadInBeats: number, volume: number) {
    this.ctx = ctx;
    this.notes = notes;
    this.bpm = bpm;
    this.leadInBeats = leadInBeats;
    this.master = ctx.createGain();
    this.master.gain.value = volume;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 8;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.18;
    this.master.connect(compressor);
    compressor.connect(ctx.destination);
    this.partGain = {
      soprano: this.makePart("soprano"),
      alto: this.makePart("alto"),
      tenor: this.makePart("tenor"),
      bass: this.makePart("bass"),
    };
  }

  private makePart(part: PartId): GainNode {
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = TONE[part].cutoff;
    filter.Q.value = 0.6;
    gain.connect(filter);
    filter.connect(this.master);
    return gain;
  }

  songTime(): number {
    if (this.pausedAt != null) return Math.max(0, this.pausedAt - this.songStart);
    if (!this.running) return 0;
    return Math.max(0, this.ctx.currentTime - this.songStart);
  }

  start() {
    const preroll = 0.06;
    this.songStart = this.ctx.currentTime + preroll;
    this.pausedAt = null;
    this.running = true;
    this.arm();
  }

  pause() {
    if (!this.running || this.pausedAt != null) return;
    this.pausedAt = this.ctx.currentTime;
    this.running = false;
    window.clearTimeout(this.timer);
    this.stopActive();
    this.scheduled.clear();
  }

  resume() {
    if (this.pausedAt == null) return;
    const frozen = this.pausedAt - this.songStart;
    this.songStart = this.ctx.currentTime - frozen;
    this.pausedAt = null;
    this.running = true;
    this.arm();
  }

  get paused(): boolean {
    return this.pausedAt != null;
  }

  setPartEnabled(part: PartId, enabled: boolean, immediate = false) {
    const gain = this.partGain[part];
    const now = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    if (immediate) {
      gain.gain.value = enabled ? 1 : 0;
      return;
    }
    gain.gain.setTargetAtTime(enabled ? 1 : 0, now, 0.03);
  }

  setVolume(value: number) {
    const now = this.ctx.currentTime;
    const next = Math.min(1, Math.max(0, value));
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(next, now, 0.02);
  }

  stop() {
    this.running = false;
    this.pausedAt = null;
    window.clearTimeout(this.timer);
    this.stopActive();
    this.scheduled.clear();
  }

  private arm = () => {
    if (!this.running) return;
    const songTime = this.songTime();
    const horizon = songTime + 0.28;
    for (const note of this.notes) {
      if (this.scheduled.has(note.id)) continue;
      if (note.endSec <= songTime + 0.02) continue;
      if (note.startSec > horizon) continue;
      this.playNote(note, songTime);
      this.scheduled.add(note.id);
    }
    const secondsPerBeat = 60 / this.bpm;
    for (let beat = 0; beat < this.leadInBeats; beat += 1) {
      const id = `click-${beat}`;
      const startSec = beat * secondsPerBeat;
      if (this.scheduled.has(id)) continue;
      if (startSec <= songTime - 0.04) continue;
      if (startSec > horizon) continue;
      this.playClick(startSec, beat === this.leadInBeats - 1);
      this.scheduled.add(id);
    }
    this.timer = window.setTimeout(this.arm, 90);
  };

  private playNote(note: SynthNote, songTime: number) {
    const tone = TONE[note.part];
    const startSong = Math.max(note.startSec, songTime);
    let ctxStart = this.songStart + startSong;
    const ctxEnd = this.songStart + note.endSec;
    const now = this.ctx.currentTime;
    if (ctxEnd <= now + 0.03) return;
    if (ctxStart < now + 0.015) ctxStart = now + 0.015;
    if (ctxEnd - ctxStart < 0.04) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = tone.wave;
    osc.frequency.setValueAtTime(note.frequency, ctxStart);
    const attack = Math.min(0.035, (ctxEnd - ctxStart) * 0.25);
    const release = Math.min(0.06, (ctxEnd - ctxStart) * 0.3);
    const peakAt = ctxStart + attack;
    const releaseAt = Math.max(peakAt, ctxEnd - release);
    gain.gain.setValueAtTime(0.0001, ctxStart);
    gain.gain.linearRampToValueAtTime(tone.peak, peakAt);
    gain.gain.setValueAtTime(tone.peak, releaseAt);
    gain.gain.linearRampToValueAtTime(0.0001, ctxEnd);
    osc.connect(gain);
    gain.connect(this.partGain[note.part]);
    osc.start(ctxStart);
    osc.stop(ctxEnd + 0.02);
    this.track({ osc, gain });
  }

  private playClick(startSec: number, accent: boolean) {
    const ctxStart = Math.max(this.songStart + startSec, this.ctx.currentTime + 0.01);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "square";
    osc.frequency.value = accent ? 1568 : 988;
    const peak = accent ? 0.055 : 0.03;
    gain.gain.setValueAtTime(peak, ctxStart);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctxStart + 0.03);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(ctxStart);
    osc.stop(ctxStart + 0.04);
    this.track({ osc, gain });
  }

  private track(voice: ActiveVoice) {
    this.active.add(voice);
    voice.osc.onended = () => {
      this.active.delete(voice);
    };
  }

  private stopActive() {
    const now = this.ctx.currentTime;
    for (const voice of this.active) {
      try {
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setTargetAtTime(0.0001, now, 0.012);
        voice.osc.stop(now + 0.04);
      } catch {
        // The oscillator may already have stopped.
      }
    }
    this.active.clear();
  }
}
