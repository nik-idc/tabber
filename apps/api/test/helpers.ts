import type { AddressInfo } from "node:net";
import type { INestApplication } from "@nestjs/common";
import type { Server } from "node:http";
import { assertTestDatabase } from "../scripts/test-database.ts";
import { createApp } from "../src/app.setup.js";
import { PrismaService } from "../src/prisma/prisma.service.js";

/** A running copy of the API on a free port, with its database client. */
export interface TestApp {
  app: INestApplication;
  prisma: PrismaService;
  /** Sends a request to the API. `path` starts after `/api`. */
  fetch(path: string, init?: RequestInit): Promise<Response>;
  /** Empties every table. */
  clearDatabase(): Promise<void>;
}

export async function startTestApp(): Promise<TestApp> {
  const app = await createApp({ logger: false });
  // Port 0: the system picks a free port.
  await app.listen(0);
  const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
  const prisma = app.get(PrismaService);

  return {
    app,
    prisma,
    fetch: (path, init) => fetch(`http://localhost:${port}/api${path}`, init),
    clearDatabase: async () => {
      assertTestDatabase(process.env.DATABASE_URL ?? "");
      // CASCADE also empties the tables that point to users.
      await prisma.$executeRaw`TRUNCATE users CASCADE`;
    },
  };
}

/** A JSON POST request. */
export function postJson(body: unknown, cookie?: string): RequestInit {
  return {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body),
  };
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
