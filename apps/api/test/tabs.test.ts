import { Score, serializeScore } from "@atikincode/tabui";
import { MAX_SCORE_BYTES, type CloudTab } from "@tabber/shared/tabs";
import { gzipSync } from "node:zlib";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";
import {
  createAccount,
  logIn,
  NIK,
  sendJson,
  sessionCookie,
  startTestApp,
  type TestApp,
} from "./helpers.js";

const ANA = {
  username: "ana",
  email: "ana@example.com",
  password: "another long password",
};

let api: TestApp;
beforeAll(async () => {
  api = await startTestApp();
});
afterAll(async () => {
  await api.app.close();
});

/** Session cookies of two users, created fresh for each test. */
let nik: string;
let ana: string;
beforeEach(async () => {
  await api.reset();
  await createAccount(api, NIK);
  await createAccount(api, ANA);
  nik = sessionCookie(await logIn(api, NIK.username, NIK.password));
  ana = sessionCookie(await logIn(api, ANA.username, ANA.password));
});

/** An empty TabUI score, as the web app makes for a new tab. */
function scoreFor(name: string, artist = "") {
  return serializeScore(new Score([], name, artist));
}

/** A GET, logged in as `cookie`, or logged out without one. */
function get(path: string, cookie?: string) {
  return api.fetch(path, { headers: cookie ? { Cookie: cookie } : {} });
}

async function createTab(cookie: string, name = "Song", artist = "") {
  const response = await api.fetch(
    "/tabs",
    sendJson("POST", { score: scoreFor(name, artist) }, cookie),
  );
  expect(response.status).toBe(201);
  return (await response.json()) as CloudTab;
}

async function titles(cookie: string) {
  const response = await get("/tabs", cookie);
  return ((await response.json()) as CloudTab[]).map((tab) => tab.title);
}

function saveScore(id: string, body: object, cookie: string) {
  return api.fetch(`/tabs/${id}/score`, sendJson("PUT", body, cookie));
}

test("every route but opening a tab needs a login", async () => {
  const { id } = await createTab(nik);
  const requests: [string, RequestInit][] = [
    ["/tabs", {}],
    ["/tabs", sendJson("POST", { score: scoreFor("Song") })],
    [`/tabs/${id}`, sendJson("PATCH", { title: "New" })],
    [`/tabs/${id}/score`, sendJson("PUT", { score: {}, revision: 0 })],
    [`/tabs/${id}/move`, sendJson("POST", { toIndex: 0 })],
    [`/tabs/${id}`, { method: "DELETE" }],
  ];
  for (const [path, init] of requests) {
    expect((await api.fetch(path, init)).status).toBe(401);
  }
});

describe("creating and listing", () => {
  test("lists your own tabs, newest first, without scores", async () => {
    await createTab(nik, "First", "Band");
    const second = await createTab(nik, "Second");
    await createTab(ana, "Ana's tab");

    const response = await get("/tabs", nik);
    const tabs = (await response.json()) as CloudTab[];
    expect(tabs.map((tab) => tab.title)).toEqual(["Second", "First"]);
    expect(tabs[1]).toMatchObject({
      artist: "Band",
      visibility: "private",
      revision: 0,
    });
    expect(tabs[0]).not.toHaveProperty("score");
    expect(second.id).toBe(tabs[0].id);
  });

  test("an empty title becomes the default one", async () => {
    const tab = await createTab(nik, "  ");
    expect(tab.title).toBe("Untitled tab");
  });

  test("refuses a score that TabUI can't read", async () => {
    const response = await api.fetch(
      "/tabs",
      sendJson("POST", { score: { format: "something else" } }, nik),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      message: "This tab can't be read: $.format: unsupported format",
    });
  });

  test("refuses a score over TabUI's limits", async () => {
    const score = scoreFor("Too long");
    score.masterBars = Array.from({ length: 5001 }, () => score.masterBars[0]);
    const response = await api.fetch("/tabs", sendJson("POST", { score }, nik));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      message:
        "This tab can't be read: $.masterBars: expected at most 5000 master bars",
    });
  });
});

