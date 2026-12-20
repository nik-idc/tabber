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
  lastMailTo,
  logIn,
  NIK,
  postJson,
  sessionCookie,
  sessionSetCookie,
  startTestApp,
  tokenFromLastMail,
  type TestApp,
} from "./helpers.js";

const DAY = 24 * 60 * 60 * 1000;

let api: TestApp;
beforeAll(async () => {
  api = await startTestApp();
});
afterAll(async () => {
  await api.app.close();
});
beforeEach(async () => {
  await api.reset();
});

function signup(body: object = NIK) {
  return api.fetch("/auth/signup", postJson(body));
}
function me(cookie?: string) {
  return api.fetch("/auth/me", { headers: cookie ? { Cookie: cookie } : {} });
}
/** Creates the account and logs in. Returns the session cookie. */
async function loggedIn() {
  await createAccount(api);
  return sessionCookie(await logIn(api));
}

describe("sign up", () => {
  test("creates an unconfirmed account and emails a link", async () => {
    const response = await signup();
    expect(response.status).toBe(202);
    // Not logged in until the email is confirmed.
    expect(sessionSetCookie(response)).toBeUndefined();

    const user = await api.prisma.user.findUniqueOrThrow({
      where: { username: "nik" },
    });
    expect(user.emailVerifiedAt).toBeNull();
    const mail = lastMailTo(api, NIK.email);
    expect(mail?.subject).toBe("Confirm your email for Tabber");
    expect(mail?.text).toContain("http://localhost:5173/verify-email?token=");
  });

  test("saves a hash, not the password", async () => {
    await signup();
    const { passwordHash } = await api.prisma.user.findUniqueOrThrow({
      where: { username: "nik" },
    });
    expect(passwordHash).toMatch(/^\$argon2id\$/);
  });

  test("saves the username and email in lowercase", async () => {
    await signup({ ...NIK, username: " Nik ", email: "NIK@Example.com" });
    expect(
      await api.prisma.user.findFirst({
        select: { username: true, email: true },
      }),
    ).toEqual({ username: "nik", email: "nik@example.com" });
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

  test("refuses a taken username, ignoring case", async () => {
    await signup();
    const response = await signup({
      ...NIK,
      username: "NIK",
      email: "other@example.com",
    });
    expect(response.status).toBe(409);
    expect(await fieldErrors(response)).toEqual({
      username: "This username is taken.",
    });
  });

  test("doesn't reveal that an email has an account", async () => {
    await signup();
    const response = await signup({
      ...NIK,
      username: "other",
      email: "Nik@Example.com",
    });
    // The same answer as a new sign-up...
    expect(response.status).toBe(202);
    expect(await response.text()).toBe("");
    // ...but no second account, and the owner hears about the attempt.
    expect(await api.prisma.user.count()).toBe(1);
    expect(lastMailTo(api, NIK.email)?.subject).toBe(
      "Sign-up attempt on Tabber",
    );
  });

  test("unconfirmed accounts free their name and email after 7 days", async () => {
    await signup();
    const again = { ...NIK, email: "other@example.com" };
    expect((await signup(again)).status).toBe(409);

    await api.prisma.user.updateMany({
      data: { createdAt: new Date(Date.now() - 8 * DAY) },
    });
    expect((await signup(again)).status).toBe(202);
    const users = await api.prisma.user.findMany();
    expect(users.map((user) => user.email)).toEqual(["other@example.com"]);
  });

  test("confirmed accounts keep their name forever", async () => {
    await createAccount(api);
    await api.prisma.user.updateMany({
      data: { createdAt: new Date(Date.now() - 365 * DAY) },
    });
    const response = await signup({ ...NIK, email: "other@example.com" });
    expect(response.status).toBe(409);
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
  test("works with the username or the email, in any case", async () => {
    await createAccount(api);
    for (const name of ["nik", "NIK", "nik@example.com", "Nik@Example.com"]) {
      const response = await logIn(api, name);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        id: expect.any(String),
        username: "nik",
        email: "nik@example.com",
        displayName: null,
        avatarUrl: null,
        createdAt: expect.any(String),
      });
      const setCookie = sessionSetCookie(response);
      expect(setCookie).toMatch(/HttpOnly/);
      expect(setCookie).toMatch(/Secure/);
      expect(setCookie).toMatch(/SameSite=Lax/);
    }
  });

  test("gives the same answer for a wrong password and an unknown user", async () => {
    await createAccount(api);
    const wrongPassword = await logIn(api, "nik", "wrong password");
    const unknownUser = await logIn(api, "nobody");
    expect(wrongPassword.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(await wrongPassword.json()).toEqual(await unknownUser.json());
    expect(sessionSetCookie(wrongPassword)).toBeUndefined();
  });

  test("an unconfirmed account gets a new link instead", async () => {
    await signup();
    const firstLink = tokenFromLastMail(api, NIK.email, "/verify-email");

    // A wrong password gets the usual answer and no email, so this doesn't
    // reveal that the account exists.
    expect((await logIn(api, "nik", "wrong password")).status).toBe(401);
    expect(api.mail).toHaveLength(1);

    const response = await logIn(api);
    expect(response.status).toBe(403);
    expect(sessionSetCookie(response)).toBeUndefined();
    const newLink = tokenFromLastMail(api, NIK.email, "/verify-email");
    expect(newLink).not.toBe(firstLink);

    // Only the newest link works.
    const verify = (token: string) =>
      api.fetch("/auth/verify-email", postJson({ token }));
    expect((await verify(firstLink)).status).toBe(400);
    expect((await verify(newLink)).status).toBe(204);
    expect((await logIn(api)).status).toBe(200);
  });
});

describe("sessions", () => {
  test("/me needs a session", async () => {
    expect((await me()).status).toBe(401);
    expect((await me("session=made-up")).status).toBe(401);
  });

  test("/me returns the logged-in user", async () => {
    const cookie = await loggedIn();
    expect(await (await me(cookie)).json()).toMatchObject({ username: "nik" });
  });

  test("log out ends the session", async () => {
    const cookie = await loggedIn();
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
    const cookie = await loggedIn();
    const token = cookie.slice("session=".length);
    const [session] = await api.prisma.session.findMany();
    expect(session.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(session.tokenHash).not.toBe(token);
  });

  test("an expired session is refused and deleted", async () => {
    const cookie = await loggedIn();
    await api.prisma.session.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await me(cookie)).status).toBe(401);
    expect(await api.prisma.session.count()).toBe(0);
  });

  test("a session with less than 15 days left is renewed", async () => {
    const cookie = await loggedIn();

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

  test("deleting a user deletes their sessions and email links", async () => {
    await loggedIn();
    await api.fetch("/auth/forgot-password", postJson({ email: NIK.email }));
    await expect.poll(() => api.prisma.emailToken.count()).toBe(1);
    await api.prisma.user.deleteMany();
    expect(await api.prisma.session.count()).toBe(0);
    expect(await api.prisma.emailToken.count()).toBe(0);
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
