import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

import { baseConfig } from "./base.mjs";

/**
 * Lint rules for React packages.
 *
 * The plugins are composed here rather than pulled in through a bundled
 * preset, so accessibility rules — a hard requirement for this product — stay
 * on a version we control.
 */
export const reactConfig = [
  ...baseConfig,
  { files: ["**/*.{ts,tsx}"], ...react.configs.flat.recommended },
  { files: ["**/*.{ts,tsx}"], ...react.configs.flat["jsx-runtime"] },
  reactHooks.configs.flat["recommended-latest"],
  jsxA11y.flatConfigs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    // Pinned rather than detected: version detection probes the filesystem on
    // every run, and is the code path that breaks under newer ESLint majors.
    settings: { react: { version: "19.3" } },
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      // Props are typed by TypeScript, so runtime prop-types are noise.
      "react/prop-types": "off",
    },
  },
];

export default reactConfig;
