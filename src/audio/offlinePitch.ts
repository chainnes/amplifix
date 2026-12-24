import { extractContourFromPcm, mixToMono, type PitchContour } from "../lib/contour.ts";

const cache = new Map<string, PitchContour>();

export function contourCacheKey(songId: string, stemId: string): string {
  return `${songId}::${stemId}`;
}

export function getCachedContour(songId: string, stemId: string): PitchContour | null {
  return cache.get(contourCacheKey(songId, stemId)) ?? null;
}

export function clearContourCache(songId?: string) {
  if (!songId) {
    cache.clear();
    return;
  }
  for (const key of cache.keys()) {
    if (key.startsWith(`${songId}::`)) cache.delete(key);
  }
}

export function extractContourFromBuffer(buffer: AudioBuffer): PitchContour {
  const channels: Float32Array[] = [];
  for (let i = 0; i < buffer.numberOfChannels; i += 1) {
    channels.push(buffer.getChannelData(i));
  }
  const mono = mixToMono(channels);
  return extractContourFromPcm(mono, buffer.sampleRate, buffer.duration);
}

export async function analyzeStemContour(
  songId: string,
  stemId: string,
  buffer: AudioBuffer,
): Promise<PitchContour> {
  const cached = getCachedContour(songId, stemId);
  if (cached) return cached;
  await new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
  const contour = extractContourFromBuffer(buffer);
  cache.set(contourCacheKey(songId, stemId), contour);
  return contour;
}
