import { Global, Module } from "@nestjs/common";
import { FileTransport } from "./file-transport.js";
import { MailTransport } from "./mail.js";
import { MailService } from "./mail.service.js";
import { MemoryTransport } from "./memory-transport.js";

/**
 * Email. `MAIL_TRANSPORT` picks how emails leave the app:
 * - `file` (the default): saved in the `MAIL_DIR` folder, `.mail` if unset.
 * - `memory`: kept in a list, for the API tests.
 * A real email service gets added when the app is deployed.
 */
@Global()
@Module({
  providers: [
    MailService,
    {
      provide: MailTransport,
      useFactory: (): MailTransport => {
        const transport = process.env.MAIL_TRANSPORT ?? "file";
        if (transport === "memory") return new MemoryTransport();
        if (transport === "file") {
          return new FileTransport(process.env.MAIL_DIR ?? ".mail");
        }
        throw new Error(`Unknown MAIL_TRANSPORT: ${transport}`);
      },
    },
  ],
  exports: [MailService, MailTransport],
})
export class MailModule {}
