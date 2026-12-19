// @vitest-environment node
// (Node has the CompressionStream, Blob, and Response this needs; jsdom's
// Blob can't be read as a stream.)
import type { SerializedScoreV1 } from "@atikincode/tabui";
import { afterEach, expect, test, vi } from "vitest";
import { ApiError } from "../api";
import { createScoreSaver } from "./tabs";

/** Stands in for a score: only the name matters here. */
function score(name: string) {
  return { name } as SerializedScoreV1;
}

/** A save request that reached the fake server, and a way to answer it. */
interface SentSave {
  name: string;
  revision: number;
  answer: (status: number, body: object) => void;
}

/**
 * Replaces `fetch` with a fake server that holds every save until the test
 * answers it. Returns the saves it received, in order.
 */
function fakeServer() {
  const sent: SentSave[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    // The body is zipped JSON.
    const body = (await new Response(
      (init.body as Blob).stream().pipeThrough(new DecompressionStream("gzip")),
    ).json()) as { score: { name: string }; revision: number };
    return new Promise<Response>((resolve) => {
      sent.push({
        name: body.score.name,
        revision: body.revision,
        answer: (status, json) =>
          resolve(new Response(JSON.stringify(json), { status })),
      });
    });
  });
  return sent;
}

/**
 * Waits until the fake server has received `count` saves. Zipping and
 * unzipping take a moment, longer on slow machines, so a fixed wait isn't
 * enough.
 */
function received(sent: SentSave[], count: number) {
  return vi.waitFor(() => expect(sent).toHaveLength(count));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test("sends one save at a time, skipping scores replaced while waiting", async () => {
  const sent = fakeServer();
  const save = createScoreSaver("tab-1", 5);

  const first = save(score("a"));
  const second = save(score("b"));
  const third = save(score("c"));
  await received(sent, 1);
  // Only the first one is on its way.
  expect(sent.map((s) => s.name)).toEqual(["a"]);

  sent[0].answer(200, { revision: 6 });
  await received(sent, 2);
  // "b" was replaced by "c" before it could be sent. "c" continues from the
  // revision the first save made.
  expect(sent.map((s) => [s.name, s.revision])).toEqual([
    ["a", 5],
    ["c", 6],
  ]);

  sent[1].answer(200, { revision: 7 });
  // Whoever waited for "b" learns when "c", which replaced it, is saved.
  await expect(Promise.all([first, second, third])).resolves.toBeDefined();
});

test("after a conflict, every later save fails without asking again", async () => {
  const sent = fakeServer();
  const save = createScoreSaver("tab-1", 0);

  const first = save(score("a"));
  await received(sent, 1);
  sent[0].answer(409, { message: "Changed somewhere else." });
  await expect(first).rejects.toMatchObject({ status: 409 });

  await expect(save(score("b"))).rejects.toBeInstanceOf(ApiError);
  expect(sent).toHaveLength(1);
});
