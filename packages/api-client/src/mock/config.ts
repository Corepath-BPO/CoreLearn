/**
 * What the dev toolbar controls.
 *
 * All of it exists so the four required states of every screen can be reviewed
 * without hand-editing data: switch persona, make requests slow enough to see
 * the skeletons, force the next request to fail, or make every list come back
 * empty.
 */

export type Persona = "LEARNER" | "NEW_LEARNER" | "INSTRUCTOR" | "ADMIN";

export type LatencyProfile = "fast" | "normal" | "slow";

/** Milliseconds. `normal` is the 150-600ms band the brief asks for. */
export const LATENCY_RANGES: Record<LatencyProfile, readonly [number, number]> = {
  fast: [0, 40],
  normal: [150, 600],
  slow: [1200, 2400],
};

export type MockConfig = {
  persona: Persona;
  latency: LatencyProfile;
  /**
   * Fails the next request only, then clears itself — so "show me the error
   * state" does not leave the whole app broken.
   */
  failNextRequest: boolean;
  /** Every list comes back empty, for reviewing empty states. */
  emptyMode: boolean;
};

export const DEFAULT_MOCK_CONFIG: MockConfig = {
  persona: "LEARNER",
  latency: "normal",
  failNextRequest: false,
  emptyMode: false,
};

export const PERSONA_LABELS: Record<Persona, string> = {
  LEARNER: "Learner",
  NEW_LEARNER: "Brand-new learner",
  INSTRUCTOR: "Instructor",
  ADMIN: "Admin",
};

const STORAGE_KEY = "corelearn.mock.config.v1";

/**
 * Persona and latency survive a reload.
 *
 * Without this, setting latency to slow and reloading would drop you back to
 * normal — and since skeletons only appear on a fresh mount, the slow setting
 * could never actually be observed, which is the one thing it is for.
 * `failNextRequest` is deliberately not persisted: a one-shot failure that
 * survived a reload would be a trap.
 */
function readPersisted(): Partial<MockConfig> {
  try {
    if (typeof window === "undefined") return {};
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<MockConfig>;
    return {
      ...(parsed.persona ? { persona: parsed.persona } : {}),
      ...(parsed.latency ? { latency: parsed.latency } : {}),
      ...(typeof parsed.emptyMode === "boolean" ? { emptyMode: parsed.emptyMode } : {}),
    };
  } catch {
    return {};
  }
}

function writePersisted(config: MockConfig): void {
  try {
    if (typeof window === "undefined") return;
    window.sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        persona: config.persona,
        latency: config.latency,
        emptyMode: config.emptyMode,
      }),
    );
  } catch {
    // Storage blocked. The in-memory config still works for this page view.
  }
}

/**
 * A tiny observable so the toolbar and the client share one config without
 * dragging a state library into the data layer.
 */
export class MockConfigStore {
  #config: MockConfig;
  #listeners = new Set<() => void>();

  constructor(initial: MockConfig = DEFAULT_MOCK_CONFIG) {
    this.#config = { ...initial, ...readPersisted() };
  }

  get(): MockConfig {
    return this.#config;
  }

  set(patch: Partial<MockConfig>): void {
    this.#config = { ...this.#config, ...patch };
    writePersisted(this.#config);
    for (const listener of this.#listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  /** Consumed by the client, so a forced failure applies exactly once. */
  takeForcedFailure(): boolean {
    if (!this.#config.failNextRequest) return false;
    this.set({ failNextRequest: false });
    return true;
  }
}
