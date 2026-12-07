import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

/**
 * Katman kuralları (AGENTS.md · Klasör yapısı, docs/kararlar.md · B-02):
 *
 *   app  →  features  →  shared  →  lib
 *
 * - Bir feature başka bir feature'ı import etmez (kendi içinde göreli import kullanır).
 * - shared ve lib, feature'ları ve app'i bilmez.
 * - lib en alt katmandır: shared'ı da bilmez.
 * Kural ihlali CI'da `npm run lint` adımını kırar.
 */
const restrict = (patterns) => ["error", { patterns }];

const NO_FEATURES = {
  group: ["@/features", "@/features/*"],
  message:
    "Bir feature başka bir feature'ı import etmez. Ortak ihtiyaç varsa shared/'a taşınması gerekir; bunu Tech Lead'e sorun (AGENTS.md · Klasör yapısı).",
};
const NO_APP = { group: ["@/app", "@/app/*"], message: "app katmanı import edilmez." };
const NO_SHARED = { group: ["@/shared", "@/shared/*"], message: "lib, shared'ı import etmez." };

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,

  {
    files: ["src/features/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": restrict([NO_FEATURES, NO_APP]) },
  },
  {
    files: ["src/shared/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": restrict([
        { ...NO_FEATURES, message: "shared, feature'ları import etmez." },
        NO_APP,
      ]),
    },
  },
  {
    files: ["src/lib/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": restrict([
        { ...NO_FEATURES, message: "lib, feature'ları import etmez." },
        NO_SHARED,
        NO_APP,
      ]),
    },
  },

  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
    "src/lib/database.types.ts",
  ]),
]);

export default eslintConfig;
