import { baseConfig } from "@corelearn/config/eslint/base";

/** Root-level config: lints the repo scripts. Apps and packages own their own. */
export default [
  {
    ignores: ["apps/**", "packages/**"],
  },
  ...baseConfig,
];
