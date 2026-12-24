import { useEffect, useState } from "react";
import { downloadDriveFile, downloadDriveText, listDriveFolder, splitDriveSongFiles, type DriveItem } from "../drive/api.ts";
import { requestDriveAccessToken } from "../drive/gis.ts";
import type { DriveSpace } from "../lib/driveQuery.ts";
import { isDriveFolder } from "../lib/driveQuery.ts";

export type DriveSongLoad = {
  title: string;
  stems: { name: string; mimeType: string; data: ArrayBuffer }[];
  lyricsText: string | null;
  lyricsName: string | null;
};

type Crumb = { id: string | null; name: string };

type Props = {
  clientId: string;
  onNeedSettings: () => void;
  onLoad: (song: DriveSongLoad) => void;
};

export function DriveBrowser({ clientId, onNeedSettings, onLoad }: Props) {
  const [token, setToken] = useState<string | null>(null);
  const [space, setSpace] = useState<DriveSpace>("shared");
  const [crumbs, setCrumbs] = useState<Crumb[]>([{ id: null, name: "Shared with me" }]);
  const [items, setItems] = useState<DriveItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const folderId = crumbs[crumbs.length - 1]?.id ?? null;
  const split = splitDriveSongFiles(items);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setBusy(true);
      setError(null);
      void listDriveFolder(token, { space, folderId })
        .then((next) => {
          if (!cancelled) setItems(next);
        })
        .catch((caught: unknown) => {
          if (!cancelled) setError(caught instanceof Error ? caught.message : "Could not list that Drive folder.");
        })
        .finally(() => {
          if (!cancelled) setBusy(false);
        });
    });
    return () => {
      cancelled = true;
    };
  }, [token, space, folderId]);

  async function signIn() {
    if (!clientId) {
      onNeedSettings();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await requestDriveAccessToken(clientId);
      setToken(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Google sign-in did not finish.");
    } finally {
      setBusy(false);
    }
  }

  function switchSpace(next: DriveSpace) {
    setSpace(next);
    setCrumbs([{ id: null, name: next === "shared" ? "Shared with me" : "My Drive" }]);
  }

  async function loadCurrentFolder() {
    if (!token) return;
    if (split.stems.length === 0) {
      setError("This folder has no audio stems. Open a song folder that contains the voice-part files.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const stems = [];
      for (const stem of split.stems) {
        setStatus(`Downloading ${stem.name}…`);
        stems.push({
          name: stem.name,
          mimeType: stem.mimeType,
          data: await downloadDriveFile(token, stem.id),
        });
      }
      let lyricsText: string | null = null;
      let lyricsName: string | null = null;
      const lyricFile = split.lyrics[0];
      if (lyricFile) {
        setStatus(`Downloading ${lyricFile.name}…`);
        lyricsText = await downloadDriveText(token, lyricFile.id);
        lyricsName = lyricFile.name;
      }
      const title = crumbs[crumbs.length - 1]?.name ?? "Drive song";
      onLoad({ title, stems, lyricsText, lyricsName });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not download that song folder.");
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  return (
    <section className="drive-browser" aria-labelledby="drive-heading">
      <div className="drive-head">
        <div>
          <p className="kicker">Google Drive</p>
          <h2 id="drive-heading">Pick a song folder</h2>
        </div>
        <button type="button" className="ghost" onClick={onNeedSettings}>
          Drive settings
        </button>
      </div>
      {!token ? (
        <div className="actions">
          <button type="button" className="primary" onClick={() => void signIn()} disabled={busy}>
            {busy ? "Waiting for Google…" : "Sign in with Google"}
          </button>
          {!clientId ? (
            <p className="hint">Add a Client ID in Drive settings before signing in. The demo song still works without it.</p>
          ) : (
            <p className="hint">Read-only access. Amplifix lists folders and downloads the stems you pick.</p>
          )}
        </div>
      ) : (
        <>
          <div className="range-tabs">
            <button type="button" className="toggle" aria-pressed={space === "shared"} onClick={() => switchSpace("shared")}>
              Shared with me
            </button>
            <button type="button" className="toggle" aria-pressed={space === "my-drive"} onClick={() => switchSpace("my-drive")}>
              My Drive
            </button>
          </div>
          <nav className="crumbs" aria-label="Drive path">
            {crumbs.map((crumb, index) => (
              <button
                key={`${crumb.id ?? "root"}-${index}`}
                type="button"
                className="text"
                onClick={() => setCrumbs(crumbs.slice(0, index + 1))}
              >
                {crumb.name}
              </button>
            ))}
          </nav>
          {busy ? <p className="hint">{status ?? "Loading Drive…"}</p> : null}
          <ul className="drive-list">
            {split.folders.map((folder) => (
              <li key={folder.id}>
                <button
                  type="button"
                  className="drive-item"
                  onClick={() => setCrumbs([...crumbs, { id: folder.id, name: folder.name }])}
                >
                  <span className="kicker">Folder</span>
                  <span>{folder.name}</span>
                </button>
              </li>
            ))}
            {items
              .filter((item) => !isDriveFolder(item.mimeType))
              .map((item) => (
                <li key={item.id} className="drive-file">
                  <span className="kicker">{split.lyrics.some((file) => file.id === item.id) ? "Lyrics" : "File"}</span>
                  <span>{item.name}</span>
                </li>
              ))}
          </ul>
          {items.length === 0 && !busy ? <p className="hint">This folder is empty.</p> : null}
          <div className="actions">
            <button
              type="button"
              className="primary"
              onClick={() => void loadCurrentFolder()}
              disabled={busy || split.stems.length === 0}
            >
              Load {split.stems.length} stem{split.stems.length === 1 ? "" : "s"} from this folder
            </button>
          </div>
        </>
      )}
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
