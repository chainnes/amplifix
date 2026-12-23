import { useState } from "react";
import { micErrorMessage, openMicrophone } from "../audio/mic.ts";
import { resumeAudio } from "../audio/context.ts";
import type { SessionMode } from "../types.ts";

type Props = {
  purpose: "play" | "tuner" | "range";
  songTitle?: string;
  onStart: (mode: SessionMode, stream: MediaStream | null) => void;
  onBack: () => void;
};

export function MicGate({ purpose, songTitle, onStart, onBack }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const insecure = typeof window !== "undefined" && !window.isSecureContext;

  async function enableMic() {
    setBusy(true);
    setError(null);
    try {
      await resumeAudio();
      const stream = await openMicrophone();
      onStart("mic", stream);
    } catch (caught) {
      setError(micErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function withoutMic(mode: "demo" | "listen") {
    setBusy(true);
    setError(null);
    try {
      await resumeAudio();
      onStart(mode, null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Audio could not start.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="gate" aria-labelledby="mic-heading">
      <p className="kicker">{purpose === "tuner" ? "Free tuner" : purpose === "range" ? "Voice range" : songTitle}</p>
      <h1 id="mic-heading">Microphone</h1>
      <p>
        Amplifix measures pitch in this browser. The sound is not recorded, not saved, and not sent anywhere.
      </p>
      <p>Headphones help. If the guide tone leaks into the mic, the score hears the computer instead of you.</p>
      {insecure ? (
        <p className="alert" role="alert">
          This page is not a secure context, so the browser will refuse the microphone. Use localhost or HTTPS.
        </p>
      ) : null}
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
      <div className="actions">
        <button type="button" className="primary" onClick={() => void enableMic()} disabled={busy}>
          {busy ? "Asking the browser…" : "Use microphone"}
        </button>
        {purpose === "play" ? (
          <>
            <button type="button" className="ghost" onClick={() => void withoutMic("demo")} disabled={busy}>
              Preview with a demo singer
            </button>
            <button type="button" className="ghost" onClick={() => void withoutMic("listen")} disabled={busy}>
              Listen only
            </button>
          </>
        ) : null}
        {purpose === "range" ? (
          <button type="button" className="ghost" onClick={() => void withoutMic("demo")} disabled={busy}>
            Preview with a demo voice
          </button>
        ) : null}
        <button type="button" className="text" onClick={onBack} disabled={busy}>
          Back
        </button>
      </div>
      {purpose === "play" ? (
        <ul className="fine">
          <li>The demo singer draws a scripted pitch so you can see scoring without singing.</li>
          <li>Listen only plays the guide and the lane. It does not score you.</li>
        </ul>
      ) : purpose === "range" ? (
        <p className="hint">
          The demo voice sings a scripted lowest and highest note so you can try the range detector without a
          microphone. It is not your voice.
        </p>
      ) : (
        <p className="hint">The tuner needs a microphone. It does not play a backing track.</p>
      )}
    </section>
  );
}
