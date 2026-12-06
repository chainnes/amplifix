export async function openMicrophone(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Microphone API unavailable");
  }
  const audio = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  };
  try {
    return await navigator.mediaDevices.getUserMedia({ audio, video: false });
  } catch (error) {
    if (error instanceof DOMException && error.name === "OverconstrainedError") {
      return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    }
    throw error;
  }
}

export function stopTracks(stream: MediaStream | null) {
  if (!stream) return;
  for (const track of stream.getTracks()) track.stop();
}

export function micErrorMessage(error: unknown): string {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "The microphone needs a secure page. Open Amplifix on localhost or HTTPS.";
  }
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return "The browser blocked the microphone. Allow microphone access for this site, then try again. Nothing is recorded.";
    }
    if (error.name === "NotFoundError" || error.name === "OverconstrainedError") {
      return "No microphone was found. Plug one in, or preview scoring with the demo singer.";
    }
  }
  if (error instanceof Error && error.message === "Microphone API unavailable") {
    return "This browser has no microphone API. You can still listen or use the demo singer.";
  }
  return "The microphone could not be opened. You can still listen or use the demo singer.";
}
