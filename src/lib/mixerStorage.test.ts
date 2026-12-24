import { describe, expect, it } from "vitest";
import { createMemoryStore } from "./rangeHistory.ts";
import {
  loadGoogleClientId,
  loadLyricOffset,
  loadLyricSync,
  saveGoogleClientId,
  saveLyricOffset,
  saveLyricSync,
} from "./mixerStorage.ts";

describe("mixer storage", () => {
  it("saves a pasted Google client id", () => {
    const store = createMemoryStore();
    expect(loadGoogleClientId(store)).toBe("");
    saveGoogleClientId("  abc.apps.googleusercontent.com  ", store);
    expect(loadGoogleClientId(store)).toBe("abc.apps.googleusercontent.com");
  });

  it("round-trips tap-to-sync lyric timestamps", () => {
    const store = createMemoryStore();
    saveLyricSync("demo-hold", [{ time: 0.8, text: "Hold the chord" }], store);
    expect(loadLyricSync("demo-hold", store)).toEqual([{ time: 0.8, text: "Hold the chord" }]);
  });

  it("persists a per-song lyrics offset", () => {
    const store = createMemoryStore();
    expect(loadLyricOffset("drive-song", store)).toBe(0);
    saveLyricOffset("drive-song", -1.5, store);
    expect(loadLyricOffset("drive-song", store)).toBe(-1.5);
  });
});
