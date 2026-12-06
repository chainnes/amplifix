import type { NoteEvent } from "../types.ts";

export function MiniRoll({ notes, color }: { notes: NoteEvent[]; color: string }) {
  const slice = notes.slice(0, 16);
  if (slice.length === 0) return null;
  const min = Math.min(...slice.map((note) => note.midi));
  const max = Math.max(...slice.map((note) => note.midi));
  const span = Math.max(1, max - min);
  const end = Math.max(...slice.map((note) => note.startBeat + note.durationBeats), 1);
  return (
    <svg className="mini" viewBox="0 0 180 46" aria-hidden="true">
      {slice.map((note, index) => {
        const x = (note.startBeat / end) * 180;
        const width = Math.max(2.5, (note.durationBeats / end) * 180 - 2);
        const y = ((max - note.midi) / span) * 30 + 6;
        return <rect key={`${note.startBeat}-${index}`} x={x} y={y} width={width} height={7} rx="2" fill={color} />;
      })}
    </svg>
  );
}
