import { buildSeed, type MockStore } from "./seed";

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
    // Trusted input: we wrote it, and it is re-parsed through the contract
    // schemas on the way out of every client method anyway.
    return JSON.parse(raw) as MockStore;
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
