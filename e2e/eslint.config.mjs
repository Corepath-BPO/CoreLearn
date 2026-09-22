import { baseConfig } from "@corelearn/config/eslint/base";

export default [
  { ignores: ["test-results/**", "playwright-report/**"] },
  ...baseConfig,
];
