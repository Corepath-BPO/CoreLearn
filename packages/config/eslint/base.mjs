import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";

/**
 * Base lint rules for every package in the monorepo.
 *
 * Two rules here exist to enforce non-negotiables from the brief rather than
 * relying on discipline:
 *   - `lucide-react` is banned so the Phosphor icon family stays the only one.
 *   - Bare hex colour literals are banned in components so styling always goes
 *     through design tokens.
 */
export const baseConfig = tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.next/**",
      "**/.turbo/**",
      "**/coverage/**",
      "**/playwright-report/**",
      "**/*.d.ts",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
      },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      // `any` needs a written justification, so make it loud rather than silent.
      "@typescript-eslint/no-explicit-any": "error",
      // The codebase is zod-first: most types are inferred aliases
      // (`type X = z.infer<...>`). Requiring `interface` for the hand-written
      // object types would spell the same concept two different ways.
      "@typescript-eslint/consistent-type-definitions": "off",
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "lucide-react",
              message:
                "CoreLearn uses one icon family. Import from '@phosphor-icons/react/dist/ssr' instead (see scripts/ui-add.mjs).",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "Literal[value=/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/]",
          message:
            "No hardcoded colours in components. Use a design token from @corelearn/ui/styles/theme.css.",
        },
      ],
    },
  },
  {
    files: ["**/*.{js,mjs,cjs}"],
    extends: [tseslint.configs.disableTypeChecked],
  },
  prettier,
);

export default baseConfig;
