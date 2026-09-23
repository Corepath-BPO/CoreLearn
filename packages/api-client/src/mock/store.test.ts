// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";

import { buildSeed } from "./seed";
import { loadStore, saveStore } from "./store";

/**
 * What happens to a snapshot that outlives the contract that shaped it.
 *
 * The store is persisted so mock edits survive a refresh. The cost is that the
 * data in a tab is older than the code reading it, and a contract that gains a
 * required field turns every open tab into "CoreLearn could not load" — a page
 * a refresh cannot fix, because the refresh restores the same snapshot.
 */

const KEY = "corelearn.mock.store.v1";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const global = globalThis as unknown as { window?: { sessionStorage: StorageLike } };

/** A sessionStorage good enough for loadStore, since the tests run in node. */
function stubStorage(initial?: string): Map<string, string> {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(KEY, initial);

  global.window = {
    sessionStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value);
      },
      removeItem: (key: string) => {
        data.delete(key);
      },
    },
  };

  return data;
}

afterEach(() => {
  delete global.window;
});

describe("loadStore", () => {
  it("restores a snapshot written by the current code", () => {
    const seeded = buildSeed();
    stubStorage(JSON.stringify(seeded));

    const restored = loadStore();

    expect(restored.tenant.id).toBe(seeded.tenant.id);
    expect(restored.users).toHaveLength(seeded.users.length);
    expect(restored.courses).toHaveLength(seeded.courses.length);
  });

  it("round-trips through saveStore", () => {
    stubStorage();
    const seeded = buildSeed();

    saveStore(seeded);

    expect(loadStore().tenant.id).toBe(seeded.tenant.id);
  });

  it("discards a snapshot missing a field the contract now requires", () => {
    // Exactly the shape of a tab seeded before Tenant gained productName.
    const stale = JSON.parse(JSON.stringify(buildSeed())) as {
      tenant: Record<string, unknown>;
    };
    delete stale.tenant.productName;

    const data = stubStorage(JSON.stringify(stale));
    const restored = loadStore();

    expect(restored.tenant.productName, "fell back to a fresh seed").not.toBeUndefined();
    expect(data.get(KEY), "and dropped the snapshot it could not use").toBeUndefined();
  });

  it("discards a snapshot whose enum values have since changed", () => {
    const stale = JSON.parse(JSON.stringify(buildSeed())) as {
      users: { preferences: { theme: string } }[];
    };
    const first = stale.users[0];
    if (!first) throw new Error("the seed is expected to have users");
    first.preferences.theme = "SYSTEM";

    stubStorage(JSON.stringify(stale));

    expect(loadStore().users[0]?.preferences.theme).toBe("system");
  });

  it("falls back to a seed when the snapshot is not JSON at all", () => {
    stubStorage("{ truncated");

    expect(loadStore().tenant.id).toBe(buildSeed().tenant.id);
  });

  it("builds a seed when there is no storage to read", () => {
    expect(loadStore().tenant.id).toBe(buildSeed().tenant.id);
  });
});
