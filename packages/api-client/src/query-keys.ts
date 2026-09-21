import { API_RESOURCES, type ApiResource } from "./resources";

/** Root segment so every CoreLearn key is invalidatable in one call. */
export const QUERY_KEY_ROOT = "corelearn" as const;

/**
 * Root of the query-key factory. Each resource gets a stable prefix here;
 * the per-operation keys (`courses.detail(slug)`, `enrollments.list(filters)`,
 * and so on) are added in M2 next to the hooks that use them.
 */
export const queryKeys = {
  all: [QUERY_KEY_ROOT] as const,
  resource: (resource: ApiResource) => [QUERY_KEY_ROOT, resource] as const,
} as const;

export type QueryKeyRoot = readonly [typeof QUERY_KEY_ROOT];
export type ResourceQueryKey = readonly [typeof QUERY_KEY_ROOT, ApiResource];

export { API_RESOURCES, type ApiResource };
