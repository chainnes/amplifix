import { spellMidi } from "../lib/pitch.ts";
import { isBlackKey, midiOnPiano, PIANO_HIGH_MIDI, PIANO_LOW_MIDI, VOICE_BANDS, type VoiceTypeId } from "../lib/range.ts";

type Props = {
  lowestMidi: number | null;
  highestMidi: number | null;
  liveMidi?: number | null;
  voiceType?: VoiceTypeId | null;
};

export function RangeBar({ lowestMidi, highestMidi, liveMidi = null, voiceType = null }: Props) {
  const keys = [];
  for (let midi = PIANO_LOW_MIDI; midi <= PIANO_HIGH_MIDI; midi += 1) {
    keys.push(midi);
  }
  const low = lowestMidi == null ? null : midiOnPiano(lowestMidi);
  const high = highestMidi == null ? null : midiOnPiano(highestMidi);
  const live = liveMidi == null ? null : midiOnPiano(liveMidi);
  const band = voiceType ? VOICE_BANDS.find((item) => item.id === voiceType) : null;
  const label =
    low != null && high != null
      ? `Detected range from ${spellMidi(low)} to ${spellMidi(high)}`
      : "Piano range bar, no notes locked yet";

  return (
    <div className="range-bar-wrap">
      <div className="range-bar" role="img" aria-label={label}>
        {keys.map((midi) => {
          const inRange = low != null && high != null && midi >= low && midi <= high;
          const edge = midi === low || midi === high;
          const inBand = band != null && midi >= band.lowMidi && midi <= band.highMidi;
          return (
            <span
              key={midi}
              className={[
                "range-key",
                isBlackKey(midi) ? "black" : "white",
                inBand ? "in-band" : "",
                inRange ? "in-range" : "",
                edge ? "edge" : "",
                live === midi ? "live" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              title={spellMidi(midi)}
            />
          );
        })}
      </div>
      <div className="range-bar-labels">
        <span>{spellMidi(PIANO_LOW_MIDI)}</span>
        <span>C4</span>
        <span>{spellMidi(PIANO_HIGH_MIDI)}</span>
      </div>
    </div>
  );
}
