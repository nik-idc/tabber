import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";
import {
  fieldErrors,
  postJson,
  sessionCookie,
  sessionSetCookie,
  startTestApp,
  type TestApp,
} from "./helpers.js";

const NIK = {
  username: "nik",
  email: "nik@example.com",
  password: "a long password",
};

let api: TestApp;
beforeAll(async () => {
  api = await startTestApp();
});
afterAll(async () => {
  await api.app.close();
});
beforeEach(async () => {
  await api.clearDatabase();
});

function signup(body: object = NIK) {
  return api.fetch("/auth/signup", postJson(body));
}
function login(login: string, password: string) {
  return api.fetch("/auth/login", postJson({ login, password }));
}
function me(cookie?: string) {
  return api.fetch("/auth/me", { headers: cookie ? { Cookie: cookie } : {} });
}

describe("sign up", () => {
  test("creates the user and logs them in", async () => {
    const response = await signup();
    expect(response.status).toBe(201);
    const user = await response.json();
    expect(user).toEqual({
      id: expect.any(String),
      username: "nik",
      email: "nik@example.com",
      createdAt: expect.any(String),
    });

    const setCookie = sessionSetCookie(response);
    expect(setCookie).toMatch(/HttpOnly/);
    expect(setCookie).toMatch(/Secure/);
    expect(setCookie).toMatch(/SameSite=Lax/);
    expect(await (await me(sessionCookie(response))).json()).toEqual(user);
  });

  test("saves a hash, not the password", async () => {
    await signup();
    const { passwordHash } = await api.prisma.user.findUniqueOrThrow({
      where: { username: "nik" },
    });
    expect(passwordHash).toMatch(/^\$argon2id\$/);
  });

  test("saves the username and email in lowercase", async () => {
    const response = await signup({
      ...NIK,
      username: " Nik ",
      email: "NIK@Example.com",
    });
    expect(await response.json()).toMatchObject({
      username: "nik",
      email: "nik@example.com",
    });
  });

  test("names each field that needs fixing", async () => {
    const response = await signup({
      username: "n!",
      email: "nope",
      password: "short",
    });
    expect(response.status).toBe(400);
    expect(await fieldErrors(response)).toEqual({
      username: expect.any(String),
      email: "Enter a valid email address.",
      password: "Use at least 8 characters.",
    });
  });

  test("refuses names that could pass for staff", async () => {
    const response = await signup({ ...NIK, username: "Admin" });
    expect(response.status).toBe(400);
    expect((await fieldErrors(response)).username).toBe(
      "This username is taken.",
    );
  });

  test("refuses a taken username or email, ignoring case", async () => {
    await signup();
    const sameName = await signup({
      ...NIK,
      username: "NIK",
      email: "other@example.com",
    });
    expect(sameName.status).toBe(409);
    expect(await fieldErrors(sameName)).toHaveProperty("username");

    const sameEmail = await signup({
      ...NIK,
      username: "other",
      email: "Nik@Example.com",
    });
    expect(sameEmail.status).toBe(409);
    expect(await fieldErrors(sameEmail)).toHaveProperty("email");
  });

  test("only reads JSON bodies", async () => {
    // What a form on another site would send.
    const response = await api.fetch("/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(NIK).toString(),
    });
    expect(response.status).toBe(400);
  });
});

describe("log in", () => {
  beforeEach(async () => {
    await signup();
  });

  test("works with the username or the email, in any case", async () => {
    for (const name of ["nik", "NIK", "nik@example.com", "Nik@Example.com"]) {
      const response = await login(name, NIK.password);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ username: "nik" });
      expect(sessionSetCookie(response)).toBeDefined();
    }
  });

  test("gives the same answer for a wrong password and an unknown user", async () => {
    const wrongPassword = await login("nik", "wrong password");
    const unknownUser = await login("nobody", NIK.password);
    expect(wrongPassword.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(await wrongPassword.json()).toEqual(await unknownUser.json());
    expect(sessionSetCookie(wrongPassword)).toBeUndefined();
  });
});

describe("sessions", () => {
  test("/me needs a session", async () => {
    expect((await me()).status).toBe(401);
    expect((await me("session=made-up")).status).toBe(401);
  });

  test("log out ends the session", async () => {
    const cookie = sessionCookie(await signup());
    const response = await api.fetch("/auth/logout", {
      method: "POST",
      headers: { Cookie: cookie },
    });
    expect(response.status).toBe(204);
    // An empty value with a date in the past tells the browser to delete it.
    expect(sessionSetCookie(response)).toMatch(
      /^session=;.*Expires=Thu, 01 Jan 1970/,
    );
    expect((await me(cookie)).status).toBe(401);
  });

  test("the database stores a hash of the token, not the token", async () => {
    const cookie = sessionCookie(await signup());
    const token = cookie.slice("session=".length);
    const [session] = await api.prisma.session.findMany();
    expect(session.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(session.tokenHash).not.toBe(token);
  });

  test("an expired session is refused and deleted", async () => {
    const cookie = sessionCookie(await signup());
    await api.prisma.session.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await me(cookie)).status).toBe(401);
    expect(await api.prisma.session.count()).toBe(0);
  });

  test("a session with less than 15 days left is renewed", async () => {
    const cookie = sessionCookie(await signup());
    const DAY = 24 * 60 * 60 * 1000;

    // 20 days left: nothing changes.
    await api.prisma.session.updateMany({
      data: { expiresAt: new Date(Date.now() + 20 * DAY) },
    });
    expect(sessionSetCookie(await me(cookie))).toBeUndefined();

    // 1 day left: back to 30 days, in the database and in the cookie.
    await api.prisma.session.updateMany({
      data: { expiresAt: new Date(Date.now() + DAY) },
    });
    const response = await me(cookie);
    expect(response.status).toBe(200);
    expect(sessionSetCookie(response)).toBeDefined();
    const [session] = await api.prisma.session.findMany();
    expect(session.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * DAY);
  });

  test("deleting a user deletes their sessions", async () => {
    await signup();
    await api.prisma.user.deleteMany();
    expect(await api.prisma.session.count()).toBe(0);
  });
});

describe("rate limit", () => {
  let limited: TestApp;
  beforeAll(async () => {
    // A separate app with a low limit. The setting is read at startup.
    process.env.AUTH_RATE_LIMIT = "3";
    limited = await startTestApp();
    process.env.AUTH_RATE_LIMIT = "1000";
  });
  afterAll(async () => {
    await limited.app.close();
  });

  test("blocks login attempts past the limit", async () => {
    const attempt = () =>
      limited.fetch(
        "/auth/login",
        postJson({ login: "nik", password: "wrong password" }),
      );
    for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(401);
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toMatchObject({
      message: "Too many attempts. Try again in a minute.",
    });
  });
});