describe("who can open a tab", () => {
  test("the owner opens their private tab", async () => {
    const { id } = await createTab(nik, "Mine");
    const response = await get(`/tabs/${id}`, nik);
    expect(response.status).toBe(200);
    const tab = (await response.json()) as CloudTab;
    expect(tab).toMatchObject({
      title: "Mine",
      isOwner: true,
      ownerUsername: "nik",
    });
    expect(tab.score).toMatchObject({ name: "Mine" });
  });

  test("a private tab looks like a missing one to everyone else", async () => {
    const { id } = await createTab(nik);
    const missing = await get(`/tabs/${crypto.randomUUID()}`, ana);
    const others = [await get(`/tabs/${id}`, ana), await get(`/tabs/${id}`)];
    for (const response of others) {
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual(await missing.clone().json());
    }
  });

  test("an unlisted tab opens for anyone, but only the owner changes it", async () => {
    const { id } = await createTab(nik, "Shared");
    await api.fetch(
      `/tabs/${id}`,
      sendJson("PATCH", { visibility: "unlisted" }, nik),
    );

    for (const cookie of [ana, undefined]) {
      const response = await get(`/tabs/${id}`, cookie);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        title: "Shared",
        isOwner: false,
        ownerUsername: "nik",
      });
    }

    const changes: [string, RequestInit][] = [
      [`/tabs/${id}`, sendJson("PATCH", { title: "Hacked" }, ana)],
      [
        `/tabs/${id}/score`,
        sendJson("PUT", { score: scoreFor("Hacked"), revision: 0 }, ana),
      ],
      [`/tabs/${id}/move`, sendJson("POST", { toIndex: 0 }, ana)],
      [`/tabs/${id}`, { method: "DELETE", headers: { Cookie: ana } }],
    ];
    for (const [path, init] of changes) {
      expect((await api.fetch(path, init)).status).toBe(404);
    }
    expect(await titles(nik)).toEqual(["Shared"]);
  });

  test("an id that isn't a UUID is refused", async () => {
    expect((await get("/tabs/not-an-id", nik)).status).toBe(400);
  });
});

describe("saving", () => {
  test("saves the score and copies its title and artist", async () => {
    const { id } = await createTab(nik, "Old");
    const response = await saveScore(
      id,
      { score: scoreFor(" New ", "Band"), revision: 0 },
      nik,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ revision: 1 });

    const tab = (await (await get(`/tabs/${id}`, nik)).json()) as CloudTab;
    expect(tab).toMatchObject({ title: "New", artist: "Band", revision: 1 });
    expect(tab.score).toMatchObject({ name: "New", artist: "Band" });
  });

  test("refuses a save from an old revision", async () => {
    const { id } = await createTab(nik);
    // Two devices opened revision 0. The first one saves...
    await saveScore(id, { score: scoreFor("Laptop"), revision: 0 }, nik);
    // ...so the second one's save would overwrite it.
    const response = await saveScore(
      id,
      { score: scoreFor("Phone"), revision: 0 },
      nik,
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ revision: 1 });
    expect(await titles(nik)).toEqual(["Laptop"]);
  });

  test("a new title from My tabs goes into the score as a new revision", async () => {
    const { id } = await createTab(nik, "Old");
    const response = await api.fetch(
      `/tabs/${id}`,
      sendJson("PATCH", { title: "New", artist: "Band" }, nik),
    );
    expect(await response.json()).toMatchObject({ title: "New", revision: 1 });
    const tab = (await (await get(`/tabs/${id}`, nik)).json()) as CloudTab;
    expect(tab.score).toMatchObject({ name: "New", artist: "Band" });

    // An editor still at revision 0 would undo the new title.
    const save = await saveScore(
      id,
      { score: scoreFor("Old"), revision: 0 },
      nik,
    );
    expect(save.status).toBe(409);
  });

  test("changing only the visibility keeps the revision", async () => {
    const { id } = await createTab(nik);
    const response = await api.fetch(
      `/tabs/${id}`,
      sendJson("PATCH", { visibility: "public" }, nik),
    );
    expect(await response.json()).toMatchObject({
      visibility: "public",
      revision: 0,
    });
  });

  test("accepts zipped bodies, and limits them by their unzipped size", async () => {
    const { id } = await createTab(nik);
    const zipped = (body: object) => ({
      method: "PUT",
      headers: {
        Cookie: nik,
        "Content-Type": "application/json",
        "Content-Encoding": "gzip",
      },
      body: gzipSync(JSON.stringify(body)),
    });

    const ok = await api.fetch(
      `/tabs/${id}/score`,
      zipped({ score: scoreFor("Zipped"), revision: 0 }),
    );
    expect(ok.status).toBe(200);

    // Repeated text zips to almost nothing, so this is a tiny request.
    const huge = { score: "a".repeat(MAX_SCORE_BYTES), revision: 1 };
    const tooBig = await api.fetch(`/tabs/${id}/score`, zipped(huge));
    expect(tooBig.status).toBe(413);
  });
});

test("moves a tab within your own order", async () => {
  await createTab(nik, "C");
  await createTab(nik, "B");
  const a = await createTab(nik, "A");
  const response = await api.fetch(
    `/tabs/${a.id}/move`,
    sendJson("POST", { toIndex: 2 }, nik),
  );
  expect(response.status).toBe(204);
  expect(await titles(nik)).toEqual(["B", "C", "A"]);
});

test("deletes a tab", async () => {
  const { id } = await createTab(nik);
  const remove = () =>
    api.fetch(`/tabs/${id}`, { method: "DELETE", headers: { Cookie: nik } });
  expect((await remove()).status).toBe(204);
  expect((await get(`/tabs/${id}`, nik)).status).toBe(404);
  expect((await remove()).status).toBe(404);
});
