import type { PartId } from "../types.ts";

export const PART_IDS: readonly PartId[] = ["soprano", "alto", "tenor", "bass"];

export const PART_COLOR: Record<PartId, string> = {
  soprano: "#f0a0c0",
  alto: "#e6b15a",
  tenor: "#8fce9a",
  bass: "#8eb4e8",
};

export const PARTS: readonly {
  id: PartId;
  label: string;
  range: string;
  role: string;
}[] = [
  { id: "soprano", label: "Soprano", range: "C4–D5", role: "Top line" },
  { id: "alto", label: "Alto", range: "F3–B4", role: "Upper harmony" },
  { id: "tenor", label: "Tenor", range: "E3–G4", role: "Lower harmony" },
  { id: "bass", label: "Bass", range: "C3–C4", role: "Foundation" },
];

export function partById(id: PartId) {
  const part = PARTS.find((item) => item.id === id);
  if (!part) throw new Error(`Unknown part: ${id}`);
  return part;
}
