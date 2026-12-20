import { Score, serializeScore } from "@atikincode/tabui";
import type { CloudTab, Visibility } from "@tabber/shared/tabs";
import type { Account, Profile } from "@tabber/shared/users";
import sharp from "sharp";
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
  fieldErrors,
  logIn,
  NIK,
  postJson,
  sendJson,
  sessionCookie,
  startTestApp,
  type TestApp,
} from "./helpers.js";

let api: TestApp;
beforeAll(async () => {
  api = await startTestApp();
});
afterAll(async () => {
  await api.app.close();
});

/** Nik's session cookie, created fresh for each test. */
let nik: string;
beforeEach(async () => {
  await api.reset();
  await createAccount(api, NIK);
  nik = sessionCookie(await logIn(api));
});

function get(path: string, cookie?: string) {
  return api.fetch(path, { headers: cookie ? { Cookie: cookie } : {} });
}

/** Loads a URL the API sent, like a picture's. It starts with /api. */
function load(url: string) {
  return api.fetch(url.replace(/^\/api/, ""));
}

async function me(): Promise<Account> {
  return (await (await get("/auth/me", nik)).json()) as Account;
}

/** A test image of one color. */
async function image(format: "jpeg" | "png" | "webp"): Promise<Buffer> {
  // Not square, so the API has to crop it.
  const blank = sharp({
    create: { width: 600, height: 400, channels: 3, background: "#3366cc" },
  });
  return blank.toFormat(format).toBuffer();
}

function uploadAvatar(bytes: Buffer, type = "image/jpeg") {
  return api.fetch("/account/avatar", {
    method: "PUT",
    headers: { "Content-Type": type, Cookie: nik },
    body: new Uint8Array(bytes),
  });
}

async function setAvatar(bytes: Buffer, type?: string): Promise<Account> {
  const response = await uploadAvatar(bytes, type);
  expect(response.status).toBe(200);
  return (await response.json()) as Account;
}

async function createTab(name: string, visibility: Visibility) {
  const response = await api.fetch(
    "/tabs",
    postJson({ score: serializeScore(new Score([], name, "")) }, nik),
  );
  const tab = (await response.json()) as CloudTab;
  await api.fetch(`/tabs/${tab.id}`, sendJson("PATCH", { visibility }, nik));
  return tab;
}

describe("profile", () => {
  test("shows your public tabs, last edited first", async () => {
    await createTab("Private", "private");
    await createTab("Unlisted", "unlisted");
    await createTab("Old", "public");
    const trashed = await createTab("Trashed", "public");
    await api.fetch(`/tabs/${trashed.id}`, {
      method: "DELETE",
      headers: { Cookie: nik },
    });
    await createTab("New", "public");

    // Logged out, and with capitals in the name.
    const response = await get("/users/NIK");
    expect(response.status).toBe(200);
    const profile = (await response.json()) as Profile;
    expect(profile).toMatchObject({
      username: "nik",
      displayName: null,
      avatarUrl: null,
    });
    expect(profile.tabs.map((tab) => tab.title)).toEqual(["New", "Old"]);
    // Only what a profile needs: no position or revision.
    expect(Object.keys(profile.tabs[0]).sort()).toEqual([
      "artist",
      "createdAt",
      "id",
      "title",
      "updatedAt",
    ]);
  });

  test("unknown users, and those who haven't confirmed their email, give 404", async () => {
    expect((await get("/users/nobody")).status).toBe(404);
    await api.fetch(
      "/auth/signup",
      postJson({ ...NIK, username: "new", email: "new@example.com" }),
    );
    expect((await get("/users/new")).status).toBe(404);
  });
});

describe("username availability", () => {
  async function isAvailable(name: string) {
    const response = await get(`/usernames/${name}/availability`);
    expect(response.status).toBe(200);
    return ((await response.json()) as { available: boolean }).available;
  }

  test("free names are available; taken, reserved, and invalid ones aren't", async () => {
    expect(await isAvailable("ana")).toBe(true);
    expect(await isAvailable("nik")).toBe(false);
    expect(await isAvailable("NIK")).toBe(false);
    expect(await isAvailable("admin")).toBe(false);
    expect(await isAvailable("no spaces")).toBe(false);
    expect(await isAvailable("ab")).toBe(false);
  });

  test("names of accounts waiting for email confirmation are taken", async () => {
    await api.fetch(
      "/auth/signup",
      postJson({ ...NIK, username: "new", email: "new@example.com" }),
    );
    expect(await isAvailable("new")).toBe(false);
  });
});

