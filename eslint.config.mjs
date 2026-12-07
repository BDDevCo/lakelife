import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,

  {
    rules: {
      /**
       * AN UNDERSCORE ALREADY MEANS "I KNOW, AND I MEANT IT".
       *
       * The codebase writes `_val`, `_op`, `_to`, `_body`, `_today` where a
       * signature needs a parameter it does not use — a test double matching
       * the real function's shape, a callback that only wants its second
       * argument. That is the usual convention and it is the clearest thing
       * available: deleting the parameter would change the signature, and
       * renaming it would lose the documentation of what that position is.
       *
       * The linter simply was not told. Flagging five deliberate underscores
       * as mistakes trains people to ignore the rule, which costs far more
       * than the five warnings are worth — the SAME reasoning as leaving lint
       * advisory in CI until the list is clean.
       *
       * `caughtErrors: "all"` keeps `catch (e)` honest: an error you bind and
       * never look at is a real omission, not a convention.
       */
      "@typescript-eslint/no-unused-vars": ["warn", {
        argsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
        caughtErrorsIgnorePattern: "^_",
        caughtErrors: "all",
        ignoreRestSiblings: true,
      }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",

    /**
     * `output/` IS NOT SOURCE, AND LINTING IT KEPT LINT FROM BEING A GATE.
     *
     * 379 tracked files of delivered artifacts — the brand guide, the launch
     * kit, the product handbook, the static UI preview, PDFs and four zips.
     * Nothing in `src` imports from it and nothing has touched it since 18 Oct.
     *
     * Three `.cjs` verification scripts in there (present twice, once loose and
     * once inside the Claude Code package) use `require()`, which is exactly
     * right for a CommonJS file and flagged only because a Next/TypeScript lint
     * config was being pointed at it. That was 28 of the 29 problems `eslint .`
     * reported, and the whole reason the CI lint step had to stay advisory —
     * a permanently-red check nobody reads. Ignoring the directory is what
     * turned that step into one that means something.
     */
    "output/**",
  ]),
]);

export default eslintConfig;
