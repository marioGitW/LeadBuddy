import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

// Integration tests use the local Postgres from docker-compose (CI sets the variables itself).
if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

export default defineConfig({
  test: {
    include: ["apps/**/*.test.{ts,tsx}", "packages/**/*.test.ts"],
    exclude: ["**/node_modules/**", "**/dist/**", "**/.next/**"],
    passWithNoTests: true,
  },
});
