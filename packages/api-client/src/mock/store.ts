import { buildSeed, MockStoreSchema, type MockStore } from "./seed";

/**
 * Session persistence for the mock store.
 *
 * Mutations have to survive a refresh or the mock stops feeling like an app:
 * completing a lesson, then reloading and finding it uncompleted, makes it
 * impossible to review a flow. sessionStorage rather than localStorage so
 * closing the tab gives you the pristine seed back.
 */

const STORAGE_KEY = "corelearn.mock.store.v1";

function canUseSessionStorage(): boolean {
  try {
    return typeof window !== "undefined" && window.sessionStorage !== undefined;
  } catch {
    // Private windows and blocked site data throw on access rather than
    // returning undefined.
    return false;
  }
}

export function loadStore(): MockStore {
  if (!canUseSessionStorage()) return buildSeed();

  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return buildSeed();

    // Checked rather than cast. We wrote it, so it is not hostile, but it is
    // not necessarily current: a snapshot outlives the code that wrote it, and
    // a contract that gains a field leaves every open tab holding data the new
    // schemas reject. That data survives JSON.parse intact and only fails at
    // the far end, where a client method validates on the way out and the app
    // renders "CoreLearn could not load" — a dead tab that a refresh does not
    // clear, because the refresh restores the same snapshot.
    const restored = MockStoreSchema.safeParse(JSON.parse(raw));
    if (restored.success) return restored.data;

    // Dropped rather than kept: the alternative to losing a session of mock
    // edits is a page that cannot be opened at all.
    window.sessionStorage.removeItem(STORAGE_KEY);
    return buildSeed();
  } catch {
    return buildSeed();
  }
}

export function saveStore(store: MockStore): void {
  if (!canUseSessionStorage()) return;

  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Quota exceeded or storage blocked. The in-memory store still works for
    // this page view, which is the important part.
  }
}

export function resetStore(): MockStore {
  if (canUseSessionStorage()) {
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing to do; the fresh seed below is what matters.
    }
  }
  return buildSeed();
}

export type { MockStore };
