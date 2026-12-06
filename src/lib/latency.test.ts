import { describe, expect, it } from "vitest";
import { clampLatencyMs, estimateLatencyMs } from "./latency.ts";

describe("estimateLatencyMs", () => {
  it("adds input lag and half the analysis window, then subtracts output lag", () => {
    const estimate = estimateLatencyMs({
      inputLatency: 0.04,
      outputLatency: 0.01,
      baseLatency: 0.005,
      fftSize: 4096,
      sampleRate: 48000,
    });
    const expected = Math.round(((0.04 + 2048 / 48000 - 0.01) * 1000) / 5) * 5;
    expect(estimate).toBe(expected);
    expect(estimate).toBe(75);
  });

  it("falls back to base latency when the browser reports no input latency", () => {
    const estimate = estimateLatencyMs({
      inputLatency: 0,
      outputLatency: 0,
      baseLatency: 0.03,
      fftSize: 4096,
      sampleRate: 48000,
    });
    const expected = Math.round(((0.03 + 2048 / 48000) * 1000) / 5) * 5;
    expect(estimate).toBe(expected);
  });

  it("never goes below zero or above 250 ms", () => {
    expect(
      estimateLatencyMs({
        inputLatency: 0.01,
        outputLatency: 0.2,
        baseLatency: 0.01,
        fftSize: 2048,
        sampleRate: 48000,
      }),
    ).toBe(0);
    expect(
      estimateLatencyMs({
        inputLatency: 0.4,
        outputLatency: 0,
        baseLatency: 0,
        fftSize: 4096,
        sampleRate: 44100,
      }),
    ).toBe(250);
  });
});

describe("clampLatencyMs", () => {
  it("snaps to the slider step", () => {
    expect(clampLatencyMs(82)).toBe(80);
    expect(clampLatencyMs(-20)).toBe(0);
    expect(clampLatencyMs(400)).toBe(250);
    expect(clampLatencyMs(Number.NaN)).toBe(80);
  });
});
