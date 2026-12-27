import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

// Shared rule entries. ESLint replaces a rule completely when a later block sets it
// again for the same files, so every block repeats the entries it must keep.

const ENUM_SYNTAX = {
  selector: "TSEnumDeclaration",
  message:
    'No enum declarations: use string union types (code conventions, section "Typisierung").',
};

// No network access at runtime in engine, match-text and app (ADR 0019; Issue #129).
// Purpose: stop network calls from being added casually while developing. Only the
// direct use is caught (`fetch(...)`, not `window.fetch(...)` or a computed import);
// the Content Security Policy of the build is the actual block (code conventions §6).
const NETWORK_MESSAGE = "The application must not access the network (ADR 0019).";
const NETWORK_GLOBALS = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "RTCPeerConnection",
].map((name) => ({ name, message: NETWORK_MESSAGE }));
const NETWORK_PROPERTIES = [
  { object: "navigator", property: "sendBeacon", message: NETWORK_MESSAGE },
];
const NETWORK_SYNTAX = {
  selector: "ImportExpression > Literal[value=/^(https?:)?\\/\\//]",
  message: "The application must not load code from the network (ADR 0019).",
};

// Package boundaries (ADR 0003, ADR 0004; Issue #120). no-restricted-imports only sees
// the import text, not where the importing file lies. So one block per package and
// directory depth forbids relative imports with more `../` than the file lies below
// its package folder; below MAX_PACKAGE_DEPTH a catch-all block forbids every `..`.
// Limits (code conventions §2): detours such as `./a/../../..` are not reliably
// caught, and dynamic `import()` and `require()` are not checked at all.

// Files deeper than this get the stricter catch-all block. The deepest file today is
// at level 2, so 8 leaves plenty of room before the catch-all applies.
const MAX_PACKAGE_DEPTH = 8;
const SOURCE_EXTENSIONS = "{ts,tsx,mts,cts,js,mjs,cjs}";

const DEEP_PACKAGE_IMPORT = {
  group: ["@tennis-manager/*/**"],
  message:
    "Use only the public interface of a package (its name), not deeper paths (code conventions §2).",
};

// Engine: no other workspace packages (ADR 0004), no UI or persistence libraries (ADR 0003).
// `@tennis-manager/*` also covers deeper paths, so the engine does not need DEEP_PACKAGE_IMPORT.
const ENGINE_IMPORT_PATTERNS = [
  {
    group: ["@tennis-manager/*"],
    message: "The engine must not import other workspace packages (ADR 0004).",
  },
  {
    group: ["react", "react-*", "pixi.js", "dexie", "zustand"],
    message: "The engine must not import UI, rendering or persistence libraries (ADR 0003).",
  },
];

// Workspace packages with the import patterns that apply to all of their files.
const WORKSPACE_PACKAGES = [
  { dir: "packages/engine", patterns: ENGINE_IMPORT_PATTERNS },
  { dir: "packages/match-text", patterns: [DEEP_PACKAGE_IMPORT] },
  { dir: "packages/app", patterns: [DEEP_PACKAGE_IMPORT] },
  { dir: "tools", patterns: [DEEP_PACKAGE_IMPORT] },
  { dir: "config", patterns: [DEEP_PACKAGE_IMPORT] },
];

const LEAVE_PACKAGE_MESSAGE =
  "Relative imports must not leave their own package (ADR 0004, code conventions §2).";

/** Relative import that climbs `levels` directories, e.g. `../../x` or `../..` for 2. */
function climbingImport(levels) {
  return {
    regex: `^(?:\\./)?(?:\\.\\./){${String(levels - 1)}}\\.\\.(?:/|$)`,
    message: LEAVE_PACKAGE_MESSAGE,
  };
}

/** Any relative import containing a `..` segment (used below MAX_PACKAGE_DEPTH). */
const ANY_CLIMBING_IMPORT = { regex: "(?:^|/)\\.\\.(?:/|$)", message: LEAVE_PACKAGE_MESSAGE };

function importRule(patterns) {
  return { "no-restricted-imports": ["error", { patterns }] };
}

const PACKAGE_BOUNDARY_BLOCKS = WORKSPACE_PACKAGES.flatMap(({ dir, patterns }) => [
  ...Array.from({ length: MAX_PACKAGE_DEPTH + 1 }, (_, depth) => ({
    files: [`${dir}/${"*/".repeat(depth)}*.${SOURCE_EXTENSIONS}`],
    rules: importRule([climbingImport(depth + 1), ...patterns]),
  })),
  {
    files: [`${dir}/${"*/".repeat(MAX_PACKAGE_DEPTH + 1)}**/*.${SOURCE_EXTENSIONS}`],
    rules: importRule([ANY_CLIMBING_IMPORT, ...patterns]),
  },
]);

