# One image for the whole workspace, with a target per service:
#   web    - Next.js app (dashboard, API, order page) on port 3000
#   worker - pg-boss worker
#   app    - workspace with dependencies, used by the migrate service
# Built by docker-compose.yml. Secrets come from .env at run time, never at build time.

FROM node:24-slim AS base
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@12.29.0
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# Dependencies first, so they are cached until a package.json or the lockfile changes.
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/ai/package.json packages/ai/
COPY packages/db/package.json packages/db/prisma.config.ts packages/db/
COPY packages/db/prisma packages/db/prisma
RUN pnpm install --frozen-lockfile

FROM deps AS app
COPY . .
RUN pnpm db:generate

FROM app AS web
RUN pnpm --filter @leadbuddy/web build
ENV NODE_ENV=production
EXPOSE 3000
CMD ["pnpm", "--filter", "@leadbuddy/web", "start"]

FROM app AS worker
ENV NODE_ENV=production
CMD ["pnpm", "--filter", "@leadbuddy/worker", "start"]
