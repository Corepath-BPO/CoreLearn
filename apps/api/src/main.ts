import "reflect-metadata";

import { config } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { type NestExpressApplication } from "@nestjs/platform-express";
import { Logger as PinoLogger } from "nestjs-pino";

import { AppModule } from "./app.module.js";
import { configureApp } from "./bootstrap.js";
import { ENV } from "./config/config.module.js";
import { type Env } from "./config/env.js";

/*
 * Before anything reads process.env. One .env at the repo root, next to the
 * compose file describing the database it points at.
 *
 * `__dirname` does not exist here — this is an ES module, because NestJS 12 is
 * ESM-only and there is no CommonJS build of it to import. Derived from
 * import.meta.url instead.
 */
const here = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(here, "../../../.env") });

async function bootstrap(): Promise<void> {
  // Typed as the Express application rather than the generic one, because
  // `useBodyParser` and `set("trust proxy")` are Express-specific and do not
  // exist on INestApplication.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Buffered until the pino logger is attached below, so startup lines are
    // formatted the same way as everything after them.
    bufferLogs: true,
  });

  app.useLogger(app.get(PinoLogger));

  const env = app.get<Env>(ENV);

  // Everything that makes this *this* API lives in configureApp, so the
  // integration tests exercise the same configuration rather than their own.
  await configureApp(app, env);

  /*
   * Node ends any request still arriving after five minutes. A gigabyte of
   * lesson video on an ordinary office uplink takes longer than that, so the
   * whole-request limit is thirty minutes. Slow-header attacks are still cut
   * off by headersTimeout, which is unchanged. See docs/DECISIONS.md 199.
   */
  app.getHttpServer().requestTimeout = 30 * 60_000;

  await app.listen(env.API_PORT);

  new Logger("Bootstrap").log(
    `CoreLearn API listening on http://localhost:${String(env.API_PORT)}/api/v1`,
  );
}

void bootstrap();
