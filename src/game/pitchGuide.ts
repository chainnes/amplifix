import { barFit, type PitchContour } from "../lib/contour.ts";
import { spellMidi } from "../lib/pitch.ts";

export type GuideTracePoint = {
  time: number;
  midi: number;
  band: "in tune" | "close" | "off" | "listening";
};

export type PitchGuideInput = {
  songTime: number;
  contour: PitchContour | null;
  live: GuideTracePoint[];
  liveHead: GuideTracePoint | null;
  rangeLow: number | null;
  rangeHigh: number | null;
  reducedMotion: boolean;
};

const INK = "#100e0c";
const GRID = "rgba(246, 240, 230, 0.07)";
const CREAM = "#f6f0e6";
const MUTED = "#b3a394";
const GOLD = "#e6b15a";
const GOOD = "#8ee0c2";
const CLOSE = "#f3d7a4";
const OFF = "#ff9d8f";

export function drawPitchGuide(canvas: HTMLCanvasElement, input: PitchGuideInput) {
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

  const contour = input.contour;
  const minMidi = contour?.minMidi ?? 48;
  const maxMidi = Math.max(minMidi + 8, contour?.maxMidi ?? 72);
  const gutter = width < 520 ? 42 : 54;
  const pad = 16;
  const nowX = gutter + Math.min((width - gutter) * 0.28, 180);
  const pxPerSec = Math.min(130, Math.max(64, (width - gutter) / 6.8));
  const span = Math.max(1, maxMidi - minMidi);

  const midiToY = (midi: number) => {
    const t = (maxMidi - midi) / span;
    return pad + t * (height - pad * 2);
  };
  const timeToX = (time: number) => nowX + (time - input.songTime) * pxPerSec;

  ctx.font = `500 11px Outfit, sans-serif`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let midi = Math.ceil(minMidi); midi <= Math.floor(maxMidi); midi += 1) {
    const y = midiToY(midi);
    ctx.strokeStyle = GRID;
    ctx.beginPath();
    ctx.moveTo(gutter, y);
    ctx.lineTo(width, y);
    ctx.stroke();
    if (midi % 2 === 0) {
      ctx.fillStyle = MUTED;
      ctx.fillText(spellMidi(midi), gutter - 6, y);
    }
  }

  if (input.rangeLow != null && input.rangeHigh != null) {
    const top = midiToY(input.rangeHigh + 0.5);
    const bottom = midiToY(input.rangeLow - 0.5);
    ctx.fillStyle = "rgba(142, 224, 194, 0.06)";
    ctx.fillRect(gutter, top, width - gutter, Math.max(0, bottom - top));
  }

  if (contour) {
    for (const bar of contour.bars) {
      const x = timeToX(bar.start);
      const w = Math.max(4, (bar.end - bar.start) * pxPerSec);
      if (x + w < gutter || x > width) continue;
      const y = midiToY(bar.midi);
      const fit = barFit(bar.midi, input.rangeLow, input.rangeHigh);
      ctx.fillStyle = fit === "outside" ? "rgba(255, 157, 143, 0.85)" : GOLD;
      ctx.globalAlpha = fit === "near" ? 0.7 : 0.92;
      roundRect(ctx, x, y - 7, w, 14, 6);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (w > 28) {
        ctx.fillStyle = "#1a140c";
        ctx.font = "600 10px Outfit, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(bar.name, x + 6, y);
      }
    }
  }

  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(nowX, 8);
  ctx.lineTo(nowX, height - 8);
  ctx.stroke();
  ctx.fillStyle = CREAM;
  ctx.font = "600 10px Outfit, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("NOW", nowX, 12);

  if (input.live.length > 1) {
    ctx.lineWidth = 2.4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    let started = false;
    for (const point of input.live) {
      const x = timeToX(point.time);
      const y = midiToY(point.midi);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    const last = input.live[input.live.length - 1];
    ctx.strokeStyle = colorForBand(last?.band ?? "listening");
    ctx.stroke();
  }

  if (input.liveHead) {
    const x = timeToX(input.liveHead.time);
    const y = midiToY(input.liveHead.midi);
    ctx.fillStyle = colorForBand(input.liveHead.band);
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function colorForBand(band: GuideTracePoint["band"]): string {
  if (band === "in tune") return GOOD;
  if (band === "close") return CLOSE;
  if (band === "off") return OFF;
  return MUTED;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
