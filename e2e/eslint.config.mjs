import globals from "globals";

import { baseConfig } from "@corelearn/config/eslint/base";

export default [
  { ignores: ["test-results/**", "playwright-report/**"] },
  ...baseConfig,
  {
    /*
     * The runner script is plain Node, not part of the TypeScript project —
     * so the base config turns type-aware rules off for it, and with them the
     * globals it was inferring. `process` is not a browser global.
     */
    files: ["**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
];
