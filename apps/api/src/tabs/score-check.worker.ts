// Runs in a worker thread (see score-checker.service.ts), so checking a big
// score doesn't hold up other requests: Node runs each thread's JavaScript
// separately.
//
// Node can also run this file directly as TypeScript (in the tests), so it
// uses only types that can simply be removed, and imports no other files of
// ours.
import { deserializeScore, serializeScore } from "@atikincode/tabui";
import { parentPort } from "node:worker_threads";

/** What the service sends: a score to check, with an id for the answer. */
export interface CheckRequest {
  id: number;
  score: unknown;
}

export type CheckAnswer =
  | { id: number; ok: true; score: unknown }
  | { id: number; ok: false; message: string };

if (!parentPort) throw new Error("Run this file as a worker thread.");
const port = parentPort;

port.on("message", ({ id, score }: CheckRequest) => {
  let answer: CheckAnswer;
  try {
    // Reading the score with TabUI checks all of it, including TabUI's size
    // limits (bars and tracks). Writing it out again keeps only what TabUI
    // knows, so nothing else can be stored inside a score.
    answer = { id, ok: true, score: serializeScore(deserializeScore(score)) };
  } catch (error) {
    answer = {
      id,
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    };
  }
  port.postMessage(answer);
});
