import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import { type AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { POST } from "./route";

/**
 * The upload route against a stand-in API: what arrives has to be all of it.
 * The rewrite it replaces for this path stopped at 10MB, so the body here is
 * bigger than that.
 */

let server: Server;
let received: { url: string; headers: IncomingHttpHeaders; bytes: number } | null = null;

beforeAll(async () => {
  server = createServer((request, response) => {
    let bytes = 0;
    request.on("data", (chunk: Buffer) => {
      bytes += chunk.length;
    });
    request.on("end", () => {
      received = { url: request.url ?? "", headers: request.headers, bytes };
      response.writeHead(201, {
        "content-type": "application/json",
        connection: "close",
      });
      response.end(JSON.stringify({ bytes }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  vi.stubEnv("NEXT_PUBLIC_API_URL", `http://127.0.0.1:${String(port)}/api/v1/`);
});

afterAll(() => {
  vi.unstubAllEnvs();
  server.close();
});

describe("the upload route", () => {
  it("streams the whole body to the API, with what it needs to know who is asking", async () => {
    const body = new Uint8Array(12 * 1024 * 1024);
    const response = await POST(
      new Request("http://northwind.localhost:3001/api/v1/files?purpose=LESSON_VIDEO", {
        method: "POST",
        body,
        headers: {
          host: "northwind.localhost:3001",
          cookie: "session=abc",
          "content-type": "multipart/form-data; boundary=x",
          "x-forwarded-for": "203.0.113.9",
        },
      }),
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ bytes: body.length });
    expect(received?.url).toBe("/api/v1/files?purpose=LESSON_VIDEO");
    expect(received?.headers).toMatchObject({
      cookie: "session=abc",
      "content-type": "multipart/form-data; boundary=x",
      "x-forwarded-host": "northwind.localhost:3001",
      "x-forwarded-for": "203.0.113.9",
    });
    // A hop-by-hop header from the API is not passed on as the response's own.
    expect(response.headers.get("connection")).toBeNull();
  });

  it("is not there on the mock, where nothing is uploaded over HTTP", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "");
    const response = await POST(
      new Request("http://localhost:3001/api/v1/files", { method: "POST", body: "x" }),
    );
    expect(response.status).toBe(404);
  });
});
