import next from "@next/eslint-plugin-next";

import { reactConfig } from "./react.mjs";

/**
 * Lint rules for the Next.js apps.
 *
 * `eslint-config-next` is deliberately not used: it ships a vendored parser
 * that crashes on ESLint 10 (`scopeManager.addGlobals is not a function`).
 * Composing @next/eslint-plugin-next directly gives the same Core Web Vitals
 * rules without that constraint. See docs/DECISIONS.md.
 */
export const nextConfig = [
  ...reactConfig,
  next.configs["core-web-vitals"],
  { ignores: [".next/**", "next-env.d.ts"] },
];

export default nextConfig;
