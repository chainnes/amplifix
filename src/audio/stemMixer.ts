export type MixerStem = {
  id: string;
  buffer: AudioBuffer;
  volume: number;
  muted: boolean;
  solo: boolean;
};

type Voice = {
  source: AudioBufferSourceNode;
  gain: GainNode;
};

export class StemMixerEngine {
  private ctx: AudioContext;
  private stems: MixerStem[] = [];
  private voices = new Map<string, Voice>();
  private master: GainNode;
  private playing = false;
  private offset = 0;
  private startedAt = 0;
  private rate = 1;
  private loopA: number | null = null;
  private loopB: number | null = null;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 1;
    this.master.connect(ctx.destination);
  }

  load(stems: MixerStem[]) {
    this.stopVoices();
    this.stems = stems.map((stem) => ({ ...stem }));
    this.offset = 0;
    this.playing = false;
  }

  duration(): number {
    return this.stems.reduce((max, stem) => Math.max(max, stem.buffer.duration), 0);
  }

  currentTime(): number {
    if (!this.playing) return this.offset;
    const time = this.offset + (this.ctx.currentTime - this.startedAt) * this.rate;
    return Math.min(this.duration(), Math.max(0, time));
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  get playbackRate(): number {
    return this.rate;
  }

  setRate(rate: number) {
    const next = Math.min(1.25, Math.max(0.5, rate));
    if (this.playing) {
      this.offset = this.rawTime();
      this.startedAt = this.ctx.currentTime;
      this.rate = next;
      for (const voice of this.voices.values()) {
        voice.source.playbackRate.setValueAtTime(next, this.ctx.currentTime);
      }
      return;
    }
    this.rate = next;
  }

  setLoop(a: number | null, b: number | null) {
    this.loopA = a;
    this.loopB = b;
  }

  updateStem(id: string, patch: Partial<Pick<MixerStem, "volume" | "muted" | "solo">>) {
    const stem = this.stems.find((item) => item.id === id);
    if (!stem) return;
    if (patch.volume != null) stem.volume = Math.min(1, Math.max(0, patch.volume));
    if (patch.muted != null) stem.muted = patch.muted;
    if (patch.solo != null) stem.solo = patch.solo;
    this.applyGains();
  }

  play() {
    if (this.playing) return;
    if (this.offset >= this.duration() - 0.02) this.offset = 0;
    this.startVoices(this.offset);
    this.playing = true;
  }

  pause() {
    if (!this.playing) return;
    this.offset = this.currentTime();
    this.stopVoices();
    this.playing = false;
  }

  seek(time: number) {
    const duration = this.duration();
    const next = Math.min(duration, Math.max(0, time));
    const wasPlaying = this.playing;
    this.stopVoices();
    this.offset = next;
    this.playing = false;
    if (wasPlaying) this.play();
  }

  tickLoop() {
    if (!this.playing) return;
    if (this.loopA == null || this.loopB == null || this.loopB <= this.loopA) {
      if (this.rawTime() >= this.duration() - 0.01) {
        this.pause();
        this.offset = this.duration();
      }
      return;
    }
    if (this.rawTime() >= this.loopB - 0.01) {
      this.seek(this.loopA);
    }
  }

  stop() {
    this.stopVoices();
    this.playing = false;
    this.offset = 0;
  }

  dispose() {
    this.stop();
    this.master.disconnect();
  }

  private rawTime(): number {
    if (!this.playing) return this.offset;
    return this.offset + (this.ctx.currentTime - this.startedAt) * this.rate;
  }

  private audible(stem: MixerStem): boolean {
    const anySolo = this.stems.some((item) => item.solo);
    if (stem.muted) return false;
    if (anySolo && !stem.solo) return false;
    return true;
  }

  private applyGains() {
    const now = this.ctx.currentTime;
    for (const stem of this.stems) {
      const voice = this.voices.get(stem.id);
      if (!voice) continue;
      const gain = this.audible(stem) ? stem.volume : 0;
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setTargetAtTime(gain, now, 0.015);
    }
  }

  private startVoices(offset: number) {
    this.stopVoices();
    this.startedAt = this.ctx.currentTime;
    for (const stem of this.stems) {
      if (offset >= stem.buffer.duration) continue;
      const source = this.ctx.createBufferSource();
      source.buffer = stem.buffer;
      source.playbackRate.value = this.rate;
      const gain = this.ctx.createGain();
      gain.gain.value = this.audible(stem) ? stem.volume : 0;
      source.connect(gain);
      gain.connect(this.master);
      source.start(this.ctx.currentTime, offset);
      this.voices.set(stem.id, { source, gain });
    }
  }

  private stopVoices() {
    for (const voice of this.voices.values()) {
      try {
        voice.source.stop();
      } catch {
        // The source may already have ended.
      }
      voice.source.disconnect();
      voice.gain.disconnect();
    }
    this.voices.clear();
  }
}
