import { useEffect, useRef, useState } from "react";
import { formatClock } from "../data/timing.ts";
import { formatCents, formatHz, readoutLabel } from "../lib/pitch.ts";
import type { HudModel } from "../types.ts";
import { TunerGauge } from "./Gauge.tsx";

type Props = {
  hud: HudModel;
  modeLabel: string;
};

export function LiveHud({ hud, modeLabel }: Props) {
  const centLine = hud.cents == null ? "—" : formatCents(hud.cents);
  const score = hud.percent == null ? "—" : `${hud.percent}%`;
  const [spoken, setSpoken] = useState("Listening for a pitch.");
  const hudRef = useRef(hud);
  useEffect(() => {
    hudRef.current = hud;
  }, [hud]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const currentHud = hudRef.current;
      const rounded = currentHud.cents == null ? null : Math.round(currentHud.cents / 5) * 5;
      const centsText = rounded == null ? "No pitch yet." : `${formatCents(rounded)}, ${readoutLabel(rounded)}.`;
      const line = currentHud.targetName
        ? `Target ${currentHud.targetName}`
        : currentHud.heardName
          ? `Nearest ${currentHud.heardName}`
          : "Listening";
      const next = `${currentHud.paused ? "Paused. " : ""}${currentHud.countIn != null ? `Count-in ${currentHud.countIn}. ` : `${currentHud.phrase}. `}${line}. ${centsText}`;
      setSpoken((current) => (current === next ? current : next));
    }, 800);
    return () => window.clearInterval(id);
  }, []);

  return (
    <section className="hud" aria-label="Pitch and score">
      <div className="hud-top">
        <p className="phrase">{hud.countIn != null ? `Count-in ${hud.countIn}` : hud.phrase}</p>
        <p className="mode-label">{modeLabel}</p>
      </div>
      <div className="hud-main">
        <div>
          <p className="note-kicker">{hud.targetName ? "Target" : hud.heardName ? "Nearest" : "Pitch"}</p>
          <p className="note-name">{hud.targetName ?? hud.heardName ?? "—"}</p>
          {hud.targetName && hud.heardName && hud.heardName !== hud.targetName ? (
            <p className="heard">Heard {hud.heardName}</p>
          ) : (
            <p className="heard">
              {hud.frequency != null
                ? formatHz(hud.frequency)
                : modeLabel === "Listen only"
                  ? "Scoring is off"
                  : "Sing when the note arrives"}
            </p>
          )}
        </div>
        <div className="cent-block">
          <p className={`cents lean-${hud.lean.replace(" ", "-")}`}>{centLine}</p>
          <p className="lean">{readoutLabel(hud.cents)}</p>
        </div>
      </div>
      <TunerGauge cents={hud.cents} />
      <p className="legend">In tune is within 25 cents. Close is within 50, and still says flat or sharp.</p>
      <div className="score-row">
        <p>
          Score <strong>{score}</strong>
        </p>
        <p>
          Streak <strong>{hud.combo}</strong>
          <span className="quiet"> · best {hud.bestCombo}</span>
        </p>
        <p>
          {formatClock(hud.songTime)} <span className="quiet">/ {formatClock(hud.duration)}</span>
        </p>
      </div>
      <progress
        max={Math.max(hud.duration, 0.01)}
        value={Math.min(Math.max(hud.songTime, 0), hud.duration)}
        aria-label="Song progress"
      />
      <p className="sr-only" aria-live="polite">
        {spoken}
      </p>
    </section>
  );
}
