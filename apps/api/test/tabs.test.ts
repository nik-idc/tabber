import { Score, serializeScore } from "@atikincode/tabui";
import {
  MAX_SCORE_BYTES,
  type CloudTab,
  type TrashedCloudTab,
} from "@tabber/shared/tabs";
import { gzipSync } from "node:zlib";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";
import { TabsService } from "../src/tabs/tabs.service.js";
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
    ["/tabs/trash", {}],
    ["/tabs/trash", { method: "DELETE" }],
    ["/tabs/trash/restore", { method: "POST" }],
    [`/tabs/${id}/restore`, { method: "POST" }],
    [`/tabs/${id}/forever`, { method: "DELETE" }],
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

  test("a tab moved from the browser keeps its id and dates", async () => {
    const id = crypto.randomUUID();
    const createdAt = "2026-01-02T03:04:05.000Z";
    const updatedAt = "2026-02-03T04:05:06.000Z";
    const body = { score: scoreFor("Moved"), id, createdAt, updatedAt };
    const response = await api.fetch("/tabs", sendJson("POST", body, nik));
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ id, createdAt, updatedAt });
    expect((await get(`/tabs/${id}`, nik)).status).toBe(200);

    // The id is taken now, for anyone.
    for (const cookie of [nik, ana]) {
      const again = await api.fetch("/tabs", sendJson("POST", body, cookie));
      expect(again.status).toBe(409);
    }
    expect(await titles(ana)).toEqual([]);
  });

  test("dates in the future become now", async () => {
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const response = await api.fetch(
      "/tabs",
      sendJson(
        "POST",
        { score: scoreFor("Song"), createdAt: future, updatedAt: future },
        nik,
      ),
    );
    const tab = (await response.json()) as CloudTab;
    expect(Date.parse(tab.createdAt)).toBeLessThanOrEqual(Date.now());
    expect(Date.parse(tab.updatedAt)).toBeLessThanOrEqual(Date.now());
  });

  test("refuses an id that isn't a UUID and dates that aren't dates", async () => {
    for (const extra of [{ id: "my-id" }, { createdAt: "yesterday" }]) {
      const response = await api.fetch(
        "/tabs",
        sendJson("POST", { score: scoreFor("Song"), ...extra }, nik),
      );
      expect(response.status).toBe(400);
    }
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

describe("trash", () => {
  const DAY = 24 * 60 * 60 * 1000;

  /** Sends a request without a body, logged in as `cookie`. */
  function send(method: string, path: string, cookie: string) {
    return api.fetch(path, { method, headers: { Cookie: cookie } });
  }

  async function trashTitles(cookie: string) {
    const response = await get("/tabs/trash", cookie);
    return ((await response.json()) as TrashedCloudTab[]).map((t) => t.title);
  }

  test("deleting moves a tab to the trash", async () => {
    await createTab(nik, "Kept");
    const { id } = await createTab(nik, "Deleted");
    expect((await send("DELETE", `/tabs/${id}`, nik)).status).toBe(204);

    expect(await titles(nik)).toEqual(["Kept"]);
    const trash = (await (
      await get("/tabs/trash", nik)
    ).json()) as TrashedCloudTab[];
    expect(trash).toMatchObject([{ id, title: "Deleted" }]);
    expect(Date.parse(trash[0].deletedAt)).toBeGreaterThan(Date.now() - DAY);

    // The owner can still open it, to see that it's in the trash.
    const tab = (await (await get(`/tabs/${id}`, nik)).json()) as CloudTab;
    expect(tab.deletedAt).toBe(trash[0].deletedAt);
    // It's in the trash already.
    expect((await send("DELETE", `/tabs/${id}`, nik)).status).toBe(404);
  });

  test("a tab in the trash is gone for everyone else, even a shared one", async () => {
    const { id } = await createTab(nik);
    await api.fetch(
      `/tabs/${id}`,
      sendJson("PATCH", { visibility: "public" }, nik),
    );
    await send("DELETE", `/tabs/${id}`, nik);
    expect((await get(`/tabs/${id}`, ana)).status).toBe(404);
    expect((await get(`/tabs/${id}`)).status).toBe(404);
    expect((await send("POST", `/tabs/${id}/restore`, ana)).status).toBe(404);
    expect((await send("DELETE", `/tabs/${id}/forever`, ana)).status).toBe(404);
    expect(await trashTitles(ana)).toEqual([]);
  });

  test("a tab in the trash can't be changed", async () => {
    const { id } = await createTab(nik);
    await send("DELETE", `/tabs/${id}`, nik);
    const changes: [string, RequestInit][] = [
      [`/tabs/${id}`, sendJson("PATCH", { title: "New" }, nik)],
      [
        `/tabs/${id}/score`,
        sendJson("PUT", { score: scoreFor("New"), revision: 0 }, nik),
      ],
      [`/tabs/${id}/move`, sendJson("POST", { toIndex: 0 }, nik)],
    ];
    for (const [path, init] of changes) {
      expect((await api.fetch(path, init)).status).toBe(404);
    }
  });

  test("a restored tab keeps its place and its visibility", async () => {
    await createTab(nik, "C");
    const b = await createTab(nik, "B");
    await createTab(nik, "A");
    await api.fetch(
      `/tabs/${b.id}`,
      sendJson("PATCH", { visibility: "unlisted" }, nik),
    );
    await send("DELETE", `/tabs/${b.id}`, nik);
    expect(await titles(nik)).toEqual(["A", "C"]);

    const response = await send("POST", `/tabs/${b.id}/restore`, nik);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      title: "B",
      visibility: "unlisted",
    });
    expect(await titles(nik)).toEqual(["A", "B", "C"]);
    expect(await trashTitles(nik)).toEqual([]);
    // It's not in the trash anymore.
    expect((await send("POST", `/tabs/${b.id}/restore`, nik)).status).toBe(404);
  });

  test("only tabs in the trash can be deleted forever", async () => {
    const { id } = await createTab(nik);
    expect((await send("DELETE", `/tabs/${id}/forever`, nik)).status).toBe(404);
    expect(await titles(nik)).toHaveLength(1);

    await send("DELETE", `/tabs/${id}`, nik);
    expect((await send("DELETE", `/tabs/${id}/forever`, nik)).status).toBe(204);
    expect(await trashTitles(nik)).toEqual([]);
    expect((await get(`/tabs/${id}`, nik)).status).toBe(404);
  });

  test("emptying the trash deletes only your tabs in the trash", async () => {
    await createTab(nik, "Kept");
    for (const title of ["Old 1", "Old 2"]) {
      const { id } = await createTab(nik, title);
      await send("DELETE", `/tabs/${id}`, nik);
    }
    const anas = await createTab(ana, "Ana's");
    await send("DELETE", `/tabs/${anas.id}`, ana);

    expect((await send("DELETE", "/tabs/trash", nik)).status).toBe(204);
    expect(await trashTitles(nik)).toEqual([]);
    expect(await titles(nik)).toEqual(["Kept"]);
    expect(await trashTitles(ana)).toEqual(["Ana's"]);
  });

  test("restoring all takes only your tabs out of the trash", async () => {
    await createTab(nik, "C");
    const b = await createTab(nik, "B");
    const a = await createTab(nik, "A");
    for (const { id } of [a, b]) await send("DELETE", `/tabs/${id}`, nik);
    const anas = await createTab(ana, "Ana's");
    await send("DELETE", `/tabs/${anas.id}`, ana);

    expect((await send("POST", "/tabs/trash/restore", nik)).status).toBe(204);
    expect(await titles(nik)).toEqual(["A", "B", "C"]);
    expect(await trashTitles(nik)).toEqual([]);
    expect(await trashTitles(ana)).toEqual(["Ana's"]);
  });

  test("tabs are deleted forever after 30 days in the trash", async () => {
    const old = await createTab(nik, "Old");
    const recent = await createTab(nik, "Recent");
    await createTab(nik, "Not deleted");
    // Moved to the trash 31 and 29 days ago.
    for (const [{ id }, days] of [
      [old, 31],
      [recent, 29],
    ] as const) {
      await send("DELETE", `/tabs/${id}`, nik);
      await api.prisma.tab.update({
        where: { id },
        data: { deletedAt: new Date(Date.now() - days * DAY) },
      });
    }

    expect(await api.app.get(TabsService).purgeTrash()).toBe(1);
    expect(await trashTitles(nik)).toEqual(["Recent"]);
    expect(await titles(nik)).toEqual(["Not deleted"]);
  });
});
