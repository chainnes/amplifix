import { useState } from "react";
import { loadGoogleApiKey, loadGoogleClientId, saveGoogleApiKey, saveGoogleClientId } from "../lib/mixerStorage.ts";

type Props = {
  open: boolean;
  onClose: () => void;
  onSaved: (clientId: string) => void;
};

export function DriveSettings({ open, onClose, onSaved }: Props) {
  const [clientId, setClientId] = useState(() => loadGoogleClientId());
  const [apiKey, setApiKey] = useState(() => loadGoogleApiKey());
  if (!open) return null;

  const origin = typeof window !== "undefined" ? window.location.origin : "https://amplifix.pages.dev";

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drive-settings-heading"
        onClick={(event) => event.stopPropagation()}
      >
        <p className="kicker">Google Drive</p>
        <h2 id="drive-settings-heading">Drive settings</h2>
        <p>
          Amplifix reads stems in this browser with Google Identity Services. Nothing is uploaded to an Amplifix
          server. Paste a Web client ID from Google Cloud, or set <code>VITE_GOOGLE_CLIENT_ID</code> at build time.
        </p>
        <label className="slider-field">
          OAuth Client ID
          <input
            type="text"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            placeholder="123.apps.googleusercontent.com"
            autoComplete="off"
          />
        </label>
        <label className="slider-field">
          API key (optional)
          <input
            type="text"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder="Not required for the built-in folder browser"
            autoComplete="off"
          />
        </label>
        <ol className="setup-steps">
          <li>Open Google Cloud Console and create or pick a project.</li>
          <li>Enable the Google Drive API.</li>
          <li>Create an OAuth client ID of type Web application.</li>
          <li>
            Add this site as an authorized JavaScript origin: <code>{origin}</code>
          </li>
          <li>
            Add the scope <code>https://www.googleapis.com/auth/drive.readonly</code> on the consent screen.
          </li>
          <li>Paste the Client ID here and save. Then sign in and open a song folder.</li>
        </ol>
        <p className="hint">
          Shared folders such as Amplify_Google Drive → Repertoire appear under Shared with me after you sign in
          with the Google account that can see them.
        </p>
        <div className="actions">
          <button
            type="button"
            className="primary"
            onClick={() => {
              saveGoogleClientId(clientId);
              saveGoogleApiKey(apiKey);
              onSaved(clientId.trim());
              onClose();
            }}
          >
            Save settings
          </button>
          <button type="button" className="ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
