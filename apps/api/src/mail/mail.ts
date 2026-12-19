/** One plain-text email. */
export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/**
 * Delivers emails. The app gets one of the versions below, chosen in
 * mail.module.ts. A class rather than an interface, because Nest needs a
 * real value to look a provider up by.
 */
export abstract class MailTransport {
  abstract send(mail: Mail): Promise<void>;
}
