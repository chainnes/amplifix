import { useEffect, useMemo, useRef, useState } from "react";
import { resumeAudio } from "../audio/context.ts";
import { renderDemoStems } from "../audio/demoSongRender.ts";
import { openMicrophone, stopTracks } from "../audio/mic.ts";
import { analyzeStemContour, clearContourCache } from "../audio/offlinePitch.ts";
import { PitchReader } from "../audio/pitchReader.ts";
import { StemMixerEngine } from "../audio/stemMixer.ts";
import { DEMO_LYRICS, DEMO_SONG_ID, DEMO_SONG_TITLE } from "../data/demoSong.ts";
import { drawPitchGuide, type GuideTracePoint } from "../game/pitchGuide.ts";
import {
  contourMidiAt,
  fitContourToRange,
  runningAccuracy,
  scorePitchAgainstTarget,
  type PitchContour,
} from "../lib/contour.ts";
import { filesFromDrop, filesFromList, songTitleFromFiles, splitStemAndLyricFiles, type PickedFile } from "../lib/localFiles.ts";
import { ensureTimedLyrics, parseLyrics, serializeLrc, type LyricLine } from "../lib/lrc.ts";
import {
  cleanSongTitle,
  lyricSourceLabel,
  lyricsFromHit,
  pickBestLrcLibHit,
  rankLrcLibHits,
  searchLrcLib,
  type LrcLibHit,
} from "../lib/lrclib.ts";
import { loadLyricOffset, loadLyricSync, loadGoogleClientId, saveLyricOffset, saveLyricSync } from "../lib/mixerStorage.ts";
import { formatCents, leanWord, spellMidi } from "../lib/pitch.ts";
import { loadRangeHistory } from "../lib/rangeHistory.ts";
import {
  classifyStemName,
  defaultPracticeTag,
  isStemTag,
  STEM_TAG_COLOR,
  STEM_TAG_LABEL,
  STEM_TAGS,
  type StemTag,
} from "../lib/stems.ts";
import { DriveBrowser, type DriveSongLoad } from "./DriveBrowser.tsx";
import { DriveSettings } from "./DriveSettings.tsx";
import { LyricsPanel } from "./LyricsPanel.tsx";

type Props = {
  onBack: () => void;
};

type LoadedStem = {
  id: string;
  name: string;
  tag: StemTag;
  buffer: AudioBuffer;
  volume: number;
  muted: boolean;
  solo: boolean;
};

type SongState = {
  id: string;
  title: string;
  stems: LoadedStem[];
  lyrics: LyricLine[];
};

const SPEEDS = [0.75, 0.85, 1] as const;

function formatTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const min = Math.floor(clamped / 60);
  const sec = Math.floor(clamped % 60);
  return `${min}:${String(sec).padStart(2, "0")}`;
}

async function decodeBuffer(ctx: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return ctx.decodeAudioData(data.slice(0));
}

