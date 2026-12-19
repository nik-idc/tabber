// Reads the emails the e2e API saved instead of sending them
// (apps/api/scripts/e2e-server.ts).
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "@playwright/test";

const MAIL_DIR = join(import.meta.dirname, "../../api/.mail-e2e");

/** The newest email to an address with this subject, if any. */
async function findMail(to: string, subject: string): Promise<string | null> {
  const files = await readdir(MAIL_DIR).catch(() => []);
  // The file names start with the time, so sorting puts the newest last.
  for (const file of files.sort().reverse()) {
    const mail = await readFile(join(MAIL_DIR, file), "utf8");
    if (mail.startsWith(`To: ${to}\nSubject: ${subject}\n`)) return mail;
  }
  return null;
}

/**
 * Waits for an email and returns the link in it. The API sends emails in the
 * background, so one can arrive just after the page changes.
 */
export async function linkInEmail(
  to: string,
  subject: string,
): Promise<string> {
  let mail: string | null = null;
  await expect
    .poll(async () => (mail = await findMail(to, subject)), {
      message: `No email "${subject}" to ${to}`,
    })
    .not.toBeNull();
  const link = /https?:\/\/\S+/.exec(mail!)?.[0];
  if (!link) throw new Error(`The email "${subject}" has no link.`);
  return link;
}
