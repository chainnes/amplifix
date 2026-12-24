import { useRef, useState } from "react";
import { karaokeLyricWindow, type LyricLine } from "../lib/lrc.ts";

type Props = {
  lines: LyricLine[];
  songTime: number;
  tapMode: boolean;
  tapIndex: number;
  onPaste: (text: string) => void;
  onUpload: (text: string) => void;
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
  onUpload,
  onToggleTap,
  onTap,
  onExport,
}: Props) {
  const window = karaokeLyricWindow(lines, songTime);
  const activeIndex = tapMode ? tapIndex : window.activeIndex;
  const previous = tapMode ? (lines[tapIndex - 1] ?? null) : window.previous;
  const active = tapMode ? (lines[tapIndex] ?? null) : window.active;
  const next = tapMode ? (lines[tapIndex + 1] ?? null) : window.next;
  const [draft, setDraft] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const empty = lines.length === 0;
  const showEditor = editorOpen;

  async function readLyricFile(file: File | undefined) {
    if (!file) return;
    onUpload(await file.text());
    setEditorOpen(false);
  }

  return (
    <section className="karaoke-stage" aria-labelledby="lyrics-heading">
      <div className="karaoke-head">
        <h2 id="lyrics-heading">Lyrics</h2>
        <div className="lyrics-actions">
          <button type="button" className="toggle" aria-pressed={tapMode} onClick={onToggleTap} disabled={empty}>
            {tapMode ? "Tap-to-sync on" : "Tap-to-sync"}
          </button>
          <button type="button" className="ghost" onClick={() => setEditorOpen((value) => !value)}>
            {showEditor ? "Hide editor" : empty ? "Add lyrics" : "Edit lyrics"}
          </button>
          <button type="button" className="ghost" onClick={onExport} disabled={empty}>
            Export .lrc
          </button>
        </div>
      </div>

      {empty ? (
        <div className="karaoke-empty">
          <p className="karaoke-active">No lyrics yet — Paste lyrics, upload .lrc, or Tap-to-Sync</p>
          <div className="actions">
            <button type="button" className="primary" onClick={() => setEditorOpen(true)}>
              Paste lyrics
            </button>
            <button type="button" className="ghost" onClick={() => fileRef.current?.click()}>
              Upload .lrc
            </button>
            <button type="button" className="ghost" onClick={onToggleTap} disabled>
              Tap-to-Sync
            </button>
          </div>
        </div>
      ) : (
        <div className="karaoke-lines" aria-live="polite">
          <p className="karaoke-prev">{previous?.text ?? " "}</p>
          <p className="karaoke-active">{active?.text ?? lines[0]?.text}</p>
          <p className="karaoke-next">{next?.text ?? " "}</p>
          <p className="sr-only">
            Line {Math.max(activeIndex, 0) + 1} of {lines.length}
          </p>
        </div>
      )}

      {tapMode && !empty ? (
        <div className="karaoke-tap">
          <button type="button" className="primary" onClick={onTap}>
            Tap line {Math.min(tapIndex + 1, lines.length)}
          </button>
          <p className="hint">Press Space, or tap the button, when each line starts.</p>
        </div>
      ) : null}

      {showEditor ? (
        <div className="karaoke-editor">
          <label className="slider-field">
            Paste lyrics
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              rows={3}
              placeholder="Paste plain lines or LRC timestamps"
            />
          </label>
          <div className="actions">
            <button
              type="button"
              className="primary"
              onClick={() => {
                onPaste(draft);
                setEditorOpen(false);
              }}
            >
              Use pasted lyrics
            </button>
            <button type="button" className="ghost" onClick={() => fileRef.current?.click()}>
              Upload .lrc or .txt
            </button>
          </div>
        </div>
      ) : null}

      <input
        ref={fileRef}
        className="sr-only"
        type="file"
        accept=".lrc,.txt,text/plain"
        onChange={(event) => {
          void readLyricFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </section>
  );
}
