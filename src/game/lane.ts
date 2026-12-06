import type { Accidental } from "../types.ts";
import type { LaneNote } from "../audio/session.ts";
import { spellMidi } from "../lib/pitch.ts";
import type { Judgment } from "../types.ts";

export type LaneInput = {
  songTime: number;
  notes: LaneNote[];
  trace: { songTime: number; midi: number }[];
  head: { songTime: number; midi: number } | null;
  minMidi: number;
  maxMidi: number;
  bpm: number;
  beatsPerBar: number;
  leadInBeats: number;
  accidental: Accidental;
  noteColor: string;
  reducedMotion: boolean;
};

const INK = "#100e0c";
const GRID = "rgba(246, 240, 230, 0.06)";
const BAR = "rgba(246, 240, 230, 0.14)";
const CREAM = "#f6f0e6";
const MUTED = "#b3a394";

export function drawLane(canvas: HTMLCanvasElement, input: LaneInput) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bufferWidth = Math.max(1, Math.round(rect.width * dpr));
  const bufferHeight = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== bufferWidth || canvas.height !== bufferHeight) {
    canvas.width = bufferWidth;
    canvas.height = bufferHeight;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const width = rect.width;
  const height = rect.height;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, width, height);

  const gutter = width < 520 ? 46 : 58;
  const laneWidth = Math.max(1, width - gutter);
  const pxPerSec = Math.min(120, Math.max(58, laneWidth / 7.4));
  const hitX = gutter + Math.min(laneWidth * 0.32, 260);
  const span = Math.max(1, input.maxMidi - input.minMidi);
  const pad = 18;

  const midiToY = (midi: number) => {
    const t = (input.maxMidi - midi) / span;
    return pad + t * (height - pad * 2);
  };

  const semitonePx = (height - pad * 2) / span;
  const secondsPerBeat = 60 / input.bpm;
  const viewStart = input.songTime - (hitX - gutter) / pxPerSec;
  const viewEnd = input.songTime + (width - hitX) / pxPerSec;

  ctx.font = `500 ${semitonePx >= 16 ? 11 : 10}px Outfit, sans-serif`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let midi = Math.ceil(input.minMidi); midi <= Math.floor(input.maxMidi); midi += 1) {
    const y = midiToY(midi);
    const name = spellMidi(midi, input.accidental);
    const accidental = name.includes("#") || /[A-G]b/.test(name);
    ctx.strokeStyle = accidental ? GRID : "rgba(246, 240, 230, 0.09)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gutter, y);
    ctx.lineTo(width, y);
    ctx.stroke();
    if (!accidental || semitonePx >= 15) {
      ctx.fillStyle = accidental ? "#8d8174" : MUTED;
      ctx.fillText(name, gutter - 8, y);
    }
  }

  const firstBeat = Math.floor(viewStart / secondsPerBeat) - 1;
  const lastBeat = Math.ceil(viewEnd / secondsPerBeat) + 1;
  for (let beat = firstBeat; beat <= lastBeat; beat += 1) {
    const x = hitX + (beat * secondsPerBeat - input.songTime) * pxPerSec;
    if (x < gutter || x > width) continue;
    ctx.strokeStyle = beat % input.beatsPerBar === 0 ? BAR : GRID;
    ctx.lineWidth = beat % input.beatsPerBar === 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(x, pad);
    ctx.lineTo(x, height - pad);
    ctx.stroke();
  }

  const noteH = Math.min(20, Math.max(8, semitonePx * 0.68));
  for (const note of input.notes) {
    const x = hitX + (note.startSec - input.songTime) * pxPerSec;
    const w = Math.max(3, (note.endSec - note.startSec) * pxPerSec - 3);
    if (x + w < gutter || x > width) continue;
    const y = midiToY(note.midi) - noteH / 2;
    const active = input.songTime >= note.startSec && input.songTime < note.endSec;
    ctx.beginPath();
    roundRect(ctx, x, y, w, noteH, 5);
    ctx.fillStyle = noteFill(note.judgment, input.noteColor, active);
    ctx.fill();
    if (active) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = CREAM;
      ctx.stroke();
    }
  }

  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  let pen = false;
  let previousTime = 0;
  for (const point of input.trace) {
    if (point.songTime < viewStart - 0.2 || point.songTime > viewEnd + 0.2) {
      pen = false;
      continue;
    }
    if (pen && point.songTime - previousTime > 0.09) pen = false;
    const x = hitX + (point.songTime - input.songTime) * pxPerSec;
    const y = midiToY(Math.min(input.maxMidi, Math.max(input.minMidi, point.midi)));
    if (!pen) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    pen = true;
    previousTime = point.songTime;
  }
  ctx.strokeStyle = CREAM;
  if (!input.reducedMotion) {
    ctx.shadowColor = "rgba(246, 240, 230, 0.45)";
    ctx.shadowBlur = 8;
  }
  ctx.stroke();
  ctx.shadowBlur = 0;

  if (input.head) {
    const x = hitX + (input.head.songTime - input.songTime) * pxPerSec;
    const y = midiToY(Math.min(input.maxMidi, Math.max(input.minMidi, input.head.midi)));
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "#e6b15a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(hitX, 8);
  ctx.lineTo(hitX, height - 8);
  ctx.stroke();
  ctx.fillStyle = "#e6b15a";
  ctx.beginPath();
  ctx.moveTo(hitX - 6, 8);
  ctx.lineTo(hitX + 6, 8);
  ctx.lineTo(hitX, 16);
  ctx.closePath();
  ctx.fill();

  const leadSec = (input.leadInBeats * 60) / input.bpm;
  if (input.songTime >= 0 && input.songTime < leadSec) {
    const beat = Math.floor(input.songTime / secondsPerBeat);
    const count = input.leadInBeats - beat;
    ctx.fillStyle = "rgba(246, 240, 230, 0.92)";
    ctx.font = "700 48px Fraunces, Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(count), gutter + Math.max(28, (hitX - gutter) * 0.55), height * 0.5);
  }
}

function noteFill(judgment: Judgment | null, color: string, active: boolean): string {
  if (judgment === "perfect") return "#8ee0c2";
  if (judgment === "good") return "#e6b15a";
  if (judgment === "off") return "#ff9d8f";
  if (judgment === "unheard") return "#4a433a";
  return active ? "#f3d7a4" : color;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
) {
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  ctx.rect(x, y, w, h);
}
