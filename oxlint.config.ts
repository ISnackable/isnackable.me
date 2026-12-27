import cloudflare from "@cloudflare/oxlint-config";
import landmines from "@interfere/landmines/configs/recommended.json" with {
  type: "json",
};
import { defineConfig, type OxlintConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare, landmines as OxlintConfig],
  env: cloudflare.env,
  // Astro templates and individual workspaces have their own compiler checks.
  options: { ...cloudflare.options, typeCheck: false },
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
    "**/generated/**",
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
    complexity: ["error", { max: 20 }],
    "max-depth": ["error", { max: 4 }],
    "max-params": ["error", { max: 5 }],
    "no-lonely-if": "error",
    "no-nested-ternary": "error",
    "no-shadow": "error",
    "no-useless-rename": "error",
    // Let the formatter choose numeric separators, array syntax and type import grouping.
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
    "landmines/no-fixed-sleep": [
      "error",
      {
        allow: {
          "tests/browser/lanyard.spec.ts": 4,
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
      // Fixtures construct partial SDK objects and inspect untyped browser and GROQ results.
      // Keep behavior checks, including all Landmines rules, active in tests.
      files: ["**/__tests__/**", "tests/**"],
      rules: {
        complexity: "off",
        "max-depth": "off",
        "max-params": "off",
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
        "apps/web/__tests__/proxy.test.ts",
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
