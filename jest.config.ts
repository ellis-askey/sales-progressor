import type { Config } from "jest";

const config: Config = {
  testEnvironment: "jsdom",
  transform: {
    // Draft checks use the same ES module as the New sale editor.
    "[\\\\/]components[\\\\/]add-sale[\\\\/]file-model\\.js$": ["ts-jest", { tsconfig: { allowJs: true } }],
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          jsx: "react",
          esModuleInterop: true,
          allowSyntheticDefaultImports: true,
        },
      },
    ],
  },
  moduleNameMapper: {
    // Resolve @/ path alias to project root
    "^@/(.*)$": "<rootDir>/$1",
    // The real server-only package is a poison pill that throws under jest
    // (Next.js aliases it at build time; jest must too).
    "^server-only$": "<rootDir>/test-utils/server-only-stub.js",
  },
  testMatch: ["**/__tests__/**/*.test.ts", "**/__tests__/**/*.test.tsx"],
  // *.int.test.ts are DB integration tests — they require the isolated dev DB and are
  // run only via `npm run mcp:confirm-jest` (which overrides this ignore list). The
  // normal unit run skips them so it stays DB-free.
  testPathIgnorePatterns: ["/node_modules/", "/.claude/", "\\.int\\.test\\.ts$"],
  resetModules: false,
};

export default config;
