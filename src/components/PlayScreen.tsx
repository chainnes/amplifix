import { useEffect, useRef, useState } from "react";
import { stopTracks } from "../audio/mic.ts";
import { PracticeSession, type RunResult } from "../audio/session.ts";
import { getAudioContext } from "../audio/context.ts";
import { PART_COLOR, partById } from "../data/parts.ts";
import { drawLane } from "../game/lane.ts";
import { clampLatencyMs } from "../lib/latency.ts";
import type { HudModel, SessionMode, Song } from "../types.ts";
import { LiveHud } from "./LiveHud.tsx";

type Props = {
  song: Song;
  partId: Song["parts"] extends Record<infer P, unknown> ? P : never;
  mode: SessionMode;
  stream: MediaStream | null;
  latencyMs: number;
  latencyCustom: boolean;
  estimatedMs: number | null;
  guide: boolean;
  harmony: boolean;
  onLatency: (ms: number, custom: boolean) => void;
  onEstimate: (ms: number) => void;
  onGuide: (value: boolean) => void;
  onHarmony: (value: boolean) => void;
  onExit: () => void;
  onFinish: (result: RunResult) => void;
};

const EMPTY_HUD: HudModel = {
  songTime: 0,
  duration: 1,
  paused: false,
  phrase: "Count-in",
  countIn: null,
  targetName: null,
  heardName: null,
  cents: null,
  lean: "listening",
  frequency: null,
  combo: 0,
  bestCombo: 0,
  percent: null,
  scoredCount: 0,
};

