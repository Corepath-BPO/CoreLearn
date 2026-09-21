/**
 * @corelearn/contracts — the single source of truth for every entity and
 * every request/response shape.
 *
 * Milestone 0 defines the primitives and enums. The full entity schemas from
 * the domain model land in M2 alongside MockApiClient, and the same schemas
 * are reused by NestJS (via nestjs-zod) in phase 2.
 */
export * from "./primitives";
export * from "./enums";
