import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createAiService, loadAiConfig } from "@leadbuddy/ai";
import { createPrismaClient } from "@leadbuddy/db";
import { PgBoss } from "pg-boss";
import { loadConfig } from "./config.ts";
import { createLogger } from "./logger.ts";
import { MockAiClient } from "./mocks/ai.ts";
import { MockInstagramClient } from "./mocks/instagram.ts";
import { startWorker } from "./worker.ts";

// The single .env lives at the repository root (TECH.md section 4).
const rootEnv = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

const config = loadConfig();
const log = createLogger(config.logLevel);
const db = createPrismaClient(config.databaseUrl);
const boss = new PgBoss(config.databaseUrl);
boss.on("error", (error) => log.error({ err: error }, "pg-boss error"));

await boss.start();

// The AI runs when at least one provider has a key and a model in .env, else it is mocked.
// Instagram stays mocked until its real client is built.
const aiConfig = loadAiConfig();
const ai =
  aiConfig.providers.length > 0 ? createAiService({ db, config: aiConfig }) : new MockAiClient();

await startWorker(boss, (enqueue) => ({
  db,
  ig: new MockInstagramClient(log),
  ai,
  log,
  config,
  enqueue,
  skipNextPoll: new Set(),
  now: () => new Date(),
}));
log.info({ aiProviders: aiConfig.providers.map((p) => `${p.name}:${p.model}`) }, "ai providers");
if (aiConfig.providers.length === 0) {
  log.warn("no ai keys: every comment waits for a human");
}
log.warn("instagram is mocked: nothing is sent to instagram");

let stopping = false;
async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  log.info({ signal }, "worker stopping");
  await boss.stop({ graceful: true });
  await db.$disconnect();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
