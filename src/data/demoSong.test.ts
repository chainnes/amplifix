import { describe, expect, it } from "vitest";
import { DEMO_LYRICS, DEMO_PARTS, demoDurationSec, demoMidiAt } from "./demoSong.ts";
import { lyricsAreSynced } from "../lib/lrc.ts";

describe("built-in demo song", () => {
  it("has four voice parts, synced lyrics, and a short duration", () => {
    expect(DEMO_PARTS.soprano.length).toBeGreaterThan(4);
    expect(DEMO_PARTS.alto.length).toBe(DEMO_PARTS.soprano.length);
    expect(DEMO_PARTS.tenor.length).toBe(DEMO_PARTS.soprano.length);
    expect(DEMO_PARTS.bass.length).toBe(DEMO_PARTS.soprano.length);
    expect(lyricsAreSynced(DEMO_LYRICS)).toBe(true);
    expect(demoDurationSec()).toBeGreaterThan(16);
    expect(demoDurationSec()).toBeLessThan(30);
  });

  it("returns the sounding midi for a part at a given time", () => {
    expect(demoMidiAt("soprano", 0.2)).toBe(72);
    expect(demoMidiAt("bass", 0.2)).toBe(48);
    expect(demoMidiAt("alto", 100)).toBeNull();
  });
});
