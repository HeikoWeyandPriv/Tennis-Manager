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
    "Keine enum-Deklarationen: String-Union-Typen verwenden (Code-Konventionen, Typisierung).",
};

// No network access at runtime in engine and app (ADR 0019; Issue #129).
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
// its package folder. Limit: detours such as `./a/../../..` are not reliably caught.
const WORKSPACE_PACKAGES = ["packages/engine", "packages/app", "tools", "config"];
// Deepest directory level below a package folder that is checked (today: 2).
const MAX_PACKAGE_DEPTH = 8;

const DEEP_PACKAGE_IMPORT = {
  group: ["@tennis-manager/*/**"],
  message:
    "Use only the public interface of a package (its name), not deeper paths (code conventions §2).",
};

// Engine: no other workspace packages (ADR 0004), no UI or persistence libraries (ADR 0003).
const ENGINE_IMPORT_PATTERNS = [
  {
    group: ["@tennis-manager/*"],
    message: "Die Engine darf keine anderen Workspace-Pakete importieren (ADR 0004).",
  },
  {
    group: ["react", "react-*", "pixi.js", "dexie", "zustand"],
    message:
      "Die Engine darf keine UI-, Darstellungs- oder Persistenz-Bibliotheken importieren (ADR 0003).",
  },
];

/** Relative import that climbs `levels` directories, e.g. `../../x` or `../..` for 2. */
function climbingImport(levels) {
  return {
    regex: `^(?:\\./)?(?:\\.\\./){${String(levels - 1)}}\\.\\.(?:/|$)`,
    message: "Relative imports must not leave their own package (ADR 0004, code conventions §2).",
  };
}

const PACKAGE_BOUNDARY_BLOCKS = WORKSPACE_PACKAGES.flatMap((packageDir) =>
  Array.from({ length: MAX_PACKAGE_DEPTH + 1 }, (_, depth) => ({
    files: [`${packageDir}/${"*/".repeat(depth)}*.{ts,tsx,js}`],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            climbingImport(depth + 1),
            DEEP_PACKAGE_IMPORT,
            ...(packageDir === "packages/engine" ? ENGINE_IMPORT_PATTERNS : []),
          ],
        },
      ],
    },
  })),
);

export default tseslint.config(
  { ignores: ["**/dist/**", "**/coverage/**", "**/node_modules/**"] },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  // Code-Konventionen (docs/architecture/code-conventions.md), gelten für alle Pakete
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
        // Schlüssel, Importe und Enum-ähnliche Namen folgen oft externen Vorgaben.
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

  // Keine Default-Exporte im Quellcode; Konfigurationsdateien der Werkzeuge sind ausgenommen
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

  // Tests dürfen Annahmen mit `!` ausdrücken
  {
    files: ["**/*.test.{ts,tsx}"],
    rules: { "@typescript-eslint/no-non-null-assertion": "off" },
  },

  // Keine Konsolenausgabe in Engine und App; `tools/` darf sie nutzen
  {
    files: ["packages/*/src/**/*.{ts,tsx}"],
    rules: { "no-console": "error" },
  },

  // No magic numbers in engine and app (code conventions §4; Issue #124).
  // Allowed: 0, 1, -1, array indexes, numbers in types, and numbers assigned
  // directly to a named constant or to a property of a named object
  // (detectObjects stays off). Tests are excluded.
  {
    files: ["packages/engine/src/**/*.ts", "packages/app/src/**/*.{ts,tsx}"],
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

  // Engine and app: no network access (ADR 0019)
  {
    files: ["packages/engine/src/**/*.ts", "packages/app/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-globals": ["error", ...NETWORK_GLOBALS],
      "no-restricted-properties": ["error", ...NETWORK_PROPERTIES],
      "no-restricted-syntax": ["error", ENUM_SYNTAX, NETWORK_SYNTAX],
    },
  },

  // Engine: ADR 0003 – keine Browser-APIs, deterministisch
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
          message: "Die Engine darf keine Browser- oder Laufzeit-APIs verwenden (ADR 0003).",
        })),
        {
          name: "Date",
          message:
            "Die Engine darf keine Systemzeit verwenden (ADR 0003). Zeit ist Teil des Spielzustands.",
        },
        ...NETWORK_GLOBALS,
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message:
            "Die Engine muss deterministisch sein (ADR 0003). Nur den Zufallsgenerator mit Seed aus dem Spielzustand verwenden.",
        },
        ...NETWORK_PROPERTIES,
      ],
      "@typescript-eslint/explicit-module-boundary-types": "error",
      // no-restricted-imports for the engine: see PACKAGE_BOUNDARY_BLOCKS
    },
  },

  // Package boundaries and engine import rules (one rule, set once per file)
  ...PACKAGE_BOUNDARY_BLOCKS,

  // App: Browser-Umgebung und React-Hooks-Regeln
  {
    files: ["packages/app/**/*.{ts,tsx}"],
    languageOptions: {
      globals: globals.browser,
    },
    ...reactHooks.configs.flat["recommended-latest"],
  },

  // Konfigurationsdateien, tools/ und config/ laufen in Node
  {
    files: ["*.js", "packages/*/*.config.ts", "tools/**/*.ts", "config/**/*.ts"],
    languageOptions: {
      globals: globals.node,
    },
  },

  prettier,
);
