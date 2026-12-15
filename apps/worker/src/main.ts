import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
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

// Instagram and the AI are mocked until their real clients are built.
await startWorker(boss, (enqueue) => ({
  db,
  ig: new MockInstagramClient(log),
  ai: new MockAiClient(),
  log,
  config,
  enqueue,
  skipNextPoll: new Set(),
  now: () => new Date(),
}));
log.warn("instagram and ai are mocked: nothing is sent and every comment waits for a human");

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
