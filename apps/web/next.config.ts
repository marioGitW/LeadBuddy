import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

// The single .env lives at the repository root (TECH.md section 4).
const rootEnv = fileURLToPath(new URL("../../.env", import.meta.url));
if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

const nextConfig: NextConfig = {
  transpilePackages: ["@leadbuddy/db"],
  serverExternalPackages: ["@prisma/client", "@prisma/adapter-pg", "pg", "pg-boss"],
  // The repository has one rule file for agents, the root AGENTS.md. Next.js must not add another.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Lets owner-only pages answer 403 with `forbidden()` (PRD.md AC-S7).
    authInterrupts: true,
  },
};

export default nextConfig;
