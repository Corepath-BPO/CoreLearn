import { baseConfig } from "@corelearn/config/eslint/base";

export default [
  ...baseConfig,
  {
    /*
     * src/generated is the Prisma client. It carries its own `eslint-disable`
     * banner, but it is still parsed and still resolved against a tsconfig
     * project, which for 3.6MB of generated types is slow for no finding.
     */
    ignores: ["dist/**", "prisma/migrations/**", "src/generated/**"],
  },
  {
    /*
     * The seeder and the Prisma config belong to a different TypeScript
     * project from the rest of the package — one with bundler resolution,
     * because they run under tsx rather than as compiled CommonJS. The
     * project service resolves a file to the nearest tsconfig.json, which for
     * prisma.config.ts is the package's own, so it is pointed at the right one
     * explicitly.
     */
    files: ["prisma/**/*.ts", "prisma.config.ts"],
    languageOptions: {
      parserOptions: {
        projectService: false,
        project: ["./prisma/tsconfig.json"],
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
];
