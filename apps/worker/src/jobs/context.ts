import type { PrismaClient } from "@leadbuddy/db";
import type { WorkerConfig } from "../config.ts";
import type { Logger } from "../logger.ts";
import type { AiClient } from "../ports/ai.ts";
import type { InstagramClient } from "../ports/instagram.ts";
import type { JobName, JobPayloads } from "./names.ts";

export type EnqueueOptions = { singletonKey?: string; startAfter?: Date };

export type Enqueue = <N extends JobName>(
  name: N,
  data: JobPayloads[N],
  options?: EnqueueOptions,
) => Promise<void>;

/** Everything a job handler needs. Tests pass fakes for Instagram, AI and enqueue. */
export type JobContext = {
  db: PrismaClient;
  ig: InstagramClient;
  ai: AiClient;
  log: Logger;
  config: WorkerConfig;
  enqueue: Enqueue;
  /** Accounts whose last poll was above 80% of the rate limit skip one cycle (TECH.md 6.4). */
  skipNextPoll: Set<string>;
  now: () => Date;
};

/** Retry information for jobs that call Instagram. */
export type Attempt = { isLast: boolean };
