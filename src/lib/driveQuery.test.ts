import { describe, expect, it } from "vitest";
import {
  escapeDriveQueryValue,
  folderChildrenQuery,
  isDriveFolder,
  myDriveRootQuery,
  sharedWithMeQuery,
  spaceRootQuery,
} from "./driveQuery.ts";

describe("Google Drive folder queries", () => {
  it("lists My Drive root and Shared with me separately", () => {
    expect(myDriveRootQuery()).toContain("'root' in parents");
    expect(sharedWithMeQuery()).toContain("sharedWithMe = true");
    expect(spaceRootQuery("my-drive")).toBe(myDriveRootQuery());
    expect(spaceRootQuery("shared")).toBe(sharedWithMeQuery());
  });

  it("lists children of a song folder and escapes quotes", () => {
    expect(folderChildrenQuery("abc123")).toBe("'abc123' in parents and trashed = false");
    expect(escapeDriveQueryValue("o'reilly")).toBe("o\\'reilly");
    expect(folderChildrenQuery("o'reilly")).toContain("o\\'reilly");
  });

  it("recognizes Drive folders", () => {
    expect(isDriveFolder("application/vnd.google-apps.folder")).toBe(true);
    expect(isDriveFolder("audio/mp4")).toBe(false);
  });
});