export function StemMixerScreen({ onBack }: Props) {
  const [song, setSong] = useState<SongState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [clientId, setClientId] = useState(() => loadGoogleClientId());
  const [playing, setPlaying] = useState(false);
  const [songTime, setSongTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const [practiceId, setPracticeId] = useState<string | null>(null);
  const [mutePractice, setMutePractice] = useState(true);
  const [contour, setContour] = useState<PitchContour | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [demoSinger, setDemoSinger] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [liveLabel, setLiveLabel] = useState("Listening");
  const [liveCents, setLiveCents] = useState<string | null>(null);
  const [tapMode, setTapMode] = useState(false);
  const [tapIndex, setTapIndex] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [lyricSource, setLyricSource] = useState<string | null>(null);
  const [lyricLoading, setLyricLoading] = useState(false);
  const [lyricOffset, setLyricOffset] = useState(0);
  const [lyricQuery, setLyricQuery] = useState("");
  const [lyricMatches, setLyricMatches] = useState<LrcLibHit[]>([]);
  const [lyricSearching, setLyricSearching] = useState(false);

  const mixerRef = useRef<StemMixerEngine | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const readerRef = useRef<PitchReader | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const traceRef = useRef<GuideTracePoint[]>([]);
  const scoreRef = useRef<{ liveMidi: number | null; targetMidi: number | null }[]>([]);
  const contourRef = useRef<PitchContour | null>(null);
  const tapModeRef = useRef(false);
  const demoSingerRef = useRef(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const folderRef = useRef<HTMLInputElement | null>(null);
  const tapLineRef = useRef<() => void>(() => {});
  const togglePlayRef = useRef<() => void>(() => {});
  const lyricFetchRef = useRef(0);
  const songIdRef = useRef<string | null>(null);

  contourRef.current = contour;
  tapModeRef.current = tapMode;
  demoSingerRef.current = demoSinger;

  const savedRange = useMemo(() => loadRangeHistory()[0] ?? null, []);
  const rangeFit = useMemo(() => {
    if (!contour || !savedRange) return null;
    return fitContourToRange(contour, savedRange.lowestMidi, savedRange.highestMidi);
  }, [contour, savedRange]);

  useEffect(() => {
    return () => {
      mixerRef.current?.dispose();
      readerRef.current?.close();
      stopTracks(streamRef.current);
    };
  }, []);

  useEffect(() => {
    let frame = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const loop = () => {
      const mixer = mixerRef.current;
      if (mixer) {
        mixer.tickLoop();
        const time = mixer.currentTime();
        setSongTime(time);
        setPlaying(mixer.isPlaying);
        const currentContour = contourRef.current;
        const target = currentContour ? contourMidiAt(currentContour, time) : null;
        let liveMidi: number | null = null;
        if (demoSingerRef.current && target != null) {
          liveMidi = target + Math.sin(time * 14) * 0.08 + 0.04;
        } else if (readerRef.current) {
          liveMidi = readerRef.current.read().midi;
        }
        const scored = scorePitchAgainstTarget(liveMidi, target);
        if (liveMidi != null) {
          const point: GuideTracePoint = {
            time,
            midi: liveMidi,
            band: scored.band,
          };
          traceRef.current = [...traceRef.current.slice(-240), point];
          setLiveLabel(scored.cents == null ? "Listening" : leanWord(scored.cents) === "in tune" ? "In tune" : scored.band === "close" ? "Close" : scored.cents < 0 ? "Flat" : "Sharp");
          setLiveCents(scored.cents == null ? null : formatCents(scored.cents));
        } else {
          setLiveLabel("Listening");
          setLiveCents(null);
        }
        if (mixer.isPlaying && (liveMidi != null || target != null)) {
          scoreRef.current = [...scoreRef.current.slice(-400), { liveMidi, targetMidi: target }];
          setAccuracy(runningAccuracy(scoreRef.current));
        }
        const canvas = canvasRef.current;
        if (canvas) {
          drawPitchGuide(canvas, {
            songTime: time,
            contour: currentContour,
            live: traceRef.current,
            liveHead: liveMidi == null ? null : { time, midi: liveMidi, band: scored.band },
            rangeLow: savedRange?.lowestMidi ?? null,
            rangeHigh: savedRange?.highestMidi ?? null,
            reducedMotion: reduced,
          });
        }
      }
      frame = window.requestAnimationFrame(loop);
    };
    frame = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(frame);
  }, [savedRange]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.code !== "Space") return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.tagName === "BUTTON")) {
        return;
      }
      event.preventDefault();
      if (tapModeRef.current) tapLineRef.current();
      else togglePlayRef.current();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function ensureMixer(): Promise<StemMixerEngine> {
    const ctx = await resumeAudio();
    if (!mixerRef.current) mixerRef.current = new StemMixerEngine(ctx);
    return mixerRef.current;
  }

  async function loadSong(next: SongState) {
    const mixer = await ensureMixer();
    mixer.stop();
    mixer.load(
      next.stems.map((stem) => ({
        id: stem.id,
        buffer: stem.buffer,
        volume: stem.volume,
        muted: stem.muted,
        solo: stem.solo,
      })),
    );
    mixer.setRate(speed);
    mixer.setLoop(null, null);
    clearContourCache();
    setSong(next);
    setDuration(mixer.duration());
    setSongTime(0);
    setPlaying(false);
    setLoopA(null);
    setLoopB(null);
    setContour(null);
    traceRef.current = [];
    scoreRef.current = [];
    setAccuracy(null);
    const tags = next.stems.map((stem) => stem.tag);
    const preferred = defaultPracticeTag(tags);
    const practice = next.stems.find((stem) => stem.tag === preferred) ?? next.stems[0] ?? null;
    setPracticeId(practice?.id ?? null);
    const saved = loadLyricSync(next.id);
    const rawLyrics = saved && saved.length > 0 ? saved : next.lyrics;
    const lyrics = ensureTimedLyrics(rawLyrics, mixer.duration());
    const prepared = { ...next, lyrics };
    songIdRef.current = next.id;
    setLyricOffset(loadLyricOffset(next.id));
    setLyricQuery(cleanSongTitle(next.title));
    setLyricMatches([]);
    setLyricSource(saved && saved.length > 0 ? "Saved lyrics" : lyrics.length > 0 ? "Song lyrics" : null);
    if (practice) {
      mutedFix(prepared, practice.id, mutePractice, mixer);
      void analyzePractice(next.id, practice);
    } else {
      setSong(prepared);
    }
    setTapIndex(0);
    setTapMode(false);
    window.scrollTo(0, 0);
    if (lyrics.length === 0 && next.id !== DEMO_SONG_ID) {
      void fetchOnlineLyrics(next.id, next.title, mixer.duration());
    } else {
      setLyricLoading(false);
    }
  }

  async function fetchOnlineLyrics(songId: string, title: string, songDuration: number, query = cleanSongTitle(title)) {
    const requestId = lyricFetchRef.current + 1;
    lyricFetchRef.current = requestId;
    setLyricLoading(true);
    setLyricSource("Looking up synced lyrics…");
    try {
      const hits = await searchLrcLib(query);
      if (lyricFetchRef.current !== requestId || songIdRef.current !== songId) return;
      const ranked = rankLrcLibHits(hits, songDuration, query);
      setLyricMatches(ranked);
      const best = pickBestLrcLibHit(hits, songDuration, query);
      if (!best) {
        setLyricSource("No online lyrics found");
        return;
      }
      applyHit(songId, best, songDuration);
    } catch (caught) {
      if (lyricFetchRef.current !== requestId || songIdRef.current !== songId) return;
      setLyricSource(caught instanceof Error ? caught.message : "Could not reach LRCLIB");
    } finally {
      if (lyricFetchRef.current === requestId) setLyricLoading(false);
    }
  }

  function applyHit(songId: string, hit: LrcLibHit, songDuration: number) {
    const parsed = lyricsFromHit(hit, songDuration);
    setSong((current) => (current && current.id === songId ? { ...current, lyrics: parsed.lines } : current));
    saveLyricSync(songId, parsed.lines);
    setLyricSource(lyricSourceLabel(hit, parsed.synced));
  }

  function mutedFix(current: SongState, id: string, mute: boolean, mixer: StemMixerEngine | null) {
    const stems = current.stems.map((stem) => (stem.id === id ? { ...stem, muted: mute } : stem));
    setSong({ ...current, stems });
    for (const stem of stems) {
      mixer?.updateStem(stem.id, { muted: stem.muted, volume: stem.volume, solo: stem.solo });
    }
  }

  async function analyzePractice(songId: string, stem: LoadedStem) {
    setAnalyzing(true);
    setError(null);
    try {
      const next = await analyzeStemContour(songId, stem.id, stem.buffer);
      setContour(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not read pitch from that stem.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function loadDemo() {
    setStatus("Building the demo stems…");
    setError(null);
    try {
      await resumeAudio();
      const rendered = renderDemoStems();
      const stems: LoadedStem[] = rendered.map((item) => ({
        id: item.id,
        name: item.name,
        tag: classifyStemName(item.name),
        buffer: item.buffer,
        volume: item.id === "demo-mixdown" ? 0 : 0.85,
        muted: item.id === "demo-mixdown",
        solo: false,
      }));
      await loadSong({
        id: DEMO_SONG_ID,
        title: DEMO_SONG_TITLE,
        stems,
        lyrics: DEMO_LYRICS,
      });
      mixerRef.current?.play();
      setPlaying(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The demo song could not start.");
    } finally {
      setStatus(null);
    }
  }

  async function loadPickedFiles(files: PickedFile[], titleHint?: string) {
    const split = splitStemAndLyricFiles(files);
    if (split.stems.length === 0) {
      setError("No audio stems found. Use m4a, mp4, mp3, wav, or ogg files.");
      return;
    }
    setStatus("Decoding stems…");
    setError(null);
    try {
      const ctx = await resumeAudio();
      const stems: LoadedStem[] = [];
      for (const file of split.stems) {
        try {
          const buffer = await decodeBuffer(ctx, await file.file.arrayBuffer());
          stems.push({
            id: `${file.name}-${stems.length}`,
            name: file.name.split("/").pop() ?? file.name,
            tag: classifyStemName(file.name),
            buffer,
            volume: 0.85,
            muted: false,
            solo: false,
          });
        } catch {
          // Skip files the browser cannot decode, including a misnamed extra.
        }
      }
      if (stems.length === 0) {
        setError("The browser could not decode those audio files.");
        return;
      }
      let lyrics: LyricLine[] = [];
      const lyricFile = split.lyrics[0];
      if (lyricFile) lyrics = parseLyrics(await lyricFile.file.text()).lines;
      const title = titleHint ?? songTitleFromFiles(files, "Local stems");
      await loadSong({
        id: `local-${title}-${stems.map((stem) => stem.name).join("|")}`,
        title,
        stems,
        lyrics,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load those files.");
    } finally {
      setStatus(null);
    }
  }

  async function loadDriveSong(payload: DriveSongLoad) {
    setStatus("Decoding Drive stems…");
    setError(null);
    try {
      const ctx = await resumeAudio();
      const stems: LoadedStem[] = [];
      for (const file of payload.stems) {
        try {
          const buffer = await decodeBuffer(ctx, file.data);
          stems.push({
            id: `${file.name}-${stems.length}`,
            name: file.name,
            tag: classifyStemName(file.name),
            buffer,
            volume: 0.85,
            muted: false,
            solo: false,
          });
        } catch {
          // Skip undecodable Drive files.
        }
      }
      if (stems.length === 0) {
        setError("Drive downloaded files, but none decoded as audio in this browser.");
        return;
      }
      const lyrics = payload.lyricsText ? parseLyrics(payload.lyricsText).lines : [];
      await loadSong({
        id: `drive-${payload.title}-${stems.map((stem) => stem.name).join("|")}`,
        title: payload.title.replace(/^\d+[_\s-]*/, "") || payload.title,
        stems,
        lyrics,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load that Drive folder.");
    } finally {
      setStatus(null);
    }
  }

  function togglePlay() {
    const mixer = mixerRef.current;
    if (!mixer) return;
    if (mixer.isPlaying) mixer.pause();
    else mixer.play();
    setPlaying(mixer.isPlaying);
  }

  function seek(time: number) {
    mixerRef.current?.seek(time);
    setSongTime(time);
    traceRef.current = [];
  }

  function changeSpeed(next: (typeof SPEEDS)[number]) {
    setSpeed(next);
    mixerRef.current?.setRate(next);
  }

  function updateStem(id: string, patch: Partial<LoadedStem>) {
    if (!song) return;
    const stems = song.stems.map((stem) => (stem.id === id ? { ...stem, ...patch } : stem));
    setSong({ ...song, stems });
    const stem = stems.find((item) => item.id === id);
    if (stem) mixerRef.current?.updateStem(id, { volume: stem.volume, muted: stem.muted, solo: stem.solo });
  }

  function choosePractice(id: string) {
    if (!song) return;
    setPracticeId(id);
    const stem = song.stems.find((item) => item.id === id);
    mutedFix(song, id, mutePractice, mixerRef.current);
    if (stem) void analyzePractice(song.id, stem);
    traceRef.current = [];
    scoreRef.current = [];
  }

  function toggleMutePractice() {
    if (!song || !practiceId) return;
    const next = !mutePractice;
    setMutePractice(next);
    mutedFix(song, practiceId, next, mixerRef.current);
  }

  async function enableMic() {
    setError(null);
    try {
      const ctx = await resumeAudio();
      const stream = await openMicrophone();
      streamRef.current = stream;
      readerRef.current = new PitchReader(ctx, stream);
      setMicOn(true);
      setDemoSinger(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The microphone could not be opened.");
    }
  }

  function tapLine() {
    if (!song) return;
    const time = mixerRef.current?.currentTime() ?? songTime;
    const lyrics = song.lyrics.map((line, index) => (index === tapIndex ? { ...line, time } : line));
    const nextIndex = Math.min(tapIndex + 1, lyrics.length);
    setSong({ ...song, lyrics });
    setTapIndex(nextIndex);
    saveLyricSync(song.id, lyrics);
    if (nextIndex >= lyrics.length) setTapMode(false);
  }

  function applyLyrics(text: string) {
    if (!song) return;
    const lyrics = ensureTimedLyrics(parseLyrics(text).lines, duration || mixerRef.current?.duration() || 0);
    setSong({ ...song, lyrics });
    saveLyricSync(song.id, lyrics);
    setLyricSource("Custom lyrics");
    setTapIndex(0);
  }

  async function searchLyricMatches() {
    if (!song) return;
    setLyricSearching(true);
    try {
      const hits = await searchLrcLib(lyricQuery);
      setLyricMatches(rankLrcLibHits(hits, duration || mixerRef.current?.duration() || 0, lyricQuery));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not search LRCLIB.");
    } finally {
      setLyricSearching(false);
    }
  }

  function nudgeLyricOffset(next: number) {
    if (!song) return;
    const rounded = Math.round(next * 10) / 10;
    setLyricOffset(rounded);
    saveLyricOffset(song.id, rounded);
  }

  function exportLyrics() {
    if (!song) return;
    const blob = new Blob([serializeLrc(song.lyrics, { ti: song.title })], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${song.title.replace(/\s+/g, "-").toLowerCase()}.lrc`;
    link.click();
    URL.revokeObjectURL(url);
  }

  tapLineRef.current = tapLine;
  togglePlayRef.current = togglePlay;

  const practiceStem = song?.stems.find((stem) => stem.id === practiceId) ?? null;

  return (
    <div className="mixer-screen">
      <div className="play-bar">
        <button type="button" className="text" onClick={onBack}>
          Back
        </button>
        <div>
          <p className="kicker">Stem mixer</p>
          <h1>{song?.title ?? "Load a song"}</h1>
        </div>
        <div className="play-actions">
          <button type="button" className="ghost" onClick={() => setSettingsOpen(true)}>
            Drive settings
          </button>
        </div>
      </div>

      {!song ? (
        <div className="loader-grid">
          <section className="panel loader-card">
            <p className="kicker">Start here</p>
            <h2>Built-in demo</h2>
            <p>A synthesized four-part song with synced lyrics. No microphone and no Drive login required.</p>
            <button type="button" className="primary" onClick={() => void loadDemo()}>
              Play the demo song
            </button>
          </section>

          <section
            className={`panel loader-card dropzone${dragOver ? " over" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              void filesFromDrop(event.dataTransfer).then((files) => loadPickedFiles(files));
            }}
          >
            <p className="kicker">This device</p>
            <h2>Local folder or files</h2>
            <p>Drop a song folder here, or pick audio stems and an optional .lrc or .txt lyrics file.</p>
            <div className="actions">
              <button type="button" className="primary" onClick={() => fileRef.current?.click()}>
                Choose files
              </button>
              <button type="button" className="ghost" onClick={() => folderRef.current?.click()}>
                Choose folder
              </button>
            </div>
            <input
              ref={fileRef}
              className="sr-only"
              type="file"
              multiple
              accept=".m4a,.mp4,.mp3,.wav,.ogg,.lrc,.txt,audio/*"
              onChange={(event) => {
                if (event.target.files) void loadPickedFiles(filesFromList(event.target.files));
              }}
            />
            <input
              ref={folderRef}
              className="sr-only"
              type="file"
              multiple
              {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
              onChange={(event) => {
                if (event.target.files) void loadPickedFiles(filesFromList(event.target.files));
              }}
            />
          </section>

          <DriveBrowser clientId={clientId} onNeedSettings={() => setSettingsOpen(true)} onLoad={(payload) => void loadDriveSong(payload)} />
        </div>
      ) : (
        <>
          <section className="transport panel mixer-transport">
            <div className="transport-row">
              <button type="button" className="primary" onClick={togglePlay}>
                {playing ? "Pause" : "Play"}
              </button>
              <p className="transport-time">
                {formatTime(songTime)} / {formatTime(duration)}
              </p>
              <div className="speed-row" role="group" aria-label="Playback speed">
                {SPEEDS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className="toggle"
                    aria-pressed={speed === value}
                    onClick={() => changeSpeed(value)}
                  >
                    {value.toFixed(2).replace(/0$/, "")}x
                  </button>
                ))}
              </div>
            </div>
            <label className="slider-field">
              Progress
              <input
                type="range"
                min={0}
                max={Math.max(duration, 0.01)}
                step={0.01}
                value={Math.min(songTime, duration)}
                onChange={(event) => seek(Number(event.target.value))}
              />
            </label>
            <details className="loop-details">
              <summary>A-B loop{loopA != null || loopB != null ? " on" : ""}</summary>
              <div className="loop-row">
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    setLoopA(songTime);
                    mixerRef.current?.setLoop(songTime, loopB);
                  }}
                >
                  Set A {loopA != null ? formatTime(loopA) : ""}
                </button>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    setLoopB(songTime);
                    mixerRef.current?.setLoop(loopA, songTime);
                  }}
                >
                  Set B {loopB != null ? formatTime(loopB) : ""}
                </button>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    setLoopA(null);
                    setLoopB(null);
                    mixerRef.current?.setLoop(null, null);
                  }}
                >
                  Clear loop
                </button>
              </div>
            </details>
          </section>

          <section className="guide-panel sing-stage">
            <div className="guide-head">
              <div>
                <p className="kicker">Sing along</p>
                <h2>{practiceStem ? `${STEM_TAG_LABEL[practiceStem.tag]} · ${practiceStem.name}` : "Pick a practice part"}</h2>
              </div>
              <p className="accuracy">{accuracy == null ? "Accuracy —" : `Accuracy ${accuracy}%`}</p>
            </div>
            {analyzing ? <p className="banner">Reading the pitch of this stem…</p> : null}
            <canvas ref={canvasRef} className="pitch-guide" aria-label="Scrolling pitch guide" />
            <LyricsPanel
              key={song.id}
              lines={song.lyrics}
              songTime={songTime}
              tapMode={tapMode}
              tapIndex={tapIndex < 0 ? 0 : tapIndex}
              sourceLabel={lyricSource}
              loading={lyricLoading}
              offsetSec={lyricOffset}
              searchQuery={lyricQuery}
              matches={lyricMatches}
              searching={lyricSearching}
              onPaste={applyLyrics}
              onUpload={applyLyrics}
              onToggleTap={() => {
                setTapMode((value) => !value);
                setTapIndex(0);
              }}
              onTap={tapLine}
              onExport={exportLyrics}
              onOffset={nudgeLyricOffset}
              onSearchQuery={setLyricQuery}
              onSearch={() => void searchLyricMatches()}
              onPickMatch={(hit) => {
                if (!song) return;
                applyHit(song.id, hit, duration || mixerRef.current?.duration() || 0);
              }}
            />
            <div className="guide-hud">
              <p>
                {liveLabel}
                {liveCents ? ` · ${liveCents}` : ""}
                {practiceStem && contour ? ` · target ${spellMidi(Math.round(contourMidiAt(contour, songTime) ?? contour.minMidi))}` : ""}
              </p>
              <div className="toggles">
                <button type="button" className="toggle" aria-pressed={demoSinger} onClick={() => setDemoSinger((value) => !value)}>
                  Demo singer
                </button>
                <button type="button" className="ghost" onClick={() => void enableMic()} disabled={micOn}>
                  {micOn ? "Microphone on" : "Use microphone"}
                </button>
                <button type="button" className="toggle" aria-pressed={mutePractice} onClick={toggleMutePractice}>
                  {mutePractice ? "My part muted" : "Hear my part"}
                </button>
              </div>
            </div>
            {savedRange && rangeFit ? (
              <p className="hint">
                Saved range {savedRange.lowestName}–{savedRange.highestName}: {rangeFit.coverage}% of this stem sits inside
                your comfortable notes
                {rangeFit.outsideNames.length > 0 ? `. Outside: ${rangeFit.outsideNames.join(", ")}` : "."}
              </p>
            ) : null}
          </section>

          <div className="mixer-body">
            <section className="stem-list" aria-labelledby="stems-heading">
              <h2 id="stems-heading">Stems</h2>
              {song.stems.map((stem) => (
                <article key={stem.id} className="stem-card" style={{ borderColor: STEM_TAG_COLOR[stem.tag] }}>
                  <div className="stem-top">
                    <div>
                      <p className="stem-name">{stem.name}</p>
                      <label>
                        Part
                        <select
                          value={stem.tag}
                          onChange={(event) => {
                            const value = event.target.value;
                            if (isStemTag(value)) updateStem(stem.id, { tag: value });
                          }}
                        >
                          {STEM_TAGS.map((tag) => (
                            <option key={tag} value={tag}>
                              {STEM_TAG_LABEL[tag]}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <button
                      type="button"
                      className="toggle"
                      aria-pressed={practiceId === stem.id}
                      onClick={() => choosePractice(stem.id)}
                    >
                      Practice
                    </button>
                  </div>
                  <label className="slider-field">
                    Volume
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={stem.volume}
                      onChange={(event) => updateStem(stem.id, { volume: Number(event.target.value) })}
                    />
                  </label>
                  <div className="toggles">
                    <button
                      type="button"
                      className="toggle"
                      aria-pressed={stem.muted}
                      onClick={() => updateStem(stem.id, { muted: !stem.muted })}
                    >
                      Mute
                    </button>
                    <button
                      type="button"
                      className="toggle"
                      aria-pressed={stem.solo}
                      onClick={() => updateStem(stem.id, { solo: !stem.solo })}
                    >
                      Solo
                    </button>
                  </div>
                </article>
              ))}
            </section>
          </div>

          <div className="actions">
            <button
              type="button"
              className="ghost"
              onClick={() => {
                mixerRef.current?.stop();
                setSong(null);
                setContour(null);
              }}
            >
              Load a different song
            </button>
          </div>
        </>
      )}

      {status ? <p className="banner">{status}</p> : null}
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}

      <DriveSettings
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onSaved={(value) => setClientId(value)}
      />
    </div>
  );
}
