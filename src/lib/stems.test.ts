import { describe, expect, it } from "vitest";
import {
  classifyStemName,
  defaultPracticeTag,
  fileExtension,
  isAudioFileName,
  isLyricsFileName,
  isPossibleStemFile,
  normalizeStemName,
} from "./stems.ts";

describe("filename voice-part classification", () => {
  it("tags the real Amplify Drive filenames from a song folder", () => {
    expect(classifyStemName("2 soloist nga niii.m4a")).toBe("soloist");
    expect(classifyStemName("Alto nga niiii.m4a")).toBe("alto");
    expect(classifyStemName("Baritone nga niii.m4a")).toBe("baritone");
    expect(classifyStemName("Basses nga niii.m4a")).toBe("bass");
    expect(classifyStemName("Beat Box (Moises).m4a")).toBe("beatbox");
    expect(classifyStemName("Mix Down nga niii!")).toBe("mixdown");
    expect(classifyStemName("Soprano nga niii.m4a")).toBe("soprano");
    expect(classifyStemName("Tenor nga niiiii.m4a")).toBe("tenor");
  });

  it("handles compact codes, plurals, and missing extensions", () => {
    expect(classifyStemName("SOP.wav")).toBe("soprano");
    expect(classifyStemName("ALT_take2.mp3")).toBe("alto");
    expect(classifyStemName("TEN")).toBe("tenor");
    expect(classifyStemName("BAS.m4a")).toBe("bass");
    expect(classifyStemName("BTX.wav")).toBe("beatbox");
    expect(classifyStemName("mixdown.mp3")).toBe("mixdown");
    expect(classifyStemName("BeatBox")).toBe("beatbox");
    expect(classifyStemName("solo.m4a")).toBe("soloist");
    expect(classifyStemName("harmony-pad.wav")).toBe("other");
  });

  it("does not treat a song title as a voice part", () => {
    expect(classifyStemName("01_Sweet Child of Mars")).toBe("other");
    expect(classifyStemName("Dont Stop Believin.m4a")).toBe("other");
  });

  it("normalizes punctuation and folders in the path", () => {
    expect(normalizeStemName("Repertoire/04_Dont/Beat Box (Moises).m4a")).toBe("beat box moises");
    expect(fileExtension("Mix Down nga niii!")).toBe("");
    expect(fileExtension("Alto nga niiii.m4a")).toBe("m4a");
  });
});

describe("stem file kinds", () => {
  it("accepts common audio extensions and mime types", () => {
    expect(isAudioFileName("part.m4a")).toBe(true);
    expect(isAudioFileName("part.mp4")).toBe(true);
    expect(isAudioFileName("part.mp3")).toBe(true);
    expect(isAudioFileName("part.wav")).toBe(true);
    expect(isAudioFileName("part.ogg")).toBe(true);
    expect(isAudioFileName("clip", "audio/mp4")).toBe(true);
    expect(isAudioFileName("notes.lrc")).toBe(false);
  });

  it("accepts lrc and txt lyrics", () => {
    expect(isLyricsFileName("song.lrc")).toBe(true);
    expect(isLyricsFileName("lyrics.txt")).toBe(true);
    expect(isLyricsFileName("alto.m4a")).toBe(false);
  });

  it("treats a missing extension as a possible stem", () => {
    expect(isPossibleStemFile("Mix Down nga niii!")).toBe(true);
    expect(isPossibleStemFile("lyrics.txt")).toBe(false);
  });
});

describe("default practice part", () => {
  it("prefers alto, then the other choir parts", () => {
    expect(defaultPracticeTag(["mixdown", "bass", "alto", "beatbox"])).toBe("alto");
    expect(defaultPracticeTag(["mixdown", "tenor"])).toBe("tenor");
    expect(defaultPracticeTag(["beatbox", "mixdown"])).toBe("beatbox");
  });
});
