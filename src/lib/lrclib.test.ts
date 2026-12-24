import { describe, expect, it } from "vitest";
import {
  cleanSongTitle,
  lyricsFromHit,
  pickBestLrcLibHit,
  rankLrcLibHits,
  shiftLyricTimes,
  titleSimilarity,
  type LrcLibHit,
} from "./lrclib.ts";

function hit(partial: Partial<LrcLibHit> & Pick<LrcLibHit, "id" | "trackName">): LrcLibHit {
  return {
    artistName: "Artist",
    albumName: "Album",
    duration: 200,
    instrumental: false,
    plainLyrics: "Plain line",
    syncedLyrics: "[00:01.00]Synced line",
    ...partial,
  };
}

describe("song title cleaning", () => {
  it("strips track numbers from real Amplify folder names", () => {
    expect(cleanSongTitle("01_Sweet Child of Mars")).toBe("Sweet Child of Mars");
    expect(cleanSongTitle("04_Dont Stop Believin")).toBe("Dont Stop Believin");
    expect(cleanSongTitle("11_Just the way you are x Just a dream")).toBe("Just the way you are x Just a dream");
    expect(cleanSongTitle("03_Price Tag Medley")).toBe("Price Tag Medley");
  });

  it("strips extensions and common noise words", () => {
    expect(cleanSongTitle("Dont Stop Believin Official Audio.m4a")).toBe("Dont Stop Believin");
    expect(cleanSongTitle("Price Tag (Official Video)")).toBe("Price Tag");
  });
});

describe("LRCLIB ranking", () => {
  const hits: LrcLibHit[] = [
    hit({
      id: 1,
      trackName: "House Remix",
      artistName: "Don't Stop Believin'",
      duration: 193,
      syncedLyrics: "[00:01.00]Remix",
    }),
    hit({
      id: 2,
      trackName: "Don't Stop Believin'",
      artistName: "Steel Panther",
      duration: 248,
      syncedLyrics: null,
      plainLyrics: "Plain only",
    }),
    hit({
      id: 3,
      trackName: "Don't Stop Believin'",
      artistName: "Journey",
      duration: 245,
      syncedLyrics: "[00:12.00]Just a small town girl",
    }),
    hit({
      id: 4,
      trackName: "Don't Stop Believin'",
      artistName: "Nobody",
      duration: 245,
      instrumental: true,
      syncedLyrics: null,
      plainLyrics: null,
    }),
  ];

  it("prefers synced lyrics, then the closest duration", () => {
    const ranked = rankLrcLibHits(hits, 246, "Dont Stop Believin");
    expect(ranked.map((item) => item.id)).toEqual([3, 1, 2]);
    expect(pickBestLrcLibHit(hits, 246, "Dont Stop Believin")?.artistName).toBe("Journey");
  });

  it("falls back to plain lyrics when no synced match exists", () => {
    const plainOnly = hits.filter((item) => item.id === 2);
    const best = pickBestLrcLibHit(plainOnly, 246, "Dont Stop Believin");
    expect(best?.id).toBe(2);
    const parsed = lyricsFromHit(best!, 20);
    expect(parsed.synced).toBe(false);
    expect(parsed.lines[0]?.time).not.toBeNull();
  });

  it("scores overlapping titles", () => {
    expect(titleSimilarity("Dont Stop Believin", "Don't Stop Believin'")).toBeGreaterThan(0.7);
  });
});

describe("lyric timing offset", () => {
  it("shifts timestamps and keeps them from going negative", () => {
    const shifted = shiftLyricTimes(
      [
        { time: 0.2, text: "A" },
        { time: 4, text: "B" },
        { time: null, text: "C" },
      ],
      -0.5,
    );
    expect(shifted[0]?.time).toBe(0);
    expect(shifted[1]?.time).toBeCloseTo(3.5);
    expect(shifted[2]?.time).toBeNull();
    expect(shiftLyricTimes([{ time: 1, text: "A" }], 0.5)[0]?.time).toBeCloseTo(1.5);
  });
});
