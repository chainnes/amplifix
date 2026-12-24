import { DRIVE_SCOPE } from "../lib/driveQuery.ts";

const GIS_SRC = "https://accounts.google.com/gsi/client";

let loading: Promise<void> | null = null;

export function loadGoogleIdentity(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("Google sign-in needs a browser."));
  if (window.google?.accounts.oauth2) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Google Identity Services failed to load.")));
      return;
    }
    const script = document.createElement("script");
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Google Identity Services failed to load."));
    document.head.appendChild(script);
  });
  return loading;
}

export async function requestDriveAccessToken(clientId: string): Promise<string> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new Error("Add a Google OAuth Client ID in Drive settings first.");
  }
  await loadGoogleIdentity();
  const oauth = window.google?.accounts.oauth2;
  if (!oauth) throw new Error("Google Identity Services is unavailable.");

  return new Promise((resolve, reject) => {
    const client = oauth.initTokenClient({
      client_id: trimmed,
      scope: DRIVE_SCOPE,
      callback: (response) => {
        if (response.error) {
          reject(new Error(response.error_description || response.error));
          return;
        }
        if (!response.access_token) {
          reject(new Error("Google did not return an access token."));
          return;
        }
        resolve(response.access_token);
      },
    });
    client.requestAccessToken({ prompt: "consent" });
  });
}
