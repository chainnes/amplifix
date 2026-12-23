import { useEffect, useMemo, useRef, useState } from "react";
import { getAudioContext } from "../audio/context.ts";
import { DEMO_RANGE_VOICES, demoRangeDurationMs, demoRangeMidiAt, demoVoiceById, type DemoRangeVoice } from "../audio/demoRange.ts";
import { stopTracks } from "../audio/mic.ts";
import { PitchReader } from "../audio/pitchReader.ts";
import { formatHz, midiToFreq, nearestNote, spellMidi } from "../lib/pitch.ts";
import {
  addRangeCheckin,
  buildCheckin,
  checkinHzLabel,
  checkinSpanLabel,
  deleteRangeCheckin,
  formatCheckinDate,
  loadRangeHistory,
  type RangeCheckin,
  type RangeMode,
} from "../lib/rangeHistory.ts";
import { recommendParts, type RangeRecommendation } from "../lib/rangeMatch.ts";
import {
  formatOctaves,
  formatSemitones,
  summarizeRange,
  voiceBand,
  type RangeSummary,
  type VoiceTypeId,
} from "../lib/range.ts";
import { HOLD_LOCK_MS, HoldLock, SweepTracker } from "../lib/rangeStability.ts";
import { RangeBar } from "./RangeBar.tsx";

type Props = {
  stream: MediaStream | null;
  demo: boolean;
  onExit: () => void;
};

type DetectMode = "guided" | "sweep";
type GuidedStep = "lowest" | "highest";
type Panel = "detect" | "history";

type LivePitch = {
  name: string | null;
  midi: number | null;
  frequency: number | null;
  clarity: number;
};

const EMPTY_LIVE: LivePitch = { name: null, midi: null, frequency: null, clarity: 0 };

