let shared: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  if (!shared || shared.state === "closed") {
    shared = new AudioContext();
  }
  return shared;
}

export async function resumeAudio(): Promise<AudioContext> {
  const ctx = getAudioContext();
  if (ctx.state === "suspended") await ctx.resume();
  return ctx;
}
