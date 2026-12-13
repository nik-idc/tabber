// Reading and writing tab files: TabUI's own format (`.tabui.json`) and
// MusicXML. TabUI is loaded only when a file is read or written, so pages
// that import this module don't download it up front.

import type { Score, SerializedScoreV1 } from "@atikincode/tabui";
import { DEFAULT_TAB_TITLE } from "../data/tabs";

export type TabFileFormat = "tabui" | "musicxml";

/** File types for the import picker. `.json` covers `.tabui.json`. */
export const TAB_FILE_ACCEPT = ".json,.musicxml,.xml";

const FILE_TYPES: Record<TabFileFormat, { extension: string; mime: string }> = {
  tabui: { extension: ".tabui.json", mime: "application/json" },
  musicxml: {
    extension: ".musicxml",
    mime: "application/vnd.recordare.musicxml+xml",
  },
};

/** A file that can't be imported. The message is shown to the user. */
export class TabFileError extends Error {}

export type ReadTabFileResult = {
  score: SerializedScoreV1;
  /** Things that were left out, for example parts with no tab staff. */
  warnings: string[];
};

/**
 * Reads a TabUI or MusicXML file into a score, picked by the file's
 * extension.
 *
 * @throws TabFileError if the file isn't a valid TabUI or MusicXML file.
 */
export async function readTabFile(file: File): Promise<ReadTabFileResult> {
  const tabui = await import("@atikincode/tabui");
  const name = file.name.toLowerCase();
  const text = await file.text();

  if (name.endsWith(".json")) {
    try {
      // `deserializeScore` checks every field, so a damaged file fails here
      // instead of later in the editor.
      const score = tabui.deserializeScore(JSON.parse(text));
      return { score: tabui.serializeScore(score), warnings: [] };
    } catch (error) {
      if (
        error instanceof SyntaxError ||
        error instanceof tabui.ScoreSerializationError
      ) {
        throw new TabFileError(
          "This file isn't a TabUI file, or it's damaged.",
          {
            cause: error,
          },
        );
      }
      throw error;
    }
  }

  if (name.endsWith(".musicxml") || name.endsWith(".xml")) {
    try {
      const { score, warnings } = tabui.importMusicXml(text);
      return { score: tabui.serializeScore(score), warnings };
    } catch (error) {
      if (error instanceof tabui.MusicXmlImportError) {
        throw new TabFileError(error.message, { cause: error });
      }
      throw error;
    }
  }

  throw new TabFileError(
    "Choose a TabUI file (.tabui.json) or a MusicXML file (.musicxml or .xml).",
  );
}

/** Downloads a score as a file, named after its title. */
export async function downloadTabFile(score: Score, format: TabFileFormat) {
  const tabui = await import("@atikincode/tabui");
  const text =
    format === "tabui"
      ? JSON.stringify(tabui.serializeScore(score), null, 2)
      : tabui.exportMusicXml(score);

  const { extension, mime } = FILE_TYPES[format];
  const blob = new Blob([text], { type: mime });

  // A temporary link to the file in memory. Clicking it starts the download.
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName(score.name) + extension;
  link.click();
  // Free the memory once the download has started.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Turns a title into a safe file name, without the extension. */
function fileName(title: string) {
  // Characters that Windows, macOS, or Linux don't allow in file names.
  // eslint-disable-next-line no-control-regex
  const safe = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim();
  return safe || DEFAULT_TAB_TITLE;
}
