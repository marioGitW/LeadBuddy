import { PgBoss, type Queue } from "pg-boss";
import type { JobContext } from "./jobs/context.ts";
import { handlers } from "./jobs/index.ts";
import { JOB, type JobName } from "./jobs/names.ts";

const TIMEZONE = "Europe/Skopje";

// Instagram writes: 429 and 5xx back off 1, 2, 4, 8 minutes, at most 15 (TECH.md 6.4).
const instagramWrite = {
  policy: "stately",
  retryLimit: 4,
  retryDelay: 60,
  retryBackoff: true,
  retryDelayMax: 15 * 60,
} as const;

export const QUEUES: Record<JobName, Omit<Queue, "name">> = {
  // Cron jobs: one at a time, the next tick runs them again.
  "poll-comments": { policy: "singleton", retryLimit: 0, expireInSeconds: 10 * 60 },
  "poll-messages": { policy: "singleton", retryLimit: 0, expireInSeconds: 10 * 60 },
  "refresh-ig-tokens": { policy: "singleton", retryLimit: 2, retryDelay: 10 * 60 },
  "cleanup-retention": { policy: "singleton", retryLimit: 2, retryDelay: 10 * 60 },
  // Per-item jobs: one queued job per singletonKey (comment, reply, lead, post).
  "analyze-comment": { policy: "stately", retryLimit: 2, retryDelay: 30, retryBackoff: true },
  "extract-order": { policy: "stately", retryLimit: 2, retryDelay: 30, retryBackoff: true },
  "send-reply": instagramWrite,
  "send-private-reply": instagramWrite,
  "publish-post": { ...instagramWrite, expireInSeconds: 15 * 60 },
};

/** Cron jobs, in Europe/Skopje time (TECH.md section 7). */
export function schedules(pollIntervalMinutes: number): [JobName, string][] {
  return [
    [JOB.pollComments, `*/${pollIntervalMinutes} * * * *`],
    [JOB.pollMessages, "*/2 * * * *"],
    [JOB.refreshIgTokens, "0 3 * * *"],
    [JOB.cleanupRetention, "0 4 * * 0"],
  ];
}

export async function startWorker(
  boss: PgBoss,
  makeContext: (enqueue: JobContext["enqueue"]) => JobContext,
): Promise<JobContext> {
  const ctx = makeContext(async (name, data, options) => {
    await boss.send(name, data, options);
  });

  for (const [name, options] of Object.entries(QUEUES) as [JobName, Omit<Queue, "name">][]) {
    if (!(await boss.getQueue(name))) {
      await boss.createQueue(name, options);
    }
  }

  for (const [name, cron] of schedules(ctx.config.pollIntervalMinutes)) {
    await boss.schedule(name, cron, {}, { tz: TIMEZONE });
  }

  for (const name of Object.keys(QUEUES) as JobName[]) {
    const handler = handlers[name] as (
      c: JobContext,
      data: unknown,
      attempt: { isLast: boolean },
    ) => Promise<void>;
    await boss.work(name, { includeMetadata: true }, async (jobs) => {
      for (const job of jobs) {
        const log = ctx.log.child({ job: name, jobId: job.id });
        const started = Date.now();
        try {
          await handler({ ...ctx, log }, job.data, { isLast: job.retryCount >= job.retryLimit });
          log.debug({ ms: Date.now() - started }, "job done");
        } catch (error) {
          log.error({ err: error, retryCount: job.retryCount }, "job failed");
          throw error;
        }
      }
    });
  }

  ctx.log.info({ queues: Object.keys(QUEUES).length }, "worker started");
  return ctx;
}
