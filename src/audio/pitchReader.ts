import { PitchDetector } from "pitchy";
import { CLARITY_MIN, freqToMidi, median } from "../lib/pitch.ts";

export const PITCH_FFT_SIZE = 4096;
const MIN_HZ = 70;
const MAX_HZ = 1600;

export type PitchReading = {
  frequency: number | null;
  midi: number | null;
  clarity: number;
};

export class PitchReader {
  private ctx: AudioContext;
  private detector: PitchDetector<Float32Array>;
  private analyser: AnalyserNode;
  private highpass: BiquadFilterNode;
  private source: MediaStreamAudioSourceNode;
  private buffer: Float32Array<ArrayBuffer>;
  private recent: number[] = [];
  private held: number | null = null;
  private pending: number | null = null;
  private pendingCount = 0;

  constructor(ctx: AudioContext, stream: MediaStream) {
    this.ctx = ctx;
    this.detector = PitchDetector.forFloat32Array(PITCH_FFT_SIZE);
    this.detector.clarityThreshold = 0.85;
    this.detector.minVolumeDecibels = -42;
    const buffer = new Float32Array(this.detector.inputLength);
    this.buffer = buffer;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = PITCH_FFT_SIZE;
    this.analyser.smoothingTimeConstant = 0;
    this.highpass = ctx.createBiquadFilter();
    this.highpass.type = "highpass";
    this.highpass.frequency.value = 55;
    this.source = ctx.createMediaStreamSource(stream);
    this.source.connect(this.highpass);
    this.highpass.connect(this.analyser);
  }

  latencyInput() {
    const timing = this.ctx as AudioContext & { inputLatency?: number; outputLatency?: number };
    return {
      inputLatency: timing.inputLatency || 0,
      outputLatency: timing.outputLatency || 0,
      baseLatency: this.ctx.baseLatency || 0,
      fftSize: PITCH_FFT_SIZE,
      sampleRate: this.ctx.sampleRate,
    };
  }

  read(): PitchReading {
    this.analyser.getFloatTimeDomainData(this.buffer);
    let frequency = 0;
    let clarity = 0;
    try {
      [frequency, clarity] = this.detector.findPitch(this.buffer, this.ctx.sampleRate);
    } catch {
      return { frequency: null, midi: null, clarity: 0 };
    }
    if (frequency <= 0 || clarity < CLARITY_MIN || frequency < MIN_HZ || frequency > MAX_HZ) {
      this.recent = [];
      this.held = null;
      this.pending = null;
      this.pendingCount = 0;
      return { frequency: null, midi: null, clarity };
    }
    const midi = freqToMidi(frequency);
    if (midi == null) return { frequency: null, midi: null, clarity };
    const stable = this.stabilize(midi);
    return { frequency: 440 * 2 ** ((stable - 69) / 12), midi: stable, clarity };
  }

  close() {
    this.source.disconnect();
    this.highpass.disconnect();
    this.analyser.disconnect();
  }

  private stabilize(midi: number): number {
    if (this.held != null && Math.abs(this.held - midi) > 1.5) {
      if (this.pending != null && Math.abs(this.pending - midi) < 0.7) this.pendingCount += 1;
      else {
        this.pending = midi;
        this.pendingCount = 1;
      }
      if (this.pendingCount < 2) return this.held;
      this.held = midi;
      this.recent = [midi];
      this.pending = null;
      this.pendingCount = 0;
      return midi;
    }
    this.pending = null;
    this.pendingCount = 0;
    this.recent.push(midi);
    if (this.recent.length > 4) this.recent.shift();
    const stable = median(this.recent);
    this.held = stable;
    return stable;
  }
}
