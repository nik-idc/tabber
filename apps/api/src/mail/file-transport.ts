import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Logger } from "@nestjs/common";
import type { Mail, MailTransport } from "./mail.js";

/**
 * For development: saves each email as a text file in a folder instead of
 * sending it, and prints it in the terminal.
 */
export class FileTransport implements MailTransport {
  private readonly logger = new Logger("Mail");
  private readonly folder: string;

  constructor(folder: string) {
    this.folder = resolve(folder);
  }

  async send(mail: Mail): Promise<void> {
    await mkdir(this.folder, { recursive: true });
    // Starts with the time, so the files sort from oldest to newest.
    const name = `${new Date().toISOString().replaceAll(":", "-")}-${crypto.randomUUID().slice(0, 8)}.txt`;
    const content = `To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}`;
    await writeFile(join(this.folder, name), content);
    this.logger.log(`Saved to ${join(this.folder, name)}\n${content}`);
  }
}
