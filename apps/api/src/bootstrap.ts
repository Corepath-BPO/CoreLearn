import { VersioningType, type INestApplication } from "@nestjs/common";
import { type NestExpressApplication } from "@nestjs/platform-express";
import { type Request, type Response } from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";

import { type Env } from "./config/env.js";

/**
 * Everything that turns a Nest application into *this* API.
 *
 * Separated from main.ts so the integration tests configure the app by calling
 * the same function rather than by repeating it. A test that sets up its own
 * prefix, its own cookie parser and its own versioning is a test of an
 * application that does not exist — and the mistakes it would miss are exactly
 * the ones worth catching, because they live in this configuration.
 */
export async function configureApp(
  app: NestExpressApplication,
  env: Env,
): Promise<INestApplication> {
  /*
   * Signed cookies, using SESSION_SECRET. A cookie that has been truncated,
   * guessed or hand-written fails the signature check and never reaches a
   * database lookup, which makes session guessing free to reject.
   */
  app.use(cookieParser(env.SESSION_SECRET));

  /*
   * helmet's defaults, minus the content security policy. A CSP on a JSON API
   * protects nothing — there is no document to inject into — and the default
   * blocks the browser from rendering error pages in development. The CSP
   * that matters belongs on the Next apps, which serve the HTML.
   */
  app.use(helmet({ contentSecurityPolicy: false }));

  /*
   * Exact origins, with credentials. The session is a cookie, so every
   * browser request is cross-origin with credentials — and a wildcard origin
   * is invalid in that combination. Browsers reject it, which surfaces as a
   * CORS error and gets misdiagnosed as a cookie problem.
   */
  app.enableCors({
    origin: env.CORS_ORIGINS,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    maxAge: 86_400,
  });

  /*
   * /api/v1/... — the prefix the client already expects.
   *
   * URI versioning rather than a header: a version in the path is visible in
   * a log, in an address bar and in a support conversation, and something in
   * front of the application can route on it.
   *
   * Health is excluded from both, liveness and readiness. Excluding it from
   * the prefix alone is not enough — versioning would still put it at
   * /v1/health, and the probe asks for /health. So is the proxy's certificate
   * question, /tls/ask, which is for the server's edge proxy and not routed
   * from outside (DECISIONS 223, 225).
   */
  app.setGlobalPrefix("api", { exclude: ["health", "health/ready", "tls/ask"] });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });

  // Trust the proxy in front of us, so req.ip is the client rather than the
  // load balancer — which is what the rate limiter buckets on.
  app.set("trust proxy", 1);

  /*
   * Express defaults to 100kb, which is plenty for JSON but not for the logo
   * upload: that arrives as a base64 data URL and the contract caps those at
   * 256KB, which needs room for the encoding overhead on top.
   *
   * Neither parser inflates. By default body-parser decompresses a gzip,
   * deflate or Brotli body before reading it, and it runs ahead of every
   * guard — so anybody who can reach the API, signed in or not, can hand
   * bytes straight to zlib. CVE-2026-111497 made that remote code execution
   * on an unpatched Node. Nothing CoreLearn sends compresses a request, so a
   * compressed one is refused with a 415 instead. urlencoded is named here,
   * with Nest's own `extended`, only so that Nest does not mount its default,
   * which inflates. See docs/DECISIONS.md 206.
   */
  app.useBodyParser("json", { limit: "1mb", inflate: false });
  app.useBodyParser("urlencoded", { extended: true, inflate: false });

  /*
   * Mounts Nest's router. Everything registered after this sits behind every
   * real route, which is what the fallback below needs.
   */
  await app.init();

  /*
   * Unmatched paths answer with JSON too.
   *
   * Anything under Nest's prefix gets the ApiError shape from the exception
   * filter. A path outside it — /favicon.ico, a probe for /wp-login.php, a
   * typo — never enters Nest and falls through to Express's default handler,
   * which replies with an HTML error page. A client that asked for JSON then
   * fails on a syntax error instead of reading a 404.
   */
  app.use((_request: Request, response: Response) => {
    response.status(404).json({
      code: "NOT_FOUND",
      message: "That page does not exist.",
    });
  });

  /*
   * Shut down on SIGTERM rather than being killed: in-flight requests finish,
   * onApplicationShutdown runs, and the database pool closes cleanly.
   */
  app.enableShutdownHooks();

  return app;
}
