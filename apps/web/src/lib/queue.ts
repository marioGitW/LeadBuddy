import "server-only";
import { JOB, type JobPayloads } from "@leadbuddy/db";
import { PgBoss } from "pg-boss";

// One connection per server process, like the database client in db.ts.
const globalForQueue = globalThis as unknown as { leadbuddyQueue?: Promise<PgBoss> };

async function connect(): Promise<PgBoss> {
  // The worker creates the queues and looks after them. The web app only adds jobs.
  const boss = new PgBoss({
    connectionString: process.env.DATABASE_URL,
    max: 2,
    migrate: false,
    supervise: false,
    schedule: false,
  });
  boss.on("error", (error) => logQueueError("queue connection", error));
  try {
    await boss.start();
    return boss;
  } catch (error) {
    await boss.stop({ graceful: false }).catch(() => undefined);
    throw error;
  }
}

export function logQueueError(message: string, error: unknown, ids: Record<string, string> = {}) {
  const err = error instanceof Error ? error.message : "unknown error";
  console.error(JSON.stringify({ level: "error", service: "web", ...ids, msg: message, err }));
}

/**
 * Asks the worker to send a stored reply. Fails when the database is down or the worker has
 * never run, because then the queue does not exist yet.
 */
export async function queueReply(payload: JobPayloads["send-reply"]): Promise<void> {
  globalForQueue.leadbuddyQueue ??= connect().catch((error: unknown) => {
    // The next call tries to connect again.
    globalForQueue.leadbuddyQueue = undefined;
    throw error;
  });
  const boss = await globalForQueue.leadbuddyQueue;
  await boss.send(JOB.sendReply, payload, { singletonKey: payload.replyId });
}