export function RangeScreen({ stream, demo, onExit }: Props) {
  const [panel, setPanel] = useState<Panel>("detect");
  const [mode, setMode] = useState<DetectMode>("guided");
  const [demoVoiceId, setDemoVoiceId] = useState<VoiceTypeId>("mezzo-soprano");
  const [running, setRunning] = useState(false);
  const [guidedStep, setGuidedStep] = useState<GuidedStep>("lowest");
  const [lowestMidi, setLowestMidi] = useState<number | null>(null);
  const [highestMidi, setHighestMidi] = useState<number | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);
  const [candidateMidi, setCandidateMidi] = useState<number | null>(null);
  const [live, setLive] = useState<LivePitch>(EMPTY_LIVE);
  const [summary, setSummary] = useState<RangeSummary | null>(null);
  const [recommendation, setRecommendation] = useState<RangeRecommendation | null>(null);
  const [history, setHistory] = useState<RangeCheckin[]>(() => loadRangeHistory());
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("Choose a mode, then start.");

  const lowestRef = useRef<number | null>(null);
  const highestRef = useRef<number | null>(null);
  const modeRef = useRef(mode);
  const demoVoice = useMemo(() => demoVoiceById(demoVoiceId), [demoVoiceId]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    if (!running) return;
    let alive = true;
    let raf = 0;
    let reader: PitchReader | null = null;
    const hold = new HoldLock(HOLD_LOCK_MS);
    const sweep = new SweepTracker();
    const startedAt = performance.now();
    let step: GuidedStep = "lowest";
    let waitingForRelease = false;
    lowestRef.current = null;
    highestRef.current = null;

    if (!demo) {
      if (!stream) {
        queueMicrotask(() => {
          if (alive) setError("The range detector needs a microphone or the demo voice.");
        });
        return;
      }
      try {
        reader = new PitchReader(getAudioContext(), stream);
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : "The range detector could not start.";
        queueMicrotask(() => {
          if (alive) setError(message);
        });
        return;
      }
    }

    const finish = (low: number, high: number) => {
      const nextSummary = summarizeRange(low, high);
      const nextRecommendation = recommendParts(low, high);
      const savedMode: RangeMode = demo ? "demo" : modeRef.current;
      const entry = buildCheckin({
        lowestMidi: nextSummary.lowestMidi,
        highestMidi: nextSummary.highestMidi,
        mode: savedMode,
      });
      setSummary(nextSummary);
      setRecommendation(nextRecommendation);
      setHistory(addRangeCheckin(entry));
      setRunning(false);
      setStatus("Range check complete.");
      setHoldProgress(0);
      setCandidateMidi(null);
      setLive(EMPTY_LIVE);
    };

    const loop = () => {
      if (!alive) return;
      const now = performance.now();
      const elapsed = now - startedAt;
      let midi: number | null = null;
      let frequency: number | null = null;
      let clarity = 0;

      if (demo) {
        midi = demoRangeMidiAt(modeRef.current, demoVoice, elapsed);
        frequency = midi == null ? null : midiToFreq(midi);
        clarity = midi == null ? 0 : 1;
      } else if (reader) {
        const reading = reader.read();
        midi = reading.midi;
        frequency = reading.frequency;
        clarity = reading.clarity;
      }

      const nearest =
        frequency != null
          ? nearestNote(frequency, "sharp")
          : midi != null
            ? nearestNote(midiToFreq(midi), "sharp")
            : null;
      setLive({
        name: nearest?.name ?? (midi == null ? null : spellMidi(Math.round(midi))),
        midi: nearest?.midi ?? (midi == null ? null : Math.round(midi)),
        frequency,
        clarity,
      });

      const sample = { timeMs: elapsed, midi, clarity };

      if (modeRef.current === "guided") {
        if (waitingForRelease) {
          const released =
            midi == null ||
            lowestRef.current == null ||
            Math.abs(midi - lowestRef.current) > 1.5;
          setHoldProgress(0);
          setCandidateMidi(null);
          if (released) {
            waitingForRelease = false;
            hold.reset();
            setStatus("Now hold your highest comfortable note until it locks.");
          } else {
            setStatus("Lowest note locked. Release it, then sing your highest comfortable note.");
          }
        } else {
          const snapshot = hold.push(sample);
          setHoldProgress(snapshot.progress);
          setCandidateMidi(snapshot.candidateMidi);
          if (snapshot.lockedMidi != null) {
            if (step === "lowest") {
              lowestRef.current = snapshot.lockedMidi;
              setLowestMidi(snapshot.lockedMidi);
              step = "highest";
              setGuidedStep("highest");
              waitingForRelease = true;
              hold.reset();
              setHoldProgress(0);
              setStatus("Lowest note locked. Release it, then sing your highest comfortable note.");
            } else if (lowestRef.current != null && snapshot.lockedMidi !== lowestRef.current) {
              highestRef.current = snapshot.lockedMidi;
              setHighestMidi(snapshot.lockedMidi);
              finish(lowestRef.current, snapshot.lockedMidi);
              return;
            } else {
              hold.reset();
            }
          } else {
            setStatus(
              step === "lowest"
                ? "Hold your lowest comfortable note until it locks."
                : "Hold your highest comfortable note until it locks.",
            );
          }
        }
      } else {
        const snapshot = sweep.push(sample);
        setHoldProgress(snapshot.progress);
        setCandidateMidi(snapshot.currentMidi);
        setLowestMidi(snapshot.lowestMidi);
        setHighestMidi(snapshot.highestMidi);
        lowestRef.current = snapshot.lowestMidi;
        highestRef.current = snapshot.highestMidi;
        setStatus("Sing freely. Stable notes stretch the lowest and highest ends.");
        if (demo && elapsed >= demoRangeDurationMs("sweep") && snapshot.lowestMidi != null && snapshot.highestMidi != null) {
          finish(snapshot.lowestMidi, snapshot.highestMidi);
          return;
        }
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    const onHide = () => stopTracks(stream);
    window.addEventListener("pagehide", onHide);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("pagehide", onHide);
      reader?.close();
    };
  }, [running, demo, stream, demoVoice]);

  function startCheck() {
    setError(null);
    setSummary(null);
    setRecommendation(null);
    setLowestMidi(null);
    setHighestMidi(null);
    setGuidedStep("lowest");
    setHoldProgress(0);
    setCandidateMidi(null);
    setLive(EMPTY_LIVE);
    setPanel("detect");
    setStatus(mode === "guided" ? "Hold your lowest comfortable note until it locks." : "Sing freely across your comfortable range.");
    setRunning(true);
  }

  function stopCheck() {
    setRunning(false);
    setStatus("Check stopped. Start again when you are ready.");
  }

  function finishSweep() {
    if (lowestMidi == null || highestMidi == null) return;
    const nextSummary = summarizeRange(lowestMidi, highestMidi);
    const nextRecommendation = recommendParts(lowestMidi, highestMidi);
    const savedMode: RangeMode = demo ? "demo" : "sweep";
    const entry = buildCheckin({
      lowestMidi: nextSummary.lowestMidi,
      highestMidi: nextSummary.highestMidi,
      mode: savedMode,
    });
    setSummary(nextSummary);
    setRecommendation(nextRecommendation);
    setHistory(addRangeCheckin(entry));
    setRunning(false);
    setStatus("Range check complete.");
    setHoldProgress(0);
    setCandidateMidi(null);
    setLive(EMPTY_LIVE);
  }

  function chooseMode(next: DetectMode) {
    if (running) return;
    setMode(next);
    setSummary(null);
    setRecommendation(null);
    setLowestMidi(null);
    setHighestMidi(null);
    setGuidedStep("lowest");
    setHoldProgress(0);
    setCandidateMidi(null);
    setLive(EMPTY_LIVE);
    setStatus("Choose a mode, then start.");
  }

  function removeEntry(id: string) {
    setHistory(deleteRangeCheckin(id));
  }

  const liveMidi = live.midi;
  const showResults = summary != null && recommendation != null;

  return (
    <section className="range-screen" aria-labelledby="range-heading">
      <div className="play-bar">
        <button type="button" className="text" onClick={onExit}>
          Leave
        </button>
        <h1 id="range-heading">Voice range</h1>
      </div>

      <div className="range-tabs" role="tablist" aria-label="Voice range views">
        <button
          type="button"
          role="tab"
          aria-selected={panel === "detect"}
          className={panel === "detect" ? "toggle" : "ghost"}
          onClick={() => setPanel("detect")}
        >
          Detect range
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={panel === "history"}
          className={panel === "history" ? "toggle" : "ghost"}
          onClick={() => setPanel("history")}
        >
          History
        </button>
      </div>

      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}

      {demo ? (
        <p className="banner">Demo voice. This pitch line is simulated, so you can try the detector without a microphone.</p>
      ) : null}

      {panel === "history" ? (
        <HistoryPanel history={history} onDelete={removeEntry} />
      ) : (
        <>
          <p>
            Find the lowest and highest notes that still feel comfortable. This is a practice suggestion, not a
            formal voice classification.
          </p>

          <div className="range-modes" role="radiogroup" aria-label="Detection mode">
            <button
              type="button"
              role="radio"
              aria-checked={mode === "guided"}
              className="part"
              disabled={running}
              onClick={() => chooseMode("guided")}
            >
              <span className="part-name">Guided</span>
              <span className="part-role">Two steps: lowest note, then highest note. Hold each one steady for about a second.</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={mode === "sweep"}
              className="part"
              disabled={running}
              onClick={() => chooseMode("sweep")}
            >
              <span className="part-name">Free sweep</span>
              <span className="part-role">Sing freely. Amplifix keeps the lowest and highest notes that stay stable.</span>
            </button>
          </div>

          {demo ? (
            <label className="slider-field">
              Demo voice
              <select
                value={demoVoiceId}
                disabled={running}
                onChange={(event) => setDemoVoiceId(event.target.value as VoiceTypeId)}
              >
                {DEMO_RANGE_VOICES.map((voice: DemoRangeVoice) => (
                  <option key={voice.id} value={voice.id}>
                    {voice.label} ({spellMidi(voice.lowestMidi)}–{spellMidi(voice.highestMidi)})
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <div className="tuner-readout">
            <p className="note-kicker">
              {showResults
                ? "Check complete"
                : mode === "guided"
                  ? guidedStep === "lowest"
                    ? "Step 1 · Lowest note"
                    : "Step 2 · Highest note"
                  : "Free sweep"}
            </p>
            {showResults && summary ? (
              <>
                <p className="note-name">
                  {summary.lowestName}–{summary.highestName}
                </p>
                <p className="quiet">
                  {formatHz(summary.lowestHz)} to {formatHz(summary.highestHz)} · {summary.voiceLabel}
                </p>
              </>
            ) : (
              <>
                <p className="note-name">{live.name ?? "—"}</p>
                <p className="quiet">{live.frequency != null ? formatHz(live.frequency) : "No stable pitch yet"}</p>
                <p className="quiet">Signal clarity {Math.round(live.clarity * 100)}%</p>
                <div className="clarity" aria-hidden="true">
                  <span style={{ width: `${Math.round(Math.min(1, live.clarity) * 100)}%` }} />
                </div>
                <p className="quiet">
                  {candidateMidi != null ? `Tracking ${spellMidi(candidateMidi)}` : "Waiting for a steady note"}
                </p>
                <div
                  className="meter hold-meter"
                  role="meter"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(holdProgress * 100)}
                  aria-label="Hold progress"
                >
                  <span style={{ width: `${Math.round(holdProgress * 100)}%` }} />
                </div>
                <p className="legend">
                  A note locks after it stays steady for about {HOLD_LOCK_MS / 1000} seconds. Brief pitch jumps and octave blips are ignored.
                </p>
              </>
            )}
            <RangeBar
              lowestMidi={lowestMidi}
              highestMidi={highestMidi}
              liveMidi={liveMidi}
              voiceType={summary?.voiceType ?? null}
            />
            <div className="range-ends">
              <p>
                Lowest: <strong>{lowestMidi == null ? "—" : spellMidi(lowestMidi)}</strong>
                {lowestMidi != null ? ` · ${formatHz(midiToFreq(lowestMidi))}` : ""}
              </p>
              <p>
                Highest: <strong>{highestMidi == null ? "—" : spellMidi(highestMidi)}</strong>
                {highestMidi != null ? ` · ${formatHz(midiToFreq(highestMidi))}` : ""}
              </p>
            </div>
          </div>

          <p className="hint" aria-live="polite">
            {status}
          </p>

          <div className="actions">
            {running ? (
              <>
                {mode === "sweep" ? (
                  <button
                    type="button"
                    className="primary"
                    onClick={finishSweep}
                    disabled={lowestMidi == null || highestMidi == null}
                  >
                    Finish sweep
                  </button>
                ) : null}
                <button type="button" className="ghost" onClick={stopCheck}>
                  Stop
                </button>
              </>
            ) : (
              <button type="button" className="primary" onClick={startCheck}>
                {showResults ? "Check again" : demo ? "Start demo voice" : "Start range check"}
              </button>
            )}
          </div>

          {showResults && summary && recommendation ? (
            <ResultsPanel summary={summary} recommendation={recommendation} demo={demo} />
          ) : null}
        </>
      )}
    </section>
  );
}

function ResultsPanel({
  summary,
  recommendation,
  demo,
}: {
  summary: RangeSummary;
  recommendation: RangeRecommendation;
  demo: boolean;
}) {
  return (
    <section className="range-results" aria-labelledby="range-results-heading">
      <p className="kicker">{demo ? "Demo result" : "Your comfortable range"}</p>
      <h2 id="range-results-heading">{summary.voiceLabel}</h2>
      <p>
        {summary.lowestName} to {summary.highestName} · {formatHz(summary.lowestHz)} to {formatHz(summary.highestHz)} ·{" "}
        {formatSemitones(summary.semitones)} · {formatOctaves(summary.octaves)}
      </p>
      <RangeBar lowestMidi={summary.lowestMidi} highestMidi={summary.highestMidi} voiceType={summary.voiceType} />
      <p className="quiet">
        Typical {summary.voiceLabel} band: {voiceBand(summary.voiceType).rangeLabel}. The highlighted keys are the
        detected range.
      </p>

      <h2>Song part recommendation</h2>
      <p>{recommendation.summary}</p>
      <ul className="range-song-list">
        {recommendation.songs.map((song) => (
          <li key={song.songId}>
            <strong>
              {song.songTitle}: {song.best.partLabel}
            </strong>
            <span className="quiet">
              {" "}
              {song.best.lowestName}–{song.best.highestName} · {Math.round(song.best.coverage * 100)}% of notes inside
              your range
            </span>
            {song.best.outsideNotes.length > 0 ? (
              <p className="quiet">Outside: {song.best.outsideNotes.join(", ")}</p>
            ) : null}
            {song.best.nearNotes.length > 0 ? (
              <p className="quiet">Near the edge: {song.best.nearNotes.join(", ")}</p>
            ) : null}
            {song.best.edgeNotes.length > 0 ? (
              <p className="quiet">On the edge of your range: {song.best.edgeNotes.join(", ")}</p>
            ) : null}
            {song.best.outsideNotes.length === 0 && song.best.nearNotes.length === 0 && song.best.edgeNotes.length === 0 ? (
              <p className="quiet">Every written note sits comfortably inside the detected range.</p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function HistoryPanel({ history, onDelete }: { history: RangeCheckin[]; onDelete: (id: string) => void }) {
  if (history.length === 0) {
    return (
      <section className="range-history" aria-labelledby="history-heading">
        <h2 id="history-heading">Range history</h2>
        <p>No range checks saved yet. Finish a guided check or a free sweep to track growth over time.</p>
      </section>
    );
  }

  return (
    <section className="range-history" aria-labelledby="history-heading">
      <h2 id="history-heading">Range history</h2>
      <p>Saved on this device. Delete a check-in if you want to drop it from the list.</p>
      <ol className="history-list">
        {history.map((entry) => (
          <li key={entry.id} className="history-card">
            <div className="history-card-head">
              <div>
                <p className="kicker">{formatCheckinDate(entry.at)}</p>
                <p className="song-title">{entry.voiceLabel}</p>
                <p>
                  {checkinSpanLabel(entry)} · {checkinHzLabel(entry)}
                </p>
                <p className="quiet">
                  {formatSemitones(entry.semitones)} · {formatOctaves(entry.octaves)} · {modeLabel(entry.mode)}
                </p>
              </div>
              <button type="button" className="ghost" onClick={() => onDelete(entry.id)}>
                Delete
              </button>
            </div>
            <RangeBar lowestMidi={entry.lowestMidi} highestMidi={entry.highestMidi} voiceType={entry.voiceType} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function modeLabel(mode: RangeMode): string {
  if (mode === "demo") return "Demo voice";
  if (mode === "sweep") return "Free sweep";
  return "Guided check";
}

