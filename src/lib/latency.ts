export function estimateLatencyMs(input: {
  inputLatency: number;
  outputLatency: number;
  baseLatency: number;
  fftSize: number;
  sampleRate: number;
}): number {
  const inputLag = input.inputLatency > 0 ? input.inputLatency : input.baseLatency > 0 ? input.baseLatency : 0.02;
  const windowLag = input.fftSize / 2 / input.sampleRate;
  const rawMs = (inputLag + windowLag - Math.max(0, input.outputLatency)) * 1000;
  const clamped = Math.min(250, Math.max(0, rawMs));
  return Math.round(clamped / 5) * 5;
}

export function clampLatencyMs(value: number): number {
  if (!Number.isFinite(value)) return 80;
  const clamped = Math.min(250, Math.max(0, value));
  return Math.round(clamped / 5) * 5;
}
