import { z } from "zod";

const booleanFlag = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

const configSchema = z.object({
  DATABASE_URL: z.string().min(1),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  APP_PUBLIC_URL: z.url().default("http://localhost:3000"),
  TOKEN_ENCRYPTION_KEY: z.string().min(1),
  POLL_INTERVAL_MINUTES: z.coerce.number().int().min(1).max(59).default(2),
  // D7: never below 0.85.
  AUTO_REPLY_THRESHOLD: z.coerce.number().min(0.85).max(1).default(0.85),
  FEATURE_PUBLIC_DM: booleanFlag,
});

export type WorkerConfig = {
  databaseUrl: string;
  logLevel: z.infer<typeof configSchema>["LOG_LEVEL"];
  appPublicUrl: string;
  tokenEncryptionKey: string;
  pollIntervalMinutes: number;
  autoReplyThreshold: number;
  featurePublicDm: boolean;
  /** How often publish-post checks the container status, and for how long (TECH.md section 7). */
  containerPollMs: number;
  containerTimeoutMs: number;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): WorkerConfig {
  const parsed = configSchema.safeParse(env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid worker configuration: ${fields}`);
  }
  const c = parsed.data;
  return {
    databaseUrl: c.DATABASE_URL,
    logLevel: c.LOG_LEVEL,
    appPublicUrl: c.APP_PUBLIC_URL,
    tokenEncryptionKey: c.TOKEN_ENCRYPTION_KEY,
    pollIntervalMinutes: c.POLL_INTERVAL_MINUTES,
    autoReplyThreshold: c.AUTO_REPLY_THRESHOLD,
    featurePublicDm: c.FEATURE_PUBLIC_DM,
    containerPollMs: 5_000,
    containerTimeoutMs: 5 * 60_000,
  };
}
