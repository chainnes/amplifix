export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
export const DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder";
export const GOOGLE_CLIENT_ID_KEY = "amplifix.googleClientId";
export const GOOGLE_API_KEY_KEY = "amplifix.googleApiKey";

export type DriveSpace = "my-drive" | "shared";

export function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export function myDriveRootQuery(): string {
  return `'root' in parents and trashed = false`;
}

export function sharedWithMeQuery(): string {
  return `sharedWithMe = true and trashed = false`;
}

export function folderChildrenQuery(folderId: string): string {
  return `'${escapeDriveQueryValue(folderId)}' in parents and trashed = false`;
}

export function spaceRootQuery(space: DriveSpace): string {
  return space === "shared" ? sharedWithMeQuery() : myDriveRootQuery();
}

export function isDriveFolder(mimeType: string): boolean {
  return mimeType === DRIVE_FOLDER_MIME;
}

export function envGoogleClientId(): string {
  const value = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  return typeof value === "string" ? value.trim() : "";
}

export function envGoogleApiKey(): string {
  const value = import.meta.env.VITE_GOOGLE_API_KEY;
  return typeof value === "string" ? value.trim() : "";
}
