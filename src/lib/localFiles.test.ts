import { describe, expect, it } from "vitest";
import { songTitleFromFiles, splitStemAndLyricFiles, type PickedFile } from "./localFiles.ts";

function fake(name: string, mimeType = ""): PickedFile {
  return { name, mimeType, file: new File([], name) };
}

describe("local stem and lyric picking", () => {
  it("splits audio stems from lyric files, including a mix with no extension", () => {
    const split = splitStemAndLyricFiles([
      fake("Alto nga niiii.m4a", "audio/mp4"),
      fake("Mix Down nga niii!"),
      fake("lyrics.lrc", "text/plain"),
      fake("notes.txt", "text/plain"),
      fake("cover.jpg", "image/jpeg"),
    ]);
    expect(split.stems.map((file) => file.name)).toEqual(["Alto nga niiii.m4a", "Mix Down nga niii!"]);
    expect(split.lyrics.map((file) => file.name)).toEqual(["lyrics.lrc", "notes.txt"]);
  });

  it("uses the song folder name as the title", () => {
    expect(
      songTitleFromFiles([fake("01_Sweet Child of Mars/Soprano nga niii.m4a")]),
    ).toBe("Sweet Child of Mars");
  });
});
