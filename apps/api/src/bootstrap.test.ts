import "reflect-metadata";

import { brotliCompressSync, gzipSync } from "node:zlib";

import { Body, Controller, Module, Post, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { type NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { configureApp } from "./bootstrap.js";
import { type Env } from "./config/env.js";

/**
 * Compressed request bodies are refused before anything decompresses them.
 *
 * Against a one-route application configured by the real configureApp, not
 * against AppModule: what is checked is the body parsers that configureApp
 * mounts, and those sit in front of every route alike — including sign-in,
 * which nobody needs to be signed in to reach. So this needs no database, and
 * it runs where Docker does not. See docs/DECISIONS.md 206.
 */

@Controller("echo")
class EchoController {
  @Post()
  echo(@Body() body: unknown): unknown {
    return body;
  }
}

@Module({ controllers: [EchoController] })
class EchoModule {}

const ENV = {
  SESSION_SECRET: "a-test-secret-that-is-long-enough-to-pass",
  CORS_ORIGINS: [],
} as unknown as Env;

const BODY = JSON.stringify({ email: "learner@example.com" });

let app: INestApplication;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [EchoModule] }).compile();
  app = await configureApp(
    moduleRef.createNestApplication<NestExpressApplication>({ logger: false }),
    ENV,
  );
});

afterAll(async () => {
  await app.close();
});

describe("request bodies", () => {
  it("reads an uncompressed JSON body", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/v1/echo")
      .set("Content-Type", "application/json")
      .send(BODY);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ email: "learner@example.com" });
  });

  it.each([
    ["br", brotliCompressSync],
    ["gzip", gzipSync],
  ])("refuses a %s-compressed JSON body", async (encoding, compress) => {
    const response = await request(app.getHttpServer())
      .post("/api/v1/echo")
      .set("Content-Type", "application/json")
      .set("Content-Encoding", encoding)
      .send(compress(Buffer.from(BODY)));

    expect(response.status).toBe(415);
  });

  // Nest mounts an inflating urlencoded parser of its own unless one is named,
  // so this is the check that configureApp named it.
  it("refuses a Brotli-compressed form body", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/v1/echo")
      .set("Content-Type", "application/x-www-form-urlencoded")
      .set("Content-Encoding", "br")
      .send(brotliCompressSync(Buffer.from("email=learner%40example.com")));

    expect(response.status).toBe(415);
  });
});
