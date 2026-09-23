import { baseConfig } from "@corelearn/config/eslint/base";

export default [
  ...baseConfig,
  {
    // vitest.config.ts is not part of the TypeScript project — it configures
    // the test runner rather than being compiled by it — so the type-aware
    // rules have no program to check it against.
    ignores: ["dist/**", "vitest.config.ts"],
  },
  {
    /*
     * Response bodies in the integration tests.
     *
     * supertest types `.body` as `any`, and there is no way around that short
     * of wrapping every assertion. Where the body is a contract, these tests
     * already parse it through the contract's own schema — which is a stronger
     * check than the lint rule, because it validates the whole shape rather
     * than one property access. What is left is assertions on error bodies and
     * on list envelopes, where `any` is the honest type of what came back over
     * the wire.
     */
    files: ["**/*.test.ts"],
    rules: {
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-call": "off",
    },
  },
  {
    rules: {
      /*
       * NestJS controllers and providers are classes whose methods do not use
       * `this` when the work is delegated to an injected service — which is
       * most of them, and is the shape we want. The rule would push logic back
       * into controllers to satisfy itself.
       */
      "@typescript-eslint/class-methods-use-this": "off",
    },
  },
];
