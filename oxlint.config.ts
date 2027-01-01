import cloudflare from "@cloudflare/oxlint-config";
import landmines from "@interfere/landmines/configs/recommended.json" with { type: "json" };
import { defineConfig, type OxlintConfig } from "oxlint";

const declarations = ["const", "let", "var", "using"];
const separateStatements = [
  "if",
  "for",
  "while",
  "do",
  "switch",
  "try",
  "function",
  "export",
  {
    selector: "VariableDeclaration[declarations.0.init.type=ArrowFunctionExpression]",
    lineMode: "multiline",
  },
];
const unusedVariables = {
  vars: "all",
  args: "all",
  argsIgnorePattern: "^_",
  caughtErrors: "all",
  fix: { imports: "safe-fix", variables: "off" },
} as const;

export default defineConfig({
  extends: [cloudflare, landmines as OxlintConfig],
  jsPlugins: ["@stylistic/eslint-plugin"],
  env: cloudflare.env,
  // Astro templates and individual workspaces have their own compiler checks.
  options: { ...cloudflare.options, typeCheck: false, maxWarnings: 43 },
  ignorePatterns: [
    "packages/cms/sanity.types.ts",
    "packages/design-system/components/ui/**",
    "packages/design-system/lib/**",
    "**/dist/**",
    "**/.astro/**",
    "**/.wrangler/**",
    "**/.cloudflare/**",
    "**/.turbo/**",
    "**/coverage/**",
    ...cloudflare.ignorePatterns,
    "**/public/**",
    "**/.cache/**",
    "**/.agents/**",
    "**/test-results/**",
    "**/playwright-report/**",
    "packages/design-system/components/Folder.tsx",
    "packages/design-system/components/extend/**",
    "!packages/design-system/components/extend/file-system.tsx",
    "!packages/design-system/components/extend/viewer-scroll-area.tsx",
  ],
  rules: {
    "@stylistic/padding-line-between-statements": [
      "error",
      { blankLine: "always", prev: declarations, next: "*" },
      { blankLine: "any", prev: declarations, next: declarations },
      { blankLine: "always", prev: "*", next: [...separateStatements, "return", "throw"] },
      { blankLine: "always", prev: separateStatements, next: "*" },
      { blankLine: "never", prev: "function-overload", next: ["function-overload", "function"] },
      {
        blankLine: "never",
        prev: { selector: "ExportNamedDeclaration[declaration.type=TSDeclareFunction]" },
        next: "export",
      },
    ],
    "import/no-cycle": "error",
    "jsx-a11y/alt-text": "error",
    "jsx-a11y/anchor-has-content": "error",
    "jsx-a11y/aria-props": "error",
    "jsx-a11y/aria-proptypes": "error",
    "jsx-a11y/aria-role": "error",
    "jsx-a11y/click-events-have-key-events": "error",
    "jsx-a11y/heading-has-content": "error",
    "jsx-a11y/html-has-lang": "error",
    "jsx-a11y/iframe-has-title": "error",
    "jsx-a11y/media-has-caption": "error",
    "jsx-a11y/no-access-key": "error",
    "jsx-a11y/no-aria-hidden-on-focusable": "error",
    "jsx-a11y/tabindex-no-positive": "error",
    "jsx-a11y/role-has-required-aria-props": "error",
    "react/no-danger": "error",
    complexity: ["error", { max: 20 }],
    curly: ["error", "all"],
    "max-depth": ["error", { max: 3 }],
    "max-params": ["error", { max: 5 }],
    "no-else-return": ["error", { allowElseIf: true }],
    "no-lonely-if": "error",
    "no-nested-ternary": "error",
    "no-shadow": "error",
    "no-unused-vars": ["error", unusedVariables],
    "no-useless-rename": "error",
    // Keep existing array syntax, numeric separators and type import grouping.
    "typescript/array-type": "off",
    "unicorn/numeric-separators-style": "off",
    "import/consistent-type-specifier-style": "off",
    // DOM event targets and WebGL contexts are narrowed using native constructors.
    "@nkzw/no-instanceof": "off",
    "landmines/no-cold-import-in-test": [
      "error",
      {
        allow: {
          "packages/files/__tests__/onedrive-auth.test.ts": 1,
          "apps/web/__tests__/client-instrumentation.test.ts": 3,
        },
      },
    ],
    "landmines/no-conditional-expect": [
      "error",
      {
        allow: {
          "tests/browser/articles.spec.ts": 4,
          "tests/browser/files.spec.ts": 3,
          "tests/browser/folder.spec.ts": 3,
          "tests/browser/internationalization.spec.ts": 3,
          "tests/browser/lanyard.spec.ts": 4,
          "tests/browser/smoke.spec.ts": 6,
        },
      },
    ],
    "landmines/no-flake-masking": [
      "error",
      {
        allow: {
          "tests/browser/lanyard.spec.ts": 2,
        },
      },
    ],
  },
  overrides: [
    {
      files: ["packages/files/{ui,contracts}/**/*.{ts,tsx}"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: ["**/server/**", "@upstash/redis", "@upstash/redis/**", "**/scripts/**"],
                message: "Files UI and contracts must use the Files API for server data.",
              },
            ],
          },
        ],
      },
    },
    {
      // Fixtures construct partial SDK objects and inspect untyped browser and GROQ results.
      // Keep behavior checks, including all Landmines rules, active in tests.
      files: ["**/__tests__/**", "tests/**"],
      rules: {
        complexity: "off",
        "max-depth": "off",
        "max-params": "off",
        "no-else-return": "off",
        "no-lonely-if": "off",
        "no-nested-ternary": "off",
        "no-shadow": "off",
        "no-useless-rename": "off",
        "typescript/no-unsafe-type-assertion": "off",
        "typescript/no-unsafe-call": "off",
        "typescript/no-unsafe-return": "off",
        "quality/no-unsafe-dictionary-type": "off",
        "quality/no-chained-type-assertions": "off",
        "unicorn/consistent-function-scoping": "off",
      },
    },
    { files: ["**/*.astro"], globals: { Astro: "readonly" } },
    {
      // File fixtures omit the folder field by destructuring it away from the rest.
      files: ["packages/files/__tests__/files.test.ts"],
      rules: {
        "no-unused-vars": ["error", { ...unusedVariables, ignoreRestSiblings: true }],
      },
    },
    // Top-level imports turn ambient module declarations into augmentations.
    {
      files: ["apps/web/global.d.ts"],
      rules: { "typescript/consistent-type-imports": "off" },
    },
    {
      // The recommended JSON preset has no TypeScript declaration for its rule values.
      files: ["oxlint.config.ts"],
      rules: { "typescript/no-unsafe-type-assertion": "off" },
    },
    {
      // A decrypted payload stays unknown until the caller validates its schema.
      files: ["packages/files/server/crypto.ts"],
      rules: { "quality/no-unknown-returns": "off" },
    },
    {
      // Explicitly reject C0 and DEL in user supplied OneDrive paths.
      files: ["packages/files/contracts/paths.ts"],
      rules: { "no-control-regex": "off" },
    },
    {
      files: [
        "apps/web/__tests__/client-instrumentation.test.ts",
        "apps/web/__tests__/folder-hydration.test.ts",
        "apps/web/__tests__/folder.test.ts",
        "apps/web/__tests__/music-player.test.ts",
        "packages/files/__tests__/files-navigation.test.tsx",
        "packages/files/__tests__/files.test.ts",
        "packages/files/__tests__/onedrive-auth.test.ts",
        "tests/browser/lanyard.spec.ts",
        "tests/browser/modules.spec.ts",
      ],
      rules: {
        "landmines/no-test-doubles": "warn",
      },
    },
  ],
});
