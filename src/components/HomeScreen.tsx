import { PARTS, PART_COLOR, partById } from "../data/parts.ts";
import { SONGS } from "../data/songs.ts";
import { songDurationSec } from "../data/timing.ts";
import { spellMidi } from "../lib/pitch.ts";
import type { PartId } from "../types.ts";
import { MiniRoll } from "./MiniRoll.tsx";

type Props = {
  part: PartId;
  onPart: (part: PartId) => void;
  onStart: (songId: string) => void;
  onTuner: () => void;
  onRange: () => void;
  onMixer: () => void;
};

export function HomeScreen({ part, onPart, onStart, onTuner, onRange, onMixer }: Props) {
  return (
    <div className="home">
      <p className="lede">
        Sing along a scrolling lane. Amplifix listens to your pitch and shows, in cents, whether you are in
        tune, flat, or sharp.
      </p>
      <ol className="steps">
        <li>Pick the part you sing.</li>
        <li>Choose a scale, an arpeggio, or Silent Night.</li>
        <li>Stay within 25 cents for in tune, 50 for close.</li>
      </ol>

      <section className="panel" aria-labelledby="part-heading">
        <h2 id="part-heading">Voice part</h2>
        <div role="radiogroup" aria-label="Voice part" className="parts">
          {PARTS.map((item, index) => {
            const selected = item.id === part;
            return (
              <button
                key={item.id}
                id={`part-${item.id}`}
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                className="part"
                data-part={item.id}
                onClick={() => onPart(item.id)}
                onKeyDown={(event) => {
                  if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(event.key)) return;
                  event.preventDefault();
                  const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
                  const next = PARTS[(index + delta + PARTS.length) % PARTS.length];
                  if (!next) return;
                  onPart(next.id);
                  document.getElementById(`part-${next.id}`)?.focus();
                }}
              >
                <span className="swatch" style={{ background: PART_COLOR[item.id] }} />
                <span className="part-name">{item.label}</span>
                <span className="part-role">{item.role}</span>
                <span className="part-range">{item.range}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel" aria-labelledby="exercise-heading">
        <h2 id="exercise-heading">Exercises for {partById(part).label}</h2>
        <div className="song-list">
          {SONGS.map((song) => {
            const first = song.parts[part][0];
            const start = first ? spellMidi(first.midi, song.accidentals[part]) : "—";
            const seconds = Math.round(songDurationSec(song));
            return (
              <button key={song.id} type="button" className="song" onClick={() => onStart(song.id)}>
                <span className="kicker">{song.kicker}</span>
                <span className="song-title">{song.title}</span>
                <span className="song-meta">
                  Starts on {start} · {seconds}s · {song.texture === "solo" ? "Your part only" : "Four parts"}
                </span>
                <span className="song-copy">{song.summary}</span>
                {song.credit ? <span className="song-credit">{song.credit}</span> : null}
                <MiniRoll notes={song.parts[part]} color={PART_COLOR[part]} />
                <span className="start">Start</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel" aria-labelledby="more-heading">
        <h2 id="more-heading">Also</h2>
        <div className="also-list">
          <button type="button" className="also" onClick={onTuner}>
            <span className="kicker">Tool</span>
            <span className="song-title">Free tuner</span>
            <span className="song-copy">Sing or play one note. See the nearest pitch and how many cents you are off.</span>
          </button>
          <button type="button" className="also" onClick={onRange}>
            <span className="kicker">Tool</span>
            <span className="song-title">Voice range</span>
            <span className="song-copy">
              Find your lowest and highest comfortable notes, see a voice-type suggestion, and match a song part.
            </span>
          </button>
          <button type="button" className="also" onClick={onMixer}>
            <span className="kicker">Practice</span>
            <span className="song-title">Stem mixer</span>
            <span className="song-copy">
              Load choir stems from Google Drive or this device, mix the parts, follow a scrolling pitch guide, and
              sing with synced lyrics.
            </span>
          </button>
        </div>
      </section>
    </div>
  );
}
