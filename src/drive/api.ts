import { isDriveFolder, type DriveSpace, folderChildrenQuery, spaceRootQuery } from "../lib/driveQuery.ts";
import { isLyricsFileName, isPossibleStemFile } from "../lib/stems.ts";

export type DriveItem = {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
};

type DriveListResponse = {
  files?: DriveItem[];
  nextPageToken?: string;
};

const FILE_FIELDS = "nextPageToken,files(id,name,mimeType,size)";

async function driveFetch(token: string, url: string): Promise<Response> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) {
    throw new Error("Google Drive sign-in expired. Sign in again.");
  }
  if (!response.ok) {
    throw new Error(`Google Drive request failed (${response.status}).`);
  }
  return response;
}

export async function listDriveFolder(
  token: string,
  options: { space: DriveSpace; folderId: string | null },
): Promise<DriveItem[]> {
  const query = options.folderId ? folderChildrenQuery(options.folderId) : spaceRootQuery(options.space);
  const items: DriveItem[] = [];
  let pageToken = "";
  do {
    const params = new URLSearchParams({
      q: query,
      pageSize: "100",
      fields: FILE_FIELDS,
      orderBy: "folder,name",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const response = await driveFetch(token, `https://www.googleapis.com/drive/v3/files?${params.toString()}`);
    const body = (await response.json()) as DriveListResponse;
    items.push(...(body.files ?? []));
    pageToken = body.nextPageToken ?? "";
  } while (pageToken);
  return items.sort((a, b) => {
    const aFolder = isDriveFolder(a.mimeType) ? 0 : 1;
    const bFolder = isDriveFolder(b.mimeType) ? 0 : 1;
    if (aFolder !== bFolder) return aFolder - bFolder;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  });
}

export async function downloadDriveFile(token: string, fileId: string): Promise<ArrayBuffer> {
  const params = new URLSearchParams({ alt: "media", supportsAllDrives: "true" });
  const response = await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?${params.toString()}`,
  );
  return response.arrayBuffer();
}

export async function downloadDriveText(token: string, fileId: string): Promise<string> {
  const buffer = await downloadDriveFile(token, fileId);
  return new TextDecoder("utf-8").decode(buffer);
}

export function splitDriveSongFiles(items: readonly DriveItem[]): {
  folders: DriveItem[];
  stems: DriveItem[];
  lyrics: DriveItem[];
} {
  const folders: DriveItem[] = [];
  const stems: DriveItem[] = [];
  const lyrics: DriveItem[] = [];
  for (const item of items) {
    if (isDriveFolder(item.mimeType)) folders.push(item);
    else if (isLyricsFileName(item.name, item.mimeType)) lyrics.push(item);
    else if (isPossibleStemFile(item.name, item.mimeType)) stems.push(item);
  }
  return { folders, stems, lyrics };
}
