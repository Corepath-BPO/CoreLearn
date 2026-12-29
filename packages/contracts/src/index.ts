/**
 * @corelearn/contracts — the single source of truth for every entity and
 * every request/response shape.
 *
 * Types are always inferred with `z.infer`; there are no hand-written
 * duplicates anywhere in the monorepo, so changing a schema is a type error at
 * every call site. The same schemas are reused by NestJS via nestjs-zod in
 * phase 2, and MockApiClient parses every response through them today — which
 * is what stops the mock data from drifting away from the contracts.
 */
export * from "./primitives";
export * from "./enums";
export * from "./org";
export * from "./course";
export * from "./page";
export * from "./completion";
export * from "./rollup";
export * from "./completion-sentence";
export * from "./course-templates";
export * from "./page-rules";
export * from "./publish";
export * from "./outline";
export * from "./survey";
export * from "./assessment";
export * from "./enrollment";
export * from "./todo";
export * from "./engagement";
export * from "./files";
export * from "./course-import";
export * from "./signup";
export * from "./console";
export * from "./organisation";
export * from "./auth";
export * from "./front-door";
export * from "./reports";
export * from "./requests";
export * from "./views";
export * from "./csv";
export * from "./report-export";
