import { useEffect, useRef, useState, type ReactNode } from "react";
import { stopTracks } from "./audio/mic.ts";
import type { RunResult } from "./audio/session.ts";
import { HomeScreen } from "./components/HomeScreen.tsx";
import { Mark } from "./components/Mark.tsx";
import { MicGate } from "./components/MicGate.tsx";
import { PlayScreen } from "./components/PlayScreen.tsx";
import { RangeScreen } from "./components/RangeScreen.tsx";
import { ResultsScreen } from "./components/ResultsScreen.tsx";
import { StemMixerScreen } from "./components/StemMixerScreen.tsx";
import { TunerScreen } from "./components/TunerScreen.tsx";
import { getSong } from "./data/songs.ts";
import { loadFlag, loadLatencyPreference, loadPart, saveFlag, saveLatency, savePart } from "./lib/storage.ts";
import type { PartId, SessionMode } from "./types.ts";

type Route =
  | { name: "home" }
  | { name: "gate"; dest: "play"; songId: string }
  | { name: "gate"; dest: "tuner" }
  | { name: "gate"; dest: "range" }
  | { name: "play"; songId: string; mode: SessionMode; attempt: number; stream: MediaStream | null }
  | { name: "results"; result: RunResult }
  | { name: "tuner"; attempt: number; stream: MediaStream }
  | { name: "range"; attempt: number; stream: MediaStream | null; demo: boolean }
  | { name: "mixer" };

function streamOf(route: Route): MediaStream | null {
  if (route.name === "play" || route.name === "tuner" || route.name === "range") return route.stream;
  return null;
}

export default function App() {
  const [route, setRoute] = useState<Route>({ name: "home" });
  const [part, setPart] = useState<PartId>(() => loadPart());
  const [latency, setLatency] = useState(() => loadLatencyPreference());
  const [estimate, setEstimate] = useState<number | null>(null);
  const [guide, setGuide] = useState(() => loadFlag("guide", true));
  const [harmony, setHarmony] = useState(() => loadFlag("harmony", true));
  const routeRef = useRef(route);
  useEffect(() => {
    routeRef.current = route;
  }, [route]);

  useEffect(() => {
    savePart(part);
  }, [part]);

  useEffect(() => {
    saveFlag("guide", guide);
  }, [guide]);

  useEffect(() => {
    saveFlag("harmony", harmony);
  }, [harmony]);

  useEffect(() => {
    saveLatency(latency.ms, latency.custom);
  }, [latency]);

  useEffect(() => {
    const titles: Record<Route["name"], string> = {
      home: "Amplifix — Note Checker",
      gate: "Microphone — Amplifix",
      play: "Practice — Amplifix",
      results: "Score — Amplifix",
      tuner: "Free tuner — Amplifix",
      range: "Voice range — Amplifix",
      mixer: "Stem mixer — Amplifix",
    };
    document.title = route.name === "play" ? `${getSong(route.songId).title} — Amplifix` : titles[route.name];
  }, [route]);

  function goHome() {
    stopTracks(streamOf(routeRef.current));
    setRoute({ name: "home" });
  }

  function begin(mode: SessionMode, stream: MediaStream | null) {
    const current = routeRef.current;
    if (current.name !== "gate") return;
    if (current.dest === "tuner") {
      if (!stream) return;
      setRoute({ name: "tuner", attempt: Date.now(), stream });
      return;
    }
    if (current.dest === "range") {
      setRoute({ name: "range", attempt: Date.now(), stream, demo: mode === "demo" || !stream });
      return;
    }
    setRoute({
      name: "play",
      songId: current.songId,
      mode,
      attempt: Date.now(),
      stream,
    });
  }

  let screen: ReactNode = null;
  if (route.name === "home") {
    screen = (
      <HomeScreen
        part={part}
        onPart={setPart}
        onStart={(songId) => setRoute({ name: "gate", dest: "play", songId })}
        onTuner={() => setRoute({ name: "gate", dest: "tuner" })}
        onRange={() => setRoute({ name: "gate", dest: "range" })}
        onMixer={() => setRoute({ name: "mixer" })}
      />
    );
  } else if (route.name === "gate") {
    screen = (
      <MicGate
        purpose={route.dest}
        songTitle={route.dest === "play" ? getSong(route.songId).title : undefined}
        onStart={begin}
        onBack={goHome}
      />
    );
  } else if (route.name === "play") {
    screen = (
      <PlayScreen
        key={route.attempt}
        song={getSong(route.songId)}
        partId={part}
        mode={route.mode}
        stream={route.stream}
        latencyMs={latency.ms}
        latencyCustom={latency.custom}
        estimatedMs={estimate}
        guide={guide}
        harmony={harmony}
        onLatency={(ms, custom) => setLatency({ ms, custom })}
        onEstimate={(ms) => {
          setEstimate(ms);
          setLatency((current) => (current.custom ? current : { ms, custom: false }));
        }}
        onGuide={setGuide}
        onHarmony={setHarmony}
        onExit={goHome}
        onFinish={(result) => {
          stopTracks(streamOf(routeRef.current));
          setRoute({ name: "results", result });
        }}
      />
    );
  } else if (route.name === "results") {
    const result = route.result;
    screen = (
      <ResultsScreen
        result={result}
        onAgain={() => setRoute({ name: "gate", dest: "play", songId: result.songId })}
        onHome={goHome}
        onTuner={() => setRoute({ name: "gate", dest: "tuner" })}
      />
    );
  } else if (route.name === "tuner") {
    screen = <TunerScreen key={route.attempt} stream={route.stream} onExit={goHome} />;
  } else if (route.name === "range") {
    screen = <RangeScreen key={route.attempt} stream={route.stream} demo={route.demo} onExit={goHome} />;
  } else if (route.name === "mixer") {
    screen = <StemMixerScreen onBack={goHome} />;
  }

  return (
    <div className="shell">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className="top">
        {route.name === "home" ? (
          <div className="brand">
            <Mark />
            <div>
              <p className="eyebrow">Note Checker</p>
              <h1>Amplifix</h1>
            </div>
          </div>
        ) : (
          <button type="button" className="brand" onClick={goHome}>
            <Mark />
            <span>Amplifix</span>
          </button>
        )}
        <p className="top-tag">Pitch practice for a cappella</p>
      </header>
      <main id="content">{screen}</main>
      <footer>
        <p>Pitch is measured on this device. Drive stems stay in this browser after download.</p>
      </footer>
    </div>
  );
}
