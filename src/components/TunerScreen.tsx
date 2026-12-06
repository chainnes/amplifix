import { useEffect, useRef, useState } from "react";
import { getAudioContext } from "../audio/context.ts";
import { stopTracks } from "../audio/mic.ts";
import { PitchReader } from "../audio/pitchReader.ts";
import { TunerGauge } from "./Gauge.tsx";
import { formatCents, formatHz, leanWord, midiToFreq, nearestNote, readoutLabel } from "../lib/pitch.ts";

type Props = {
  stream: MediaStream;
  onExit: () => void;
};

type Readout = {
  name: string | null;
  cents: number | null;
  frequency: number | null;
  clarity: number;
};

export function TunerScreen({ stream, onExit }: Props) {
  const [readout, setReadout] = useState<Readout>({
    name: null,
    cents: null,
    frequency: null,
    clarity: 0,
  });
  const [droneNote, setDroneNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [spoken, setSpoken] = useState("Listening for a pitch");
  const midiRef = useRef<number | null>(null);
  const spokenRef = useRef("Listening for a pitch");
  const spokenAt = useRef(0);
  const drone = useRef<{ osc: OscillatorNode; gain: GainNode } | null>(null);

  useEffect(() => {
    let alive = true;
    let raf = 0;
    let reader: PitchReader;
    try {
      reader = new PitchReader(getAudioContext(), stream);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "The tuner could not start.";
      queueMicrotask(() => {
        if (alive) setError(message);
      });
      return;
    }
    let held: Readout | null = null;
    let heldUntil = 0;
    const loop = () => {
      if (!alive) return;
      const reading = reader.read();
      const now = performance.now() / 1000;
      if (reading.frequency != null) {
        const nearest = nearestNote(reading.frequency, "sharp");
        if (nearest) {
          held = {
            name: nearest.name,
            cents: nearest.cents,
            frequency: reading.frequency,
            clarity: reading.clarity,
          };
          midiRef.current = nearest.midi;
          heldUntil = now + 0.3;
        }
      } else if (now > heldUntil) {
        held = null;
        midiRef.current = null;
      }
      const next =
        held ?? {
          name: null,
          cents: null,
          frequency: null,
          clarity: reading.clarity,
        };
      setReadout(next);
      const rounded = next.cents == null ? null : Math.round(next.cents / 5) * 5;
      const sentence = next.name
        ? `${next.name}, ${rounded == null ? "listening" : `${formatCents(rounded)}, ${leanWord(rounded)}`}`
        : "Listening for a pitch";
      const stamp = performance.now();
      if (sentence !== spokenRef.current && stamp - spokenAt.current > 800) {
        spokenRef.current = sentence;
        spokenAt.current = stamp;
        setSpoken(sentence);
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
      reader.close();
      stopDrone();
    };
  }, [stream]);

  function stopDrone() {
    const current = drone.current;
    if (!current) return;
    const ctx = getAudioContext();
    const now = ctx.currentTime;
    current.gain.gain.cancelScheduledValues(now);
    current.gain.gain.setTargetAtTime(0.0001, now, 0.02);
    current.osc.stop(now + 0.06);
    drone.current = null;
    setDroneNote(null);
  }

  function toggleDrone() {
    if (drone.current) {
      stopDrone();
      return;
    }
    const midi = midiRef.current;
    const name = readout.name;
    if (midi == null || !name) return;
    const ctx = getAudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = midiToFreq(midi);
    gain.gain.value = 0.12;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    drone.current = { osc, gain };
    setDroneNote(name);
  }

  const lean = leanWord(readout.cents);

  return (
    <section className="tuner" aria-labelledby="tuner-heading">
      <div className="play-bar">
        <button type="button" className="text" onClick={onExit}>
          Leave
        </button>
        <h1 id="tuner-heading">Free tuner</h1>
      </div>
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
      <p>Sing or play one note. Works for a voice and for a single-note instrument, from about E2 up to G6.</p>
      <div className="tuner-readout">
        <p className="note-kicker">Nearest note</p>
        <p className="note-name">{readout.name ?? "—"}</p>
        <p className={`cents lean-${lean.replace(" ", "-")}`}>{readout.cents == null ? "—" : formatCents(readout.cents)}</p>
        <p className="lean">{readout.name ? readoutLabel(readout.cents) : "Listening"}</p>
        <p className="quiet">{readout.frequency != null ? formatHz(readout.frequency) : "No stable pitch yet"}</p>
        <TunerGauge cents={readout.cents} />
        <p className="legend">0 is the center of the note. Flat means you are low. Sharp means you are high.</p>
        <div className="clarity" aria-hidden="true">
          <span style={{ width: `${Math.round(Math.min(1, readout.clarity) * 100)}%` }} />
        </div>
        <p className="quiet">Signal clarity {Math.round(readout.clarity * 100)}%</p>
      </div>
      <div className="actions">
        <button type="button" className="primary" aria-pressed={droneNote != null} onClick={toggleDrone} disabled={!readout.name && !droneNote}>
          {droneNote ? `Stop ${droneNote}` : "Sound this note"}
        </button>
      </div>
      <p className="hint">
        The reference is the equal-tempered center of the note on screen, locked when you press the button. Use
        headphones if you keep singing while it plays.
      </p>
      <p className="sr-only" aria-live="polite">
        {spoken}
      </p>
    </section>
  );
}
