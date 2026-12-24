import { isLyricsFileName, isPossibleStemFile } from "./stems.ts";

export type PickedFile = {
  name: string;
  mimeType: string;
  file: File;
};

export function filesFromList(list: FileList | readonly File[]): PickedFile[] {
  return [...list].map((file) => ({
    name: file.webkitRelativePath || file.name,
    mimeType: file.type,
    file,
  }));
}

export function splitStemAndLyricFiles(files: readonly PickedFile[]): {
  stems: PickedFile[];
  lyrics: PickedFile[];
} {
  const stems: PickedFile[] = [];
  const lyrics: PickedFile[] = [];
  for (const file of files) {
    if (isLyricsFileName(file.name, file.mimeType)) lyrics.push(file);
    else if (isPossibleStemFile(file.name, file.mimeType)) stems.push(file);
  }
  return { stems, lyrics };
}

type FileSystemEntryLike = {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (success: (file: File) => void, error?: (err: DOMException) => void) => void;
  createReader?: () => {
    readEntries: (
      success: (entries: FileSystemEntryLike[]) => void,
      error?: (err: DOMException) => void,
    ) => void;
  };
};

async function readAllEntries(reader: {
  readEntries: (
    success: (entries: FileSystemEntryLike[]) => void,
    error?: (err: DOMException) => void,
  ) => void;
}): Promise<FileSystemEntryLike[]> {
  const all: FileSystemEntryLike[] = [];
  for (;;) {
    const batch = await new Promise<FileSystemEntryLike[]>((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });
    if (batch.length === 0) break;
    all.push(...batch);
  }
  return all;
}

async function walkEntry(entry: FileSystemEntryLike, prefix: string, into: PickedFile[]): Promise<void> {
  if (entry.isFile && entry.file) {
    const file = await new Promise<File>((resolve, reject) => {
      entry.file?.(resolve, reject);
    });
    into.push({
      name: prefix ? `${prefix}/${file.name}` : file.name,
      mimeType: file.type,
      file,
    });
    return;
  }
  if (entry.isDirectory && entry.createReader) {
    const children = await readAllEntries(entry.createReader());
    const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
    for (const child of children) {
      await walkEntry(child, nextPrefix, into);
    }
  }
}

export async function filesFromDrop(data: DataTransfer): Promise<PickedFile[]> {
  const items = [...data.items];
  const entries = items
    .map((item) => {
      const getter = (item as DataTransferItem & { webkitGetAsEntry?: () => FileSystemEntryLike | null }).webkitGetAsEntry;
      return getter ? getter.call(item) : null;
    })
    .filter((entry): entry is FileSystemEntryLike => entry != null);

  if (entries.length > 0) {
    const collected: PickedFile[] = [];
    for (const entry of entries) {
      await walkEntry(entry, "", collected);
    }
    if (collected.length > 0) return collected;
  }
  return filesFromList(data.files);
}

export function songTitleFromFiles(files: readonly PickedFile[], fallback = "Untitled song"): string {
  const relative = files.find((file) => file.name.includes("/"));
  if (relative) {
    const folder = relative.name.split("/")[0];
    if (folder) return folder.replace(/^\d+[_\s-]*/, "").trim() || folder;
  }
  return fallback;
}
