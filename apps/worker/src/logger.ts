import { pino } from "pino";

export type Logger = pino.Logger;

/** JSON logs to stdout (TECH.md section 8). Secrets and buyer data are never logged. */
export function createLogger(level: string): Logger {
  return pino({
    level,
    base: { service: "worker" },
    redact: {
      paths: [
        "token",
        "accessToken",
        "*.token",
        "*.accessToken",
        "*.accessTokenEnc",
        "text",
        "*.text",
      ],
      censor: "[redacted]",
    },
  });
}
