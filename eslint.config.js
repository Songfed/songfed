import js from "@eslint/js";
import stylistic from "@stylistic/eslint-plugin";
import { defineConfig, globalIgnores } from "eslint/config";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import sortImports from "eslint-plugin-simple-import-sort";
import globals from "globals";
import ts from "typescript-eslint";

/** Limits that keep files and functions small enough to read in one go. */
const readable = {
  "max-lines": ["error", { max: 275, skipBlankLines: true, skipComments: true }],
  "max-lines-per-function": ["error", { max: 110, skipBlankLines: true, skipComments: true }],
  "max-depth": ["error", 4],
  complexity: ["error", 25],
  "no-nested-ternary": "error",
  "no-else-return": "error",
  "one-var": ["error", "never"],
  "object-shorthand": "error",
  "prefer-template": "error",
  "arrow-body-style": ["error", "as-needed"],
  eqeqeq: ["error", "always", { null: "ignore" }],
};

const blocks = ["if", "for", "while", "do", "switch", "try"];

/** Braces and empty lines, so that the steps of a function are easy to tell apart. */
const spacing = {
  curly: ["error", "all"],
  "@stylistic/padding-line-between-statements": [
    "error",
    { blankLine: "always", prev: "*", next: "return" },
    { blankLine: "always", prev: ["const", "let"], next: "*" },
    { blankLine: "any", prev: ["const", "let"], next: ["const", "let"] },
    { blankLine: "always", prev: "*", next: blocks },
    { blankLine: "always", prev: blocks, next: "*" },
  ],
};

export default defineConfig(
  globalIgnores([
    "**/node_modules/",
    "**/build/",
    "**/dist/",
    "**/.react-router/",
    "**/test-results/",
    "**/playwright-report/",
    "data/",
    ".sync/",
    "apps/server/migrations/",
  ]),

  js.configs.recommended,
  ts.configs.recommended,

  {
    plugins: { "simple-import-sort": sortImports },
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      ...readable,
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error",
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/no-import-type-side-effects": "error",
    },
  },

  // Rules that need types: they find promises nobody waits for.
  {
    files: ["apps/**/*.{ts,tsx}", "packages/**/*.ts"],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/no-floating-promises": "error",
      // Async callbacks are normal for servers and event handlers.
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: false }],
    },
  },

  {
    files: ["apps/web/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },

  // Texts live in packages/i18n/locales. See docs/TRANSLATING.md.
  {
    files: ["apps/web/app/**/*.{ts,tsx}", "apps/server/src/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXText[value=/[A-Za-z]{2}/]",
          message: 'Put this text in packages/i18n/locales/en.json and show it with t("...").',
        },
        {
          selector:
            "JSXAttribute[name.name=/^(label|title|hint|placeholder|alt|aria-label)$/] > Literal[value=/^[A-Z]|[a-z] [a-z]/]",
          message: 'Put this text in packages/i18n/locales/en.json and show it with t("...").',
        },
        {
          selector: 'CallExpression[callee.name="t"]:not(:function *)',
          message:
            "Call t() inside a function. At the top of a file nobody's language is known yet.",
        },
      ],
    },
  },

  // A test file is a list of cases, so its length says little about how hard it is to read.
  {
    files: ["**/test/**", "**/tests/**", "**/e2e/**"],
    rules: { "max-lines": ["error", 600], "max-lines-per-function": "off" },
  },

  // Playwright's fixtures take an empty pattern and a function called `use`, which is not React's.
  {
    files: ["apps/web/e2e/**"],
    rules: { "no-empty-pattern": "off", "react-hooks/rules-of-hooks": "off" },
  },

  // Prettier owns the layout, so this turns off every rule about it.
  prettier,

  // Prettier has no opinion on these, and keeps what they do. They come after it to stay on.
  { plugins: { "@stylistic": stylistic }, rules: spacing },
);
