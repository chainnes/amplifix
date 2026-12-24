import { midiToFreq } from "../lib/pitch.ts";
import {
  DEMO_PARTS,
  DEMO_SAMPLE_RATE,
  demoDurationSec,
  type DemoNote,
  type DemoPartId,
} from "../data/demoSong.ts";

const TONE: Record<DemoPartId, { peak: number; harmonic: number }> = {
  soprano: { peak: 0.22, harmonic: 0.08 },
  alto: { peak: 0.2, harmonic: 0.07 },
  tenor: { peak: 0.22, harmonic: 0.06 },
  bass: { peak: 0.24, harmonic: 0.1 },
};

function renderPart(notes: readonly DemoNote[], part: DemoPartId, duration: number): AudioBuffer {
  const sampleRate = DEMO_SAMPLE_RATE;
  const length = Math.ceil(duration * sampleRate);
  const buffer = new AudioBuffer({ length, sampleRate, numberOfChannels: 1 });
  const data = buffer.getChannelData(0);
  const tone = TONE[part];

  for (const item of notes) {
    const start = Math.floor(item.startSec * sampleRate);
    const end = Math.min(length, Math.floor((item.startSec + item.durationSec) * sampleRate));
    const freq = midiToFreq(item.midi);
    const attack = Math.floor(0.03 * sampleRate);
    const release = Math.floor(0.05 * sampleRate);
    for (let i = start; i < end; i += 1) {
      const t = (i - start) / sampleRate;
      const envIn = Math.min(1, (i - start) / Math.max(1, attack));
      const envOut = Math.min(1, (end - i) / Math.max(1, release));
      const env = envIn * envOut;
      const vibrato = 1 + Math.sin(2 * Math.PI * 5.2 * t) * 0.003;
      const sample =
        Math.sin(2 * Math.PI * freq * vibrato * t) * tone.peak +
        Math.sin(4 * Math.PI * freq * vibrato * t) * tone.harmonic;
      data[i] = (data[i] ?? 0) + sample * env;
    }
  }
  return buffer;
}

function mixBuffers(buffers: readonly AudioBuffer[]): AudioBuffer {
  const first = buffers[0];
  if (!first) throw new Error("No demo stems to mix.");
  const mixed = new AudioBuffer({
    length: first.length,
    sampleRate: first.sampleRate,
    numberOfChannels: 1,
  });
  const out = mixed.getChannelData(0);
  for (const buffer of buffers) {
    const data = buffer.getChannelData(0);
    for (let i = 0; i < out.length; i += 1) {
      out[i] = (out[i] ?? 0) + (data[i] ?? 0) * 0.7;
    }
  }
  return mixed;
}

export type RenderedDemoStem = {
  id: string;
  name: string;
  buffer: AudioBuffer;
};

export function renderDemoStems(): RenderedDemoStem[] {
  const duration = demoDurationSec();
  const parts: DemoPartId[] = ["soprano", "alto", "tenor", "bass"];
  const rendered = parts.map((part) => ({
    id: `demo-${part}`,
    name: `${part[0]?.toUpperCase() ?? ""}${part.slice(1)} demo.wav`,
    buffer: renderPart(DEMO_PARTS[part], part, duration),
  }));
  rendered.push({
    id: "demo-mixdown",
    name: "Mix Down demo.wav",
    buffer: mixBuffers(rendered.map((stem) => stem.buffer)),
  });
  return rendered;
}
