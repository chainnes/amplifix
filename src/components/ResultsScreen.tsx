import { formatCents } from "../lib/pitch.ts";
import { judgmentLabel } from "../lib/scoring.ts";
import type { RunResult } from "../audio/session.ts";

type Props = {
  result: RunResult;
  onAgain: () => void;
  onHome: () => void;
  onTuner: () => void;
};

export function ResultsScreen({ result, onAgain, onHome, onTuner }: Props) {
  if (result.mode === "listen") {
    return (
      <section className="results" aria-labelledby="results-heading">
        <p className="kicker">
          {result.partLabel} · {result.songTitle}
        </p>
        <h1 id="results-heading">Listen-only run</h1>
        <p>The guide played through. Scoring stays off until a voice comes in through the microphone or the demo singer.</p>
        <div className="actions">
          <button type="button" className="primary" onClick={onAgain}>
            Sing for a score
          </button>
          <button type="button" className="ghost" onClick={onHome}>
            All exercises
          </button>
          <button type="button" className="ghost" onClick={onTuner}>
            Open the tuner
          </button>
        </div>
      </section>
    );
  }

  const allMissed = result.notes.length > 0 && result.counts.unheard === result.notes.length;
  const noNotes = result.notes.length === 0;

  return (
    <section className="results" aria-labelledby="results-heading">
      <p className="kicker">
        {result.partLabel} · {result.songTitle}
      </p>
      {result.mode === "demo" ? (
        <p className="banner">Demo singer. This score is a scripted preview, not your voice.</p>
      ) : null}
      <h1 id="results-heading">{noNotes ? "No notes scored" : `${result.percent}%`}</h1>
      {noNotes ? (
        <p>Let at least one note finish, then end the run. Notes you have not reached are left out, not marked wrong.</p>
      ) : (
        <>
          <p className="grade">{result.grade}</p>
          <p>
            Best streak: {result.bestCombo === 0 ? "none yet" : `${result.bestCombo} notes in tune or close`}.{" "}
            {result.counts.perfect} in tune · {result.counts.good} close · {result.counts.off} out of tune ·{" "}
            {result.counts.unheard} missed.
          </p>
          {result.early ? (
            <p>
              Ended early. {result.notes.length} of {result.totalNotes} notes were scored. The rest were left out.
            </p>
          ) : null}
          {allMissed ? (
            <p className="alert" role="status">
              No pitch came through. Move closer to the mic, sing a little louder, and use headphones so the guide
              tone is not what gets scored.
            </p>
          ) : null}
        </>
      )}

      {result.phrases.length > 0 ? (
        <section aria-labelledby="phrase-heading">
          <h2 id="phrase-heading">By phrase</h2>
          <ol className="phrases">
            {result.phrases.map((phrase) => (
              <li key={phrase.id}>
                <div className="phrase-head">
                  <span>{phrase.label}</span>
                  <span>{phrase.percent}%</span>
                </div>
                <div
                  className="meter"
                  role="meter"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={phrase.percent}
                  aria-label={`${phrase.label} score`}
                >
                  <span style={{ width: `${phrase.percent}%` }} />
                </div>
                <p className="quiet">
                  {phrase.perfect} in tune · {phrase.good} close · {phrase.off} out · {phrase.unheard} missed
                </p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <div className="leans">
        <LeanList title="Often flat" empty="No note was repeatedly flat." leans={result.flat} />
        <LeanList title="Often sharp" empty="No note was repeatedly sharp." leans={result.sharp} />
      </div>

      {result.notes.length > 0 ? (
        <details className="every-note">
          <summary>Every note</summary>
          <table className="note-table">
          <thead>
            <tr>
              <th scope="col">Phrase</th>
              <th scope="col">Note</th>
              <th scope="col">Result</th>
              <th scope="col">Cents</th>
            </tr>
          </thead>
          <tbody>
            {result.notes.map((note) => (
              <tr key={note.id}>
                <td>{note.phraseLabel}</td>
                <td>{note.name}</td>
                <td>{judgmentLabel(note.judgment)}</td>
                <td>{note.cents == null ? "—" : formatCents(note.cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </details>
      ) : null}

      <div className="actions">
        <button type="button" className="primary" onClick={onAgain}>
          Sing again
        </button>
        <button type="button" className="ghost" onClick={onHome}>
          All exercises
        </button>
        <button type="button" className="ghost" onClick={onTuner}>
          Open the tuner
        </button>
      </div>
    </section>
  );
}

function LeanList({
  title,
  empty,
  leans,
}: {
  title: string;
  empty: string;
  leans: RunResult["flat"];
}) {
  return (
    <section>
      <h2>{title}</h2>
      {leans.length === 0 ? (
        <p>{empty}</p>
      ) : (
        <ul>
          {leans.map((lean) => (
            <li key={lean.name}>
              {lean.name} · {lean.count} {lean.count === 1 ? "time" : "times"} · average {formatCents(lean.averageCents)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