export default tseslint.config(
  { ignores: ["**/dist/**", "**/coverage/**", "**/node_modules/**"] },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  // Code conventions (docs/architecture/code-conventions.md), apply to all packages
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/naming-convention": [
        "error",
        { selector: "default", format: ["camelCase"] },
        { selector: "variable", format: ["camelCase", "UPPER_CASE", "PascalCase"] },
        { selector: "function", format: ["camelCase", "PascalCase"] },
        { selector: "parameter", format: ["camelCase"], leadingUnderscore: "allow" },
        { selector: "typeLike", format: ["PascalCase"] },
        {
          selector: "interface",
          format: ["PascalCase"],
          custom: { regex: "^I[A-Z]", match: false },
        },
        // Keys, imports and enum-like names often follow external requirements.
        { selector: ["objectLiteralProperty", "typeProperty", "import"], format: null },
      ],
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/consistent-type-definitions": ["error", "type"],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/ban-ts-comment": [
        "error",
        {
          "ts-expect-error": "allow-with-description",
          "ts-ignore": true,
          "ts-nocheck": true,
          "ts-check": false,
          minimumDescriptionLength: 10,
        },
      ],
      eqeqeq: ["error", "always"],
      "no-var": "error",
      "prefer-const": "error",
      "no-throw-literal": "error",
      "no-restricted-syntax": ["error", ENUM_SYNTAX],
    },
  },

  // No default exports in source code; configuration files of the tooling are exempt
  {
    files: ["packages/*/src/**/*.{ts,tsx}", "tools/src/**/*.ts", "config/src/**/*.ts"],
    rules: {
      "no-restricted-exports": [
        "error",
        {
          restrictDefaultExports: {
            direct: true,
            named: true,
            defaultFrom: true,
            namedFrom: true,
            namespaceFrom: true,
          },
        },
      ],
    },
  },

  // Tests may express assumptions with `!`
  {
    files: ["**/*.test.{ts,tsx}"],
    rules: { "@typescript-eslint/no-non-null-assertion": "off" },
  },

  // No console output in engine, match-text and app; `tools/` may use it
  {
    files: ["packages/*/src/**/*.{ts,tsx}"],
    rules: { "no-console": "error" },
  },

  // No magic numbers in engine, match-text and app (code conventions §4; Issue #124).
  // Allowed: 0, 1, -1, array indexes, numbers in types, and numbers assigned
  // directly to a named constant or to a property of a named object
  // (detectObjects stays off). Tests are excluded.
  {
    files: ["packages/{engine,match-text}/src/**/*.ts", "packages/app/src/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}"],
    rules: {
      "no-magic-numbers": "off",
      "@typescript-eslint/no-magic-numbers": [
        "error",
        {
          ignore: [0, 1, -1],
          ignoreArrayIndexes: true,
          ignoreNumericLiteralTypes: true,
          ignoreTypeIndexes: true,
          enforceConst: true,
        },
      ],
    },
  },

  // Engine, match-text and app: no network access (ADR 0019)
  {
    files: ["packages/{engine,match-text}/src/**/*.ts", "packages/app/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-globals": ["error", ...NETWORK_GLOBALS],
      "no-restricted-properties": ["error", ...NETWORK_PROPERTIES],
      "no-restricted-syntax": ["error", ENUM_SYNTAX, NETWORK_SYNTAX],
    },
  },

  // Engine: ADR 0003 – no browser APIs, deterministic
  {
    files: ["packages/engine/**/*.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        ...[
          "window",
          "document",
          "navigator",
          "localStorage",
          "sessionStorage",
          "indexedDB",
          "performance",
          "requestAnimationFrame",
          "setTimeout",
          "setInterval",
        ].map((name) => ({
          name,
          message: "The engine must not use browser or runtime APIs (ADR 0003).",
        })),
        {
          name: "Date",
          message:
            "The engine must not use the system time (ADR 0003). Time is part of the game state.",
        },
        ...NETWORK_GLOBALS,
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message:
            "The engine must be deterministic (ADR 0003). Use only the seeded random number generator from the game state.",
        },
        ...NETWORK_PROPERTIES,
      ],
      "@typescript-eslint/explicit-module-boundary-types": "error",
      // no-restricted-imports for the engine: see PACKAGE_BOUNDARY_BLOCKS
    },
  },

  // Package boundaries and engine import rules (one rule, set once per file)
  ...PACKAGE_BOUNDARY_BLOCKS,

  // Balancing values and texts: only types from the engine (ADR 0013, ADR 0020). `import { type X }` alone would
  // still load the engine at runtime, so the second rule asks for `import type`.
  {
    files: [`{config,packages/match-text}/**/*.${SOURCE_EXTENSIONS}`],
    rules: {
      "@typescript-eslint/no-import-type-side-effects": "error",
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@tennis-manager/*"],
              allowTypeImports: true,
              message: "This package may import only types from the engine (ADR 0013, ADR 0020).",
            },
          ],
        },
      ],
    },
  },

  // App: browser environment and React hooks rules
  {
    files: ["packages/app/**/*.{ts,tsx}"],
    languageOptions: {
      globals: globals.browser,
    },
    ...reactHooks.configs.flat["recommended-latest"],
  },

  // Configuration files, tools/ and config/ run in Node
  {
    files: ["*.js", "packages/*/*.config.ts", "tools/**/*.ts", "config/**/*.ts"],
    languageOptions: {
      globals: globals.node,
    },
  },

  prettier,
);
