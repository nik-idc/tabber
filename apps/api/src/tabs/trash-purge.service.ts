import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { TabsService } from "./tabs.service.js";

/** How often to look for tabs whose time in the trash is up. */
const PURGE_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Deletes tabs that have been in the trash too long: once when the API
 * starts, then every hour. So a tab can stay up to an hour past its 30 days.
 *
 * A plain timer is enough while there's one API server. With several, each
 * would run it; that's harmless, since deleting twice deletes nothing more.
 */
@Injectable()
export class TrashPurgeService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(TrashPurgeService.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly tabs: TabsService) {}

  /** Nest calls this once every module is ready. */
  onApplicationBootstrap() {
    void this.purge();
    this.timer = setInterval(() => void this.purge(), PURGE_INTERVAL_MS);
    // The timer alone doesn't keep Node running.
    this.timer.unref();
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  private async purge() {
    // A failed purge (say, the database is down) is logged and tried again
    // next hour. Without the catch, the error would stop the whole API.
    try {
      const count = await this.tabs.purgeTrash();
      if (count > 0) this.logger.log(`Deleted ${count} tabs from the trash.`);
    } catch (error) {
      this.logger.error("Emptying old tabs from the trash failed.", error);
    }
  }
}
