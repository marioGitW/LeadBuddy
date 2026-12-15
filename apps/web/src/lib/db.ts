import "server-only";
import { createPrismaClient, type PrismaClient } from "@leadbuddy/db";

// One client per server process. In development, keep it across hot reloads.
const globalForDb = globalThis as unknown as { leadbuddyDb?: PrismaClient };

export const db = globalForDb.leadbuddyDb ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForDb.leadbuddyDb = db;
}