describe("display name", () => {
  function update(body: unknown) {
    return api.fetch("/account", sendJson("PATCH", body, nik));
  }

  test("is trimmed, shown on the profile, and removed when empty", async () => {
    const response = await update({ displayName: "  Nik Á  " });
    expect(response.status).toBe(200);
    expect(((await response.json()) as Account).displayName).toBe("Nik Á");
    expect((await me()).displayName).toBe("Nik Á");
    const profile = (await (await get("/users/nik")).json()) as Profile;
    expect(profile.displayName).toBe("Nik Á");

    await update({ displayName: "  " });
    expect((await me()).displayName).toBeNull();
  });

  test("too long or with line breaks gives 400", async () => {
    const long = await update({ displayName: "a".repeat(51) });
    expect(long.status).toBe(400);
    expect(await fieldErrors(long)).toEqual({
      displayName: "Use at most 50 characters.",
    });
    expect((await update({ displayName: "two\nlines" })).status).toBe(400);
  });

  test("needs a login", async () => {
    const response = await api.fetch(
      "/account",
      sendJson("PATCH", { displayName: "x" }),
    );
    expect(response.status).toBe(401);
  });
});

describe("profile picture", () => {
  test("is stored as a 256px square WebP, served for a year", async () => {
    const account = await setAvatar(await image("jpeg"));
    expect(account.avatarUrl).toMatch(
      new RegExp(`^/api/files/avatars/${account.id}/[\\w-]+\\.webp$`),
    );
    expect((await me()).avatarUrl).toBe(account.avatarUrl);

    const file = await load(account.avatarUrl ?? "");
    expect(file.status).toBe(200);
    expect(file.headers.get("Content-Type")).toBe("image/webp");
    expect(file.headers.get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(file.headers.get("X-Content-Type-Options")).toBe("nosniff");
    const stored = await sharp(
      Buffer.from(await file.arrayBuffer()),
    ).metadata();
    expect(stored).toMatchObject({ format: "webp", width: 256, height: 256 });
  });

  test("keeps no metadata, like a photo's GPS location", async () => {
    const photo = await sharp(await image("jpeg"))
      .withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 0/1" } })
      .jpeg()
      .toBuffer();
    expect((await sharp(photo).metadata()).exif).toBeDefined();

    const { avatarUrl } = await setAvatar(photo);
    const file = Buffer.from(await (await load(avatarUrl ?? "")).arrayBuffer());
    expect((await sharp(file).metadata()).exif).toBeUndefined();
  });

  test("a new picture gets a new URL, and the old file is deleted", async () => {
    const first = await setAvatar(await image("png"), "image/png");
    const second = await setAvatar(await image("webp"), "image/webp");
    expect(second.avatarUrl).not.toBe(first.avatarUrl);
    expect((await load(first.avatarUrl ?? "")).status).toBe(404);
    expect((await load(second.avatarUrl ?? "")).status).toBe(200);
  });

  test("shows on the profile and on your tabs", async () => {
    const { avatarUrl } = await setAvatar(await image("jpeg"));
    const profile = (await (await get("/users/nik")).json()) as Profile;
    expect(profile.avatarUrl).toBe(avatarUrl);
    const tab = await createTab("Song", "public");
    const opened = (await (await get(`/tabs/${tab.id}`)).json()) as CloudTab;
    expect(opened.ownerAvatarUrl).toBe(avatarUrl);
  });

  test("removing it deletes the file", async () => {
    const { avatarUrl } = await setAvatar(await image("jpeg"));
    const response = await api.fetch("/account/avatar", {
      method: "DELETE",
      headers: { Cookie: nik },
    });
    expect(response.status).toBe(200);
    expect(((await response.json()) as Account).avatarUrl).toBeNull();
    expect((await load(avatarUrl ?? "")).status).toBe(404);
  });

  test("other file types and broken images are refused", async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>',
    );
    // Claiming to be a PNG doesn't help: sharp looks at the contents.
    expect((await uploadAvatar(svg, "image/png")).status).toBe(400);
    expect((await uploadAvatar(svg, "image/svg+xml")).status).toBe(415);
    expect(
      (await uploadAvatar(Buffer.from("not an image"), "image/jpeg")).status,
    ).toBe(400);
    expect((await me()).avatarUrl).toBeNull();
  });

  test("uploads over 5 MB give 413", async () => {
    const response = await uploadAvatar(Buffer.alloc(5 * 1024 * 1024 + 1));
    expect(response.status).toBe(413);
  });

  test("needs a login", async () => {
    const response = await api.fetch("/account/avatar", {
      method: "PUT",
      headers: { "Content-Type": "image/jpeg" },
      body: new Uint8Array(await image("jpeg")),
    });
    expect(response.status).toBe(401);
  });
});
