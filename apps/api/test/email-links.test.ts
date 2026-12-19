import { setTimeout as sleep } from "node:timers/promises";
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
  linkToken,
  logIn,
  NIK,
  postJson,
  sessionCookie,
  startTestApp,
  tokenFromLastMail,
  type TestApp,
} from "./helpers.js";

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

function verifyEmail(token: string) {
  return api.fetch("/auth/verify-email", postJson({ token }));
}
function forgotPassword(email: string) {
  return api.fetch("/auth/forgot-password", postJson({ email }));
}
function resetPassword(token: string, password: string) {
  return api.fetch("/auth/reset-password", postJson({ token, password }));
}
const RESET_SUBJECT = "Reset your Tabber password";

/** Asks for a reset link and waits for its email. Returns the token. */
async function resetToken(email: string = NIK.email): Promise<string> {
  const resetMails = () =>
    api.mail.filter(
      (mail) => mail.to === NIK.email && mail.subject === RESET_SUBJECT,
    );
  const before = resetMails().length;
  expect((await forgotPassword(email)).status).toBe(202);
  // The email is sent after the response (see AuthService.forgotPassword).
  // Waits for a new one, so an older reset email can't count.
  await expect.poll(() => resetMails().length).toBe(before + 1);
  return linkToken(resetMails().at(-1)!, "/reset-password");
}

describe("confirming an email", () => {
  test("the link confirms the email once", async () => {
    await api.fetch("/auth/signup", postJson(NIK));
    const token = tokenFromLastMail(api, NIK.email, "/verify-email");

    expect((await verifyEmail(token)).status).toBe(204);
    const user = await api.prisma.user.findFirstOrThrow();
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);

    const again = await verifyEmail(token);
    expect(again.status).toBe(400);
    expect(await again.json()).toMatchObject({
      message: "This link has expired or was already used.",
    });
  });

  test("an expired link is refused", async () => {
    await api.fetch("/auth/signup", postJson(NIK));
    const token = tokenFromLastMail(api, NIK.email, "/verify-email");
    await api.prisma.emailToken.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await verifyEmail(token)).status).toBe(400);
  });

  test("a made-up or missing token is refused", async () => {
    expect((await verifyEmail("made-up")).status).toBe(400);
    expect((await api.fetch("/auth/verify-email", postJson({}))).status).toBe(
      400,
    );
  });
});

describe("resetting a password", () => {
  test("emails a link that works for 1 hour", async () => {
    await createAccount(api);
    // The email is matched in any case.
    await resetToken("NIK@example.com");
    const [token] = await api.prisma.emailToken.findMany();
    expect(token.purpose).toBe("RESET_PASSWORD");
    const hour = 60 * 60 * 1000;
    // Within a second: the two dates come from different clocks (Node and
    // Postgres), a few milliseconds apart.
    const lifetime = token.expiresAt.getTime() - token.createdAt.getTime();
    expect(Math.abs(lifetime - hour)).toBeLessThan(1000);
  });

  test("gives the same answer for an unknown email, and sends nothing", async () => {
    const response = await forgotPassword("nobody@example.com");
    expect(response.status).toBe(202);
    expect(await response.text()).toBe("");
    // The work happens after the response, so give it time to finish.
    await sleep(200);
    expect(api.mail).toEqual([]);
  });

  test("sets the new password and logs in", async () => {
    await createAccount(api);
    const response = await resetPassword(await resetToken(), "a new password");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ username: "nik" });
    const cookie = sessionCookie(response);
    const me = await api.fetch("/auth/me", { headers: { Cookie: cookie } });
    expect(me.status).toBe(200);

    expect((await logIn(api, "nik", NIK.password)).status).toBe(401);
    expect((await logIn(api, "nik", "a new password")).status).toBe(200);
  });

  test("logs out every other session", async () => {
    await createAccount(api);
    const oldCookie = sessionCookie(await logIn(api));
    await resetPassword(await resetToken(), "a new password");
    const me = await api.fetch("/auth/me", { headers: { Cookie: oldCookie } });
    expect(me.status).toBe(401);
  });

  test("the link works once", async () => {
    await createAccount(api);
    const token = await resetToken();
    expect((await resetPassword(token, "a new password")).status).toBe(200);
    expect((await resetPassword(token, "another password")).status).toBe(400);
  });

  test("an expired link is refused", async () => {
    await createAccount(api);
    const token = await resetToken();
    await api.prisma.emailToken.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await resetPassword(token, "a new password")).status).toBe(400);
  });

  test("a confirmation link can't reset a password", async () => {
    await api.fetch("/auth/signup", postJson(NIK));
    const token = tokenFromLastMail(api, NIK.email, "/verify-email");
    expect((await resetPassword(token, "a new password")).status).toBe(400);
  });

  test("checks the new password like sign-up does", async () => {
    await createAccount(api);
    const response = await resetPassword(await resetToken(), "short");
    expect(response.status).toBe(400);
    expect(await fieldErrors(response)).toEqual({
      password: "Use at least 8 characters.",
    });
  });

  test("also confirms the email", async () => {
    // The real owner of an email someone else signed up with can take the
    // account over this way.
    await api.fetch("/auth/signup", postJson(NIK));
    const response = await resetPassword(await resetToken(), "a new password");
    expect(response.status).toBe(200);
    const user = await api.prisma.user.findFirstOrThrow();
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
  });
});
