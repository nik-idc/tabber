import { Global, Module } from "@nestjs/common";
import { DiskStorage } from "./disk-storage.js";
import { FileStorage } from "./file-storage.js";

/**
 * File storage. `STORAGE` picks where files go:
 * - `disk` (the default): the `STORAGE_DIR` folder, `.storage` if unset.
 * S3 gets added when the app is deployed.
 *
 * Global, like the mail module: any service can ask for `FileStorage`.
 */
@Global()
@Module({
  providers: [
    {
      provide: FileStorage,
      useFactory: (): FileStorage => {
        const storage = process.env.STORAGE ?? "disk";
        if (storage === "disk") {
          return new DiskStorage(
            process.env.STORAGE_DIR ?? ".storage",
            "/api/files",
          );
        }
        throw new Error(`Unknown STORAGE: ${storage}`);
      },
    },
  ],
  exports: [FileStorage],
})
export class StorageModule {}
