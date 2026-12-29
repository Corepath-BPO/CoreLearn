// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { FEATURE_OFF } from "@corelearn/contracts";

import { ApiClientError } from "../errors";
import { MockConfigStore, type Persona } from "./config";
import { MockApiClient } from "./mock-client";
import { buildSeed } from "./seed";

/**
 * Exporting a report on the mock refuses what the API refuses (DECISIONS
 * 316): somebody without `report:export`, and an organisation whose plan has
 * no export. Otherwise it makes the same file.
 */

function client(persona: Persona) {
  const config = new MockConfigStore({
    persona,
    latency: "fast",
    failNextRequest: false,
    emptyMode: false,
  });
  return new MockApiClient(config);
}

/** A mock whose organisation has export switched off, as staff would. */
function withExportOff() {
  const store = buildSeed();
  store.tenant = {
    ...store.tenant,
    features: { ...store.tenant.features, reportsExport: false },
  };
  const raw = JSON.stringify(store);
  vi.stubGlobal("window", {
    sessionStorage: {
      getItem: () => raw,
      setItem: () => undefined,
      removeItem: () => undefined,
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

async function refusal(promise: Promise<unknown>): Promise<ApiClientError> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(ApiClientError);
  return error as ApiClientError;
}

describe("exporting a report, on the mock", () => {
  it("gives an administrator the file the API would", async () => {
    const api = client("ADMIN");
    const { fileName, data } = await api.reports.exportCsv("learner-progress", "30d");
    expect(fileName).toBe("learner-progress-30d.csv");
    // The byte-order mark, as bytes: `Blob.text()` decodes it away.
    const bytes = new Uint8Array(await data.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = await data.text();
    expect(text.split("\r\n")[0]).toBe(
      "First name,Last name,Email,Groups,Assigned,Finished",
    );
    const rows = await api.reports.learnerProgress("30d");
    expect(text.trimEnd().split("\r\n")).toHaveLength(1 + rows.length);
  });

  it("refuses an instructor, who may view reports but not export them", async () => {
    const api = client("INSTRUCTOR");
    await expect(api.reports.courseCompletion("30d")).resolves.toBeDefined();
    const error = await refusal(api.reports.exportCsv("course-completion", "30d"));
    expect(error.status).toBe(403);
  });

  it("refuses an administrator with FEATURE_OFF when export is not in the plan", async () => {
    withExportOff();
    const api = client("ADMIN");
    const error = await refusal(api.reports.exportCsv("learner-progress", "30d"));
    expect(error.status).toBe(403);
    expect(error.code).toBe(FEATURE_OFF);
  });
});
