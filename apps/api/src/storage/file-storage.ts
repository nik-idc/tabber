/**
 * Where uploaded files, like profile pictures, are kept. The app gets one of
 * the versions below, chosen in storage.module.ts:
 * - `DiskStorage`: a folder on this computer, for development and tests.
 * - S3, added when the app is deployed (roadmap step 1.9).
 *
 * A key is a file's path in the storage, like "avatars/<user id>/<random>.webp".
 * A class rather than an interface, because Nest needs a real value to look a
 * provider up by.
 */
export abstract class FileStorage {
  /** Saves a file, replacing any file with the same key. */
  abstract put(key: string, bytes: Buffer, contentType: string): Promise<void>;

  /** Deletes a file. A missing file isn't an error. */
  abstract delete(key: string): Promise<void>;

  /**
   * The address browsers load the file from. Keys never get reused, so the
   * file behind a URL never changes, and browsers can keep it forever.
   */
  abstract url(key: string): string;
}
