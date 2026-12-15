// Creates .env from .env.example and fills the local secrets with random values.
// Safe to run again: an existing .env is never overwritten.
// Usage: pnpm setup:env

import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

if (existsSync(".env")) {
  console.log(".env already exists, nothing changed.");
  process.exit(0);
}

const secrets = {
  AUTH_SECRET: randomBytes(32).toString("base64"),
  TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  SEED_OWNER_PASSWORD: randomBytes(12).toString("base64url"),
};

copyFileSync(".env.example", ".env");
let env = readFileSync(".env", "utf8");
for (const [name, value] of Object.entries(secrets)) {
  env = env.replace(new RegExp(`^${name}=.*$`, "m"), `${name}=${value}`);
}
writeFileSync(".env", env);

console.log("Created .env with a new AUTH_SECRET, TOKEN_ENCRYPTION_KEY and SEED_OWNER_PASSWORD.");
console.log("Log in as owner@demo.local with SEED_OWNER_PASSWORD from .env after `pnpm db:seed`.");
