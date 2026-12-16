import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // Catalogue authoring scripts are CommonJS on purpose.
  { files: ["data/catalog/**/*.cjs"], rules: { "@typescript-eslint/no-require-imports": "off" } },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "src/generated/**",
    "poc/**",
    "playwright-report/**",
    "test-results/**",
    // Not part of the storefront build; kept out of lint.
    "scripts/generate-zoom57.cjs",
  ]),
]);
