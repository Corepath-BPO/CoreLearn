import { Global, Module } from "@nestjs/common";

import { loadEnv, type Env } from "./env.js";

/**
 * The parsed environment, available everywhere.
 *
 * An injection token rather than a class, because `Env` is a type inferred
 * from a zod schema and there is no class to inject by. That is a deliberate
 * trade: the alternative is a wrapper class whose only job is to be
 * injectable, and every read through it becomes `this.config.value.API_PORT`.
 *
 * Global, because almost everything needs some of it and threading a module
 * import through for a frozen object is ceremony.
 */
export const ENV = Symbol("corelearn.env");

@Global()
@Module({
  providers: [
    {
      provide: ENV,
      // Parsed once, here. A failure throws during module construction, which
      // means the process exits before it ever listens on a port.
      useFactory: (): Env => loadEnv(),
    },
  ],
  exports: [ENV],
})
export class ConfigModule {}
