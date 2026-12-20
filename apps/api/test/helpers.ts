import { rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import type { INestApplication } from "@nestjs/common";
import type { Server } from "node:http";
import { assertTestDatabase } from "../scripts/test-database.ts";
import { createApp } from "../src/app.setup.js";
import type { Mail } from "../src/mail/mail.js";
import { MailTransport } from "../src/mail/mail.js";
import type { MemoryTransport } from "../src/mail/memory-transport.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import type { DiskStorage } from "../src/storage/disk-storage.js";
import { FileStorage } from "../src/storage/file-storage.js";

export const NIK = {
  username: "nik",
  email: "nik@example.com",
  password: "a long password",
};

/** A running copy of the API on a free port, with its database client. */
export interface TestApp {
  app: INestApplication;
  prisma: PrismaService;
  /** Sends a request to the API. `path` starts after `/api`. */
  fetch(path: string, init?: RequestInit): Promise<Response>;
  /** Emails the app sent, oldest first. */
  mail: Mail[];
  /** Where uploaded files are kept. */
  files: DiskStorage;
  /** Empties every table, the list of sent emails, and the files folder. */
  reset(): Promise<void>;
}

export async function startTestApp(): Promise<TestApp> {
  const app = await createApp({ logger: false });
  // Port 0: the system picks a free port.
  await app.listen(0);
  const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
  const prisma = app.get(PrismaService);
  // MAIL_TRANSPORT is "memory" in the tests (vitest.config.ts).
  const mail = (app.get(MailTransport) as MemoryTransport).sent;
  // STORAGE_DIR is a test folder (vitest.config.ts).
  const files = app.get(FileStorage) as DiskStorage;

  return {
    app,
    prisma,
    fetch: (path, init) => fetch(`http://localhost:${port}/api${path}`, init),
    mail,
    files,
    reset: async () => {
      assertTestDatabase(process.env.DATABASE_URL ?? "");
      // CASCADE also empties the tables that point to users.
      await prisma.$executeRaw`TRUNCATE users CASCADE`;
      mail.length = 0;
      await rm(files.folder, { recursive: true, force: true });
    },
  };
}

/** A request with a JSON body, such as `sendJson("PATCH", { title })`. */
export function sendJson(
  method: string,
  body: unknown,
  cookie?: string,
): RequestInit {
  return {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body),
  };
}

/** A JSON POST request. */
export function postJson(body: unknown, cookie?: string): RequestInit {
  return sendJson("POST", body, cookie);
}

/** The `Set-Cookie` header for the session cookie, if the response has one. */
export function sessionSetCookie(response: Response): string | undefined {
  return response.headers
    .getSetCookie()
    .find((header) => header.startsWith("session="));
}

/** The `name=value` part of the session cookie, to send back as `Cookie`. */
export function sessionCookie(response: Response): string {
  const header = sessionSetCookie(response);
  if (!header) throw new Error("The response sets no session cookie.");
  return header.split(";")[0];
}

/** The per-field messages of a 400 or 409 answer. */
export async function fieldErrors(
  response: Response,
): Promise<Record<string, string>> {
  const body = (await response.json()) as { errors?: Record<string, string> };
  return body.errors ?? {};
}

/** The newest email sent to an address. */
export function lastMailTo(api: TestApp, to: string): Mail | undefined {
  return api.mail.findLast((mail) => mail.to === to);
}

/** The token in an email's link to `path`, such as "/verify-email". */
export function linkToken(mail: Mail, path: string): string {
  const match = new RegExp(`${path}\\?token=([\\w-]+)`).exec(mail.text);
  if (!match) throw new Error(`The email has no ${path} link.`);
  return match[1];
}

/** The token in the link of the newest email to an address. */
export function tokenFromLastMail(
  api: TestApp,
  to: string,
  path: string,
): string {
  const mail = lastMailTo(api, to);
  if (!mail) throw new Error(`No email was sent to ${to}.`);
  return linkToken(mail, path);
}

/** Signs up and clicks the confirmation link, so the account can log in. */
export async function createAccount(
  api: TestApp,
  account: typeof NIK = NIK,
): Promise<void> {
  await api.fetch("/auth/signup", postJson(account));
  const token = tokenFromLastMail(api, account.email, "/verify-email");
  const response = await api.fetch("/auth/verify-email", postJson({ token }));
  if (response.status !== 204) throw new Error("Confirming the email failed.");
}

export function logIn(
  api: TestApp,
  login: string = NIK.username,
  password: string = NIK.password,
): Promise<Response> {
  return api.fetch("/auth/login", postJson({ login, password }));
}
