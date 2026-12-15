import "server-only";
import { createPrismaClient, type PrismaClient } from "@leadbuddy/db";

// One client per server process, created on first use so `next build` needs no database.
// In development it is kept across hot reloads.
const globalForDb = globalThis as unknown as { leadbuddyDb?: PrismaClient };

export function getDb(): PrismaClient {
  globalForDb.leadbuddyDb ??= createPrismaClient();
  return globalForDb.leadbuddyDb;
}
