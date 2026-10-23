import { Global, Module } from "@nestjs/common";

import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { GraphTransport } from "./graph.transport.js";
import { MailpitTransport } from "./mailpit.transport.js";
import { MAIL_TRANSPORT, MemoryTransport, type MailTransport } from "./transport.js";

/**
 * The one mail transport this process uses, chosen by MAIL_TRANSPORT.
 *
 * Global for the same reason as the config: delivery, the jobs and the tests
 * all reach for it, and it is a single object with no state worth scoping.
 */
@Global()
@Module({
  providers: [
    {
      provide: MAIL_TRANSPORT,
      inject: [ENV],
      useFactory: (env: Env): MailTransport => {
        switch (env.MAIL_TRANSPORT) {
          case "graph":
            return new GraphTransport({
              tenantId: env.MICROSOFT_TENANT_ID,
              clientId: env.MICROSOFT_CLIENT_ID,
              clientSecret: env.MICROSOFT_CLIENT_SECRET,
              mailbox: env.MICROSOFT_MAILBOX,
            });
          case "mailpit":
            return new MailpitTransport(env.MAILPIT_URL, env.MAIL_FROM_ADDRESS);
          case "memory":
            return new MemoryTransport();
        }
      },
    },
  ],
  exports: [MAIL_TRANSPORT],
})
export class MailModule {}
