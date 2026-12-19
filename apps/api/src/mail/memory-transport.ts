import type { Mail, MailTransport } from "./mail.js";

/** For the API tests: keeps emails in a list the tests can read. */
export class MemoryTransport implements MailTransport {
  readonly sent: Mail[] = [];

  send(mail: Mail): Promise<void> {
    this.sent.push(mail);
    return Promise.resolve();
  }
}
