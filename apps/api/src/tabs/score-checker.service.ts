import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
  type OnModuleDestroy,
} from "@nestjs/common";
import { Worker } from "node:worker_threads";
import type { CheckAnswer, CheckRequest } from "./score-check.worker.js";

/** A score that takes longer than this to check is refused. */
const CHECK_TIMEOUT_MS = 30_000;

/**
 * The worker's file. After the build it's the compiled `.js` next to this
 * file; in the tests, which run the TypeScript files directly, it's the `.ts`.
 */
const WORKER_URL = new URL(
  import.meta.url.endsWith(".ts")
    ? "./score-check.worker.ts"
    : "./score-check.worker.js",
  import.meta.url,
);

interface Waiting {
  resolve: (score: unknown) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

/**
 * Checks TabUI scores in a worker thread. The worker checks one score at a
 * time; the others wait in line, while the rest of the API keeps answering.
 */
@Injectable()
export class ScoreCheckerService implements OnModuleDestroy {
  private worker: Worker | undefined;
  private nextId = 0;
  /** Scores sent to the worker that haven't been answered yet, by id. */
  private readonly waiting = new Map<number, Waiting>();

  /**
   * Checks a score with TabUI and returns it as TabUI writes it. Throws 400
   * if TabUI can't read it, for example a broken file or too many bars.
   */
  check(score: unknown): Promise<unknown> {
    const worker = this.startWorker();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        // The worker is stuck on this score. Stop it: the scores behind it
        // fail too, and the next check starts a fresh worker.
        this.stopWorker(
          new ServiceUnavailableException(
            "Checking the score took too long. Try again.",
          ),
        );
      }, CHECK_TIMEOUT_MS);
      this.waiting.set(id, { resolve, reject, timer });
      worker.postMessage({ id, score } satisfies CheckRequest);
    });
  }

  /** Stops the worker when the app stops, so Node can exit. */
  async onModuleDestroy() {
    await this.worker?.terminate();
  }

  /** Starts the worker the first time it's needed, or after it stopped. */
  private startWorker(): Worker {
    if (this.worker) return this.worker;

    const worker = new Worker(WORKER_URL);
    worker.on("message", (answer: CheckAnswer) => {
      const waiting = this.waiting.get(answer.id);
      if (!waiting) return;
      this.waiting.delete(answer.id);
      clearTimeout(waiting.timer);
      if (answer.ok) {
        waiting.resolve(answer.score);
      } else {
        waiting.reject(
          new BadRequestException(`This tab can't be read: ${answer.message}`),
        );
      }
    });
    // A crash in the worker, for example running out of memory.
    worker.on("error", (error) => {
      this.stopWorker(
        new ServiceUnavailableException("Checking the score failed.", {
          cause: error,
        }),
      );
    });
    worker.on("exit", () => {
      if (this.worker === worker) this.worker = undefined;
    });
    this.worker = worker;
    return worker;
  }

  /** Stops the worker and fails every score still waiting for it. */
  private stopWorker(error: Error) {
    const worker = this.worker;
    this.worker = undefined;
    void worker?.terminate();
    for (const waiting of this.waiting.values()) {
      clearTimeout(waiting.timer);
      waiting.reject(error);
    }
    this.waiting.clear();
  }
}
