import { useState } from "react";
import { activeLyricIndex, type LyricLine } from "../lib/lrc.ts";

type Props = {
  lines: LyricLine[];
  songTime: number;
  tapMode: boolean;
  tapIndex: number;
  onPaste: (text: string) => void;
  onToggleTap: () => void;
  onTap: () => void;
  onExport: () => void;
};

export function LyricsPanel({
  lines,
  songTime,
  tapMode,
  tapIndex,
  onPaste,
  onToggleTap,
  onTap,
  onExport,
}: Props) {
  const active = tapMode ? tapIndex : activeLyricIndex(lines, songTime);
  const [draft, setDraft] = useState("");

  return (
    <section className="lyrics-panel" aria-labelledby="lyrics-heading">
      <div className="lyrics-head">
        <h2 id="lyrics-heading">Lyrics</h2>
        <div className="lyrics-actions">
          <button type="button" className="toggle" aria-pressed={tapMode} onClick={onToggleTap}>
            {tapMode ? "Tap-to-sync on" : "Tap-to-sync"}
          </button>
          <button type="button" className="ghost" onClick={onExport} disabled={lines.length === 0}>
            Export .lrc
          </button>
        </div>
      </div>
      {lines.length === 0 ? (
        <p className="hint">Load an .lrc or .txt file, or paste lyrics below. Then use Tap-to-sync while the song plays.</p>
      ) : (
        <ol className="lyric-lines">
          {lines.map((line, index) => {
            const state = index === active ? "active" : index < active ? "past" : "upcoming";
            return (
              <li key={`${line.text}-${index}`} className={`lyric-line ${state}`}>
                {line.text}
              </li>
            );
          })}
        </ol>
      )}
      {tapMode ? (
        <div className="actions">
          <button type="button" className="primary" onClick={onTap}>
            Tap line {Math.min(tapIndex + 1, Math.max(lines.length, 1))}
          </button>
          <p className="hint">Press Space, or tap the button, when each line starts.</p>
        </div>
      ) : null}
      <label className="slider-field">
        Paste lyrics
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={4}
          placeholder="Paste plain lines or LRC timestamps"
        />
      </label>
      <button type="button" className="ghost" onClick={() => onPaste(draft)}>
        Use pasted lyrics
      </button>
    </section>
  );
}
