import { useRef, useState } from "react";
import { karaokeLyricWindow, type LyricLine } from "../lib/lrc.ts";
import type { LrcLibHit } from "../lib/lrclib.ts";

type Props = {
  lines: LyricLine[];
  songTime: number;
  tapMode: boolean;
  tapIndex: number;
  sourceLabel: string | null;
  loading: boolean;
  offsetSec: number;
  searchQuery: string;
  matches: LrcLibHit[];
  searching: boolean;
  onPaste: (text: string) => void;
  onUpload: (text: string) => void;
  onToggleTap: () => void;
  onTap: () => void;
  onExport: () => void;
  onOffset: (next: number) => void;
  onSearchQuery: (value: string) => void;
  onSearch: () => void;
  onPickMatch: (hit: LrcLibHit) => void;
};

export function LyricsPanel({
  lines,
  songTime,
  tapMode,
  tapIndex,
  sourceLabel,
  loading,
  offsetSec,
  searchQuery,
  matches,
  searching,
  onPaste,
  onUpload,
  onToggleTap,
  onTap,
  onExport,
  onOffset,
  onSearchQuery,
  onSearch,
  onPickMatch,
}: Props) {
  const window = karaokeLyricWindow(lines, songTime - offsetSec);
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
        <div>
          <h2 id="lyrics-heading">Lyrics</h2>
          {sourceLabel ? <p className="lyric-badge">{sourceLabel}</p> : null}
        </div>
        <div className="lyrics-actions">
          <button type="button" className="toggle" aria-pressed={tapMode} onClick={onToggleTap} disabled={empty}>
            {tapMode ? "Tap-to-sync on" : "Tap-to-sync"}
          </button>
          <button type="button" className="ghost" onClick={() => setEditorOpen((value) => !value)}>
            {showEditor ? "Hide finder" : "Find lyrics"}
          </button>
          <button type="button" className="ghost" onClick={onExport} disabled={empty}>
            Export .lrc
          </button>
        </div>
      </div>

      {loading ? <p className="banner">Looking up synced lyrics…</p> : null}

      {empty && !loading ? (
        <div className="karaoke-empty">
          <p className="karaoke-active">No lyrics yet — Paste lyrics, upload .lrc, or Tap-to-Sync</p>
          <div className="actions">
            <button type="button" className="primary" onClick={() => setEditorOpen(true)}>
              Find or paste lyrics
            </button>
            <button type="button" className="ghost" onClick={() => fileRef.current?.click()}>
              Upload .lrc
            </button>
          </div>
        </div>
      ) : null}

      {!empty ? (
        <div className="karaoke-lines" aria-live="polite">
          <p className="karaoke-prev">{previous?.text ?? " "}</p>
          <p className="karaoke-active">{active?.text ?? lines[0]?.text}</p>
          <p className="karaoke-next">{next?.text ?? " "}</p>
          <p className="sr-only">
            Line {Math.max(activeIndex, 0) + 1} of {lines.length}
          </p>
        </div>
      ) : null}

      {!empty ? (
        <div className="lyric-offset" role="group" aria-label="Lyrics offset">
          <button type="button" className="ghost" onClick={() => onOffset(offsetSec - 0.5)}>
            −0.5s
          </button>
          <span>{offsetSec === 0 ? "Offset 0.0s" : `Offset ${offsetSec > 0 ? "+" : ""}${offsetSec.toFixed(1)}s`}</span>
          <button type="button" className="ghost" onClick={() => onOffset(offsetSec + 0.5)}>
            +0.5s
          </button>
        </div>
      ) : null}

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
            Search LRCLIB
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => onSearchQuery(event.target.value)}
              placeholder="Song or artist name"
            />
          </label>
          <div className="actions">
            <button type="button" className="primary" onClick={onSearch} disabled={searching || !searchQuery.trim()}>
              {searching ? "Searching…" : "Search"}
            </button>
          </div>
          {matches.length > 0 ? (
            <ul className="lyric-matches">
              {matches.slice(0, 8).map((hit) => (
                <li key={hit.id}>
                  <button type="button" className="drive-item" onClick={() => onPickMatch(hit)}>
                    <span className="kicker">{hit.syncedLyrics ? "Synced" : "Plain"}</span>
                    <span>
                      {hit.trackName} — {hit.artistName}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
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