export function PlayScreen({
  song,
  partId,
  mode,
  stream,
  latencyMs,
  latencyCustom,
  estimatedMs,
  guide,
  harmony,
  onLatency,
  onEstimate,
  onGuide,
  onHarmony,
  onExit,
  onFinish,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sessionRef = useRef<PracticeSession | null>(null);
  const [hud, setHud] = useState<HudModel>(EMPTY_HUD);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [volume, setVolume] = useState(0.75);
  const onFinishRef = useRef(onFinish);
  const onEstimateRef = useRef(onEstimate);
  useEffect(() => {
    onFinishRef.current = onFinish;
    onEstimateRef.current = onEstimate;
  }, [onFinish, onEstimate]);
  const part = partById(partId);
  const solo = song.texture === "solo";

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let alive = true;
    let reported = false;
    let raf = 0;
    let session: PracticeSession;
    try {
      session = new PracticeSession({
        ctx: getAudioContext(),
        song,
        part: partId,
        mode,
        stream,
        latencyMs,
        guide,
        harmony: solo ? false : harmony,
        volume,
        onEstimate: (ms) => {
          if (alive) onEstimateRef.current(ms);
        },
      });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Practice could not start.";
      queueMicrotask(() => {
        if (alive) setError(message);
      });
      return;
    }
    sessionRef.current = session;
    session.start();
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lastHud = 0;

    const report = () => {
      if (!alive || reported) return;
      reported = true;
      cancelAnimationFrame(raf);
      onFinishRef.current(session.buildResult());
    };

    const loop = () => {
      if (!alive) return;
      session.tick();
      const snapshot = session.snapshot();
      const now = performance.now();
      if (now - lastHud > 50) {
        lastHud = now;
        setHud(snapshot);
      }
      drawLane(canvas, {
        songTime: snapshot.songTime,
        notes: session.laneNotes(),
        trace: session.trace(),
        head: session.head(),
        minMidi: session.minMidi,
        maxMidi: session.maxMidi,
        bpm: song.bpm,
        beatsPerBar: song.beatsPerBar,
        leadInBeats: song.leadInBeats,
        accidental: song.accidentals[partId],
        noteColor: PART_COLOR[partId],
        reducedMotion,
      });
      if (session.finished) {
        report();
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      session.stop();
      sessionRef.current = null;
    };
    // The run is remounted with a key when the song, part, or attempt changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sessionRef.current?.setLatency(latencyMs);
  }, [latencyMs]);

  useEffect(() => {
    sessionRef.current?.setGuide(guide);
  }, [guide]);

  useEffect(() => {
    sessionRef.current?.setHarmony(harmony);
  }, [harmony]);

  useEffect(() => {
    sessionRef.current?.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    const onHide = () => stopTracks(stream);
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [stream]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      const tag = target?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable;
      if (event.code === "Escape") {
        event.preventDefault();
        onExit();
        return;
      }
      if (typing) return;
      if (event.code === "Space" && tag !== "BUTTON") {
        event.preventDefault();
        togglePause();
      } else if (event.key.toLowerCase() === "g") {
        onGuide(!guide);
      } else if (event.key.toLowerCase() === "h" && !solo) {
        onHarmony(!harmony);
      } else if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && tag !== "BUTTON" && mode === "mic") {
        event.preventDefault();
        const delta = event.key === "ArrowRight" ? 5 : -5;
        onLatency(clampLatencyMs(latencyMs + delta), true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [guide, harmony, latencyMs, mode, onExit, onGuide, onHarmony, onLatency, solo]);

  function togglePause() {
    const session = sessionRef.current;
    if (!session) return;
    if (session.paused) session.resume();
    else session.pause();
    setPaused(session.paused);
  }

  function finishEarly() {
    const session = sessionRef.current;
    if (!session) return;
    session.requestFinish();
  }

  const modeLabel =
    mode === "demo" ? "Demo singer" : mode === "listen" ? "Listen only" : "Microphone";

  return (
    <section className="play" aria-labelledby="play-heading">
      <div className="play-bar">
        <button type="button" className="text" onClick={onExit}>
          Leave
        </button>
        <div>
          <p className="kicker">{part.label}</p>
          <h1 id="play-heading">{song.title}</h1>
        </div>
        <div className="play-actions">
          <button type="button" className="ghost" aria-pressed={paused} onClick={togglePause}>
            {paused ? "Resume" : "Pause"}
          </button>
          <button type="button" className="ghost" onClick={finishEarly}>
            {mode === "listen" ? "End" : "Finish and score"}
          </button>
        </div>
      </div>

      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
      {mode === "demo" ? (
        <p className="banner">Demo singer. The pitch line is scripted, so this score is not your voice.</p>
      ) : null}
      {mode === "listen" ? (
        <p className="banner">Listen only. The lane and the guide are on. Scoring stays off.</p>
      ) : null}

      <div className="lane-wrap">
        <canvas
          ref={canvasRef}
          className="lane"
          role="img"
          aria-label={`${song.title} note lane for ${part.label}. Notes move from right to left. The bright line is the detected pitch.`}
        />
      </div>

      <div className="play-body">
        <LiveHud hud={paused ? { ...hud, paused: true } : hud} modeLabel={modeLabel} />
        <div className="controls">
          <div className="toggles">
            <button type="button" className="toggle" aria-pressed={guide} onClick={() => onGuide(!guide)}>
              My guide tone
            </button>
            <button
              type="button"
              className="toggle"
              aria-pressed={!solo && harmony}
              disabled={solo}
              onClick={() => onHarmony(!harmony)}
            >
              Other parts
            </button>
          </div>
          {solo ? <p className="hint">This exercise is your part alone. Harmony comes back on the arpeggio and the carol.</p> : null}

          <label className="slider-field">
            <span>Guide volume</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(volume * 100)}
              onChange={(event) => setVolume(Number(event.target.value) / 100)}
            />
          </label>

          <label className="slider-field" htmlFor="latency">
            <span>Mic delay {mode === "mic" ? `${latencyMs} ms` : "off for this run"}</span>
            <input
              id="latency"
              type="range"
              min={0}
              max={250}
              step={5}
              value={latencyMs}
              disabled={mode !== "mic"}
              aria-describedby="latency-help"
              onChange={(event) => onLatency(clampLatencyMs(Number(event.target.value)), true)}
            />
          </label>
          <p id="latency-help" className="hint">
            {mode === "mic"
              ? `The pitch line should sit on the note you are singing. If it shows up after the note has passed, move the slider right.${estimatedMs != null ? ` Browser estimate: ${estimatedMs} ms.` : ""}${latencyCustom ? " Using your setting." : " Using the estimate when the mic is on."}`
              : "Mic delay applies when you sing into the microphone. This run does not use it."}
          </p>
          {mode === "mic" ? (
            <button type="button" className="text" onClick={() => onLatency(estimatedMs ?? 80, false)}>
              Reset alignment
            </button>
          ) : null}

          <ul className="keys">
            <li>Space pauses</li>
            <li>G toggles your guide</li>
            <li>{solo ? "H is unused on this exercise" : "H toggles the other parts"}</li>
            <li>Arrow keys nudge mic delay</li>
            <li>Esc leaves</li>
          </ul>
        </div>
      </div>
    </section>
  );
}
