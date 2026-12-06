export type PartId = "soprano" | "alto" | "tenor" | "bass";

export type Accidental = "sharp" | "flat";

export type NoteEvent = {
  midi: number;
  startBeat: number;
  durationBeats: number;
};

export type Phrase = {
  id: string;
  label: string;
  startBeat: number;
  endBeat: number;
};

export type Texture = "solo" | "satb";

export type Song = {
  id: string;
  title: string;
  kicker: string;
  summary: string;
  credit?: string;
  bpm: number;
  beatsPerBar: number;
  leadInBeats: number;
  texture: Texture;
  phrases: Phrase[];
  accidentals: Record<PartId, Accidental>;
  parts: Record<PartId, NoteEvent[]>;
};

export type SessionMode = "mic" | "demo" | "listen";

export type Judgment = "perfect" | "good" | "off" | "unheard";

export type LeanWord = "in tune" | "flat" | "sharp" | "listening";

export type HudModel = {
  songTime: number;
  duration: number;
  paused: boolean;
  phrase: string;
  countIn: number | null;
  targetName: string | null;
  heardName: string | null;
  cents: number | null;
  lean: LeanWord;
  frequency: number | null;
  combo: number;
  bestCombo: number;
  percent: number | null;
  scoredCount: number;
};
