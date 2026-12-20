import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { FileStorage } from "./file-storage.js";

/**
 * For development and tests: keeps files in a folder. The API serves the
 * folder itself, at `baseUrl` (see app.setup.ts). In production, files go to
 * S3 instead, and CloudFront serves them.
 */
export class DiskStorage implements FileStorage {
  readonly folder: string;

  /** `baseUrl` is where the API serves the folder, like "/api/files". */
  constructor(
    folder: string,
    readonly baseUrl: string,
  ) {
    this.folder = resolve(folder);
  }

  async put(key: string, bytes: Buffer): Promise<void> {
    const path = this.pathOf(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
  }

  async delete(key: string): Promise<void> {
    await rm(this.pathOf(key), { force: true });
  }

  url(key: string): string {
    return `${this.baseUrl}/${key}`;
  }

  /** Keys come from the API, never from users, but check anyway. */
  private pathOf(key: string): string {
    const path = join(this.folder, key);
    if (!path.startsWith(this.folder + "/")) {
      throw new Error(`Bad storage key: ${key}`);
    }
    return path;
  }
}
