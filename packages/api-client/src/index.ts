/**
 * @corelearn/api-client — the seam between screens and data.
 *
 * Screens import the hooks. The hooks call whichever ApiClient the provider
 * supplied: MockApiClient in phase 1, HttpApiClient in phase 2. Nothing above
 * the hooks knows the difference, which is what makes the phase 2 swap a
 * provider change rather than a rewrite.
 */
export type { ApiClient, ClientView, UploadOptions } from "./client";
export * from "./errors";
export * from "./resources";
export * from "./query-keys";
export * from "./provider";
export * from "./hooks";
export * from "./console";

export { HttpApiClient } from "./http/http-client";
export { HttpTransport } from "./http/transport";
export { MockApiClient } from "./mock/mock-client";
export {
  DEFAULT_MOCK_CONFIG,
  LATENCY_RANGES,
  MockConfigStore,
  PERSONA_LABELS,
  type LatencyProfile,
  type MockConfig,
  type Persona,
} from "./mock/config";
export { buildSeed, SEED_LEVELS, type MockStore } from "./mock/seed";
export { resetStore } from "./mock/store";
