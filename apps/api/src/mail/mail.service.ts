import { Injectable, Logger } from "@nestjs/common";
import { MailTransport, type Mail } from "./mail.js";

/** Sends emails through whichever transport the app was given. */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly transport: MailTransport) {}

  /**
   * Starts sending and returns at once, without waiting for the result.
   * Responses then take the same time whether or not an email went out, and
   * a slow mail server doesn't slow the API down. Failures are logged.
   */
  sendInBackground(mail: Mail): void {
    this.transport.send(mail).catch((error: unknown) => {
      this.logger.error(`Sending "${mail.subject}" failed`, error);
    });
  }
}
