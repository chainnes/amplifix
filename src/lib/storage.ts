import { clampLatencyMs } from "./latency.ts";
import type { PartId } from "../types.ts";

const KEYS = {
  part: "amplifix.part",
  latency: "amplifix.latencyMs",
  latencyCustom: "amplifix.latencyCustom",
  guide: "amplifix.guide",
  harmony: "amplifix.harmony",
} as const;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode and blocked storage should not break practice.
  }
}

export function loadPart(): PartId {
  const value = read(KEYS.part);
  if (value === "soprano" || value === "alto" || value === "tenor" || value === "bass") return value;
  return "soprano";
}

export function savePart(part: PartId) {
  write(KEYS.part, part);
}

export function loadLatencyPreference(): { ms: number; custom: boolean } {
  if (read(KEYS.latencyCustom) !== "1") return { ms: 80, custom: false };
  const parsed = Number(read(KEYS.latency));
  if (!Number.isFinite(parsed)) return { ms: 80, custom: false };
  return { ms: clampLatencyMs(parsed), custom: true };
}

export function saveLatency(ms: number, custom: boolean) {
  write(KEYS.latencyCustom, custom ? "1" : "0");
  if (custom) write(KEYS.latency, String(clampLatencyMs(ms)));
  else {
    try {
      localStorage.removeItem(KEYS.latency);
    } catch {
      // Ignore storage failures.
    }
  }
}

export function loadFlag(name: "guide" | "harmony", fallback: boolean): boolean {
  const value = read(KEYS[name]);
  if (value === "1") return true;
  if (value === "0") return false;
  return fallback;
}

export function saveFlag(name: "guide" | "harmony", value: boolean) {
  write(KEYS[name], value ? "1" : "0");
}
