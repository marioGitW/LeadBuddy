# LeadBuddy - Technical Design (TECH)

How we build it. Read `DECISIONS.md` and `PRD.md` first. The data model is in `DB.md`.

## 1. Architecture

| Component | Responsibility |
|---|---|
| `apps/web` (Next.js) | Dashboard, REST API (route handlers), auth, public order page, photo upload and processing with sharp, serving `uploads/`, enqueueing jobs |
| `apps/worker` (Node.js + pg-boss) | Comment and message polling, AI analysis, sending replies, scheduled publishing, token refresh, retention cleanup |
| `packages/ai` | The only place that talks to AI providers. One OpenAI-compatible client, fallback, prompts, Zod schemas, logging to `ai_calls`, text normalization, evaluation script |
| `packages/db` | Prisma schema, migrations, seed, Prisma client, shared domain logic that reads the DB (price calculation, lead matching, tenant-scoped queries) |
| PostgreSQL | All data and the pg-boss job queue. No Redis |
| `uploads/` | Processed JPEG images |
| Cloudflare quick tunnel | Public HTTPS URL for the order page and for images Instagram downloads |

Instagram API calls happen only in the worker, except the OAuth flow in `apps/web`.

## 2. Stack and versions

| Area | Choice |
|---|---|
| Runtime | Node.js 24 LTS |
| Package manager | pnpm with workspaces |
| Language | TypeScript 6.0 (strict). Stay on 6.0 until typescript-eslint supports 7 |
| Web | Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS 4, shadcn/ui (Radix). Route protection is in `apps/web/src/proxy.ts` (Next.js 16 name for middleware). Next.js agent files are turned off in `next.config.ts`, so the root `AGENTS.md` stays the only rule file |
| API | Next.js route handlers, Zod |
| Auth | Auth.js v5 (`next-auth` 5 beta) with credentials and JWT sessions. Passwords use bcrypt through the pure JS `bcryptjs` package, so no native build is needed on Windows. The session carries user ID, `businessId` and role |
| Jobs | pg-boss. The worker creates the queues and runs the jobs, the web app only adds jobs |
| Database | PostgreSQL 17, Prisma 7 (`prisma-client` generator with the `@prisma/adapter-pg` driver adapter), `pg_trgm`. Config in `packages/db/prisma.config.ts`, which reads the root `.env`. Seed runs with `tsx` |
| AI | OpenAI SDK with Gemini and Groq OpenAI-compatible base URLs |
| Instagram | Instagram API with Instagram Login (`graph.instagram.com`), plain `fetch` |
| Images | react-dropzone, react-easy-crop, sharp |
| Logs | pino (JSON to stdout) |
| Quality | Vitest, Playwright, ESLint, Prettier, GitHub Actions |
| Environment | Docker Compose, Cloudflare Tunnel (`cloudflared`) |

Major versions of other libraries are pinned in `pnpm-lock.yaml`. Upgrading a major version needs team agreement.

Workspace packages are used as TypeScript source, without a build step. Relative imports inside them end in `.ts` (`allowImportingTsExtensions`), which works the same in Next.js (Turbopack), `tsx` and Node.js.

## 3. Repository structure

```
leadbuddy/
  apps/
    web/          Next.js app (dashboard, API, order page)
    worker/       pg-boss worker and job handlers
  packages/
    ai/           src/: client, runner, context, validation, prompts/, schemas/ (eval/ later)
    db/           prisma/schema.prisma, prisma/migrations/, seed, client, domain logic
  docs/           DECISIONS.md, PRD.md, TECH.md, DB.md
  uploads/        processed images (git-ignored)
  AGENTS.md
  docker-compose.yml
  .env.example
  pnpm-workspace.yaml
```

### 3.1 Dashboard pages and API

- Pages are server components. They read through `packages/db` and never call the API.
- Every change goes through a route handler in `apps/web/src/app/api`. The body is validated with Zod and `business_id` comes from the session.
- Pages call `requireUser` (`src/lib/current-user.ts`). Owner-only pages call `requireOwner`, which answers 403 with `dashboard/forbidden.tsx`. Owner-only route handlers are wrapped in `ownerRoute` (`src/lib/api.ts`), and the ones for every logged-in user in `userRoute`.
- The 403 page needs the experimental Next.js option `authInterrupts` in `next.config.ts`. Check it when Next.js is upgraded.
- Access checks read the user and role from the database on every request. The role in the session is from login time, so a removed user or a changed role takes effect at once. A new password does not end sessions that are already open. To cut access at once, delete the user.
- A failed call returns `{ "error": "...", "fields": { "variants.0.value": "..." } }` with the text in Macedonian. `fields` is there only for validation errors. Statuses: 400 invalid input, 401 not logged in, 403 not the owner, 404 not found in this business, 409 in conflict with saved data, 429 too many tries, 503 the job queue is not available.
- Registration and the public order page are the only endpoints in the table below that work without login. Each has a limit of 10 tries in an hour for one IP address, counted in memory (`src/lib/rate-limit.ts`), so a restart of the web app clears it. Behind the tunnel the address comes from the `CF-Connecting-IP` header.
- The public order page is `/order/{slug}`. The home page of the dashboard shows the link. Prices of orders and of AI replies come from the same file, `packages/db/src/pricing.ts`. The order page also uses it in the browser to show the total, and the server calculates it again.
- Calendar days (promotions, the daily AI limit) are counted in Europe/Skopje with `packages/db/src/skopje-day.ts`.

| Endpoint | Who | What it does |
|---|---|---|
| `POST /api/products` | Owner | Adds a product with its variants |
| `PUT /api/products/{id}` | Owner | Replaces a product and its variants. Existing variants keep their ID |
| `PATCH /api/products/{id}` | Owner | Archives or restores a product (`archived`) |
| `POST /api/delivery-zones`, `PUT` and `DELETE /api/delivery-zones/{id}` | Owner | Adds, changes or deletes a delivery zone. 409 when the city already exists in any spelling |
| `POST /api/promotions`, `PUT` and `DELETE /api/promotions/{id}` | Owner | Adds, changes or deletes a promotion. 409 with `overlaps` when it overlaps others (AC-S9). The same request with their IDs in `replaceIds` switches to the new one |
| `POST /api/kb-rules`, `PUT` and `DELETE /api/kb-rules/{id}` | Owner | Adds, changes or deletes an FAQ entry or a `never_auto` topic |
| `PUT /api/settings` | Owner | Replaces the business settings: name, tone, automation level, private messages and test accounts |
| `POST /api/users`, `PUT` and `DELETE /api/users/{id}` | Owner | Adds, changes or deletes a user. An empty `password` in `PUT` keeps the current one. 409 for a used email, or when owners demote or delete themselves |
| `PUT /api/account/password` | Every user | Changes the user's own password. Needs the current one |
| `POST /api/comments/{id}` | Every user | `action` is `reply` (with `text`, at most 1000 characters, our own limit), `hide` or `ignore`. `reply` and `hide` store a pending row in `replies`, queue `send-reply` and answer 202. 409 when the comment is not analyzed yet or someone already handled it |
| `PATCH /api/leads/{id}` | Every user | Changes the `status` to `new`, `contacted` or `lost`. 409 while the lead has an order that is not cancelled |
| `POST /api/leads/{id}/merge` | Every user | Merges the lead with the one that has `username` (AC-O7). 404 when there is no such lead, 409 when both come from comments |
| `POST /api/order-page/{slug}` | Everyone | Saves an order from the public order page (AC-O5 to AC-O8) and answers 201 with the prices from the server. 404 for an unknown address, 409 when a product, its stock or the city is not available any more |
| `POST /api/register` | Everyone | Creates a business with its owner and logs the owner in (AC-S13). 409 for a used address or email |

## 4. Environment variables

Real values live only in `.env` (git-ignored). `.env.example` lists every name with an empty or dummy value.

| Name | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `AUTH_SECRET` | Auth.js session secret |
| `APP_PUBLIC_URL` | Current public tunnel URL (order page links, image URLs, OAuth redirect) |
| `TOKEN_ENCRYPTION_KEY` | 32-byte key for AES-256-GCM encryption of Instagram tokens |
| `IG_APP_ID` | Meta app ID |
| `IG_APP_SECRET` | Meta app secret |
| `IG_API_VERSION` | Graph API version used in URLs |
| `GEMINI_API_KEY` | Google AI Studio key |
| `GEMINI_BASE_URL` | `https://generativelanguage.googleapis.com/v1beta/openai/` |
| `GEMINI_MODEL` | Main model ID |
| `GROQ_API_KEY` | Groq key (Groq, not Grok) |
| `GROQ_BASE_URL` | `https://api.groq.com/openai/v1` |
| `GROQ_MODEL` | Fallback model ID |
| `AI_TIMEOUT_MS` | AI call timeout, default 15000 |
| `AI_DAILY_LIMIT_PER_BUSINESS` | Max AI calls per business per day, default 500 |
| `AUTO_REPLY_THRESHOLD` | Confidence for automatic actions, default 0.85 |
| `POLL_INTERVAL_MINUTES` | Comment and message polling, default 2 |
| `UPLOADS_DIR` | Path to `uploads/` |
| `LOG_LEVEL` | pino level, default `info` |
| `SEED_OWNER_PASSWORD` | Password for the demo owner created by the seed |
| `FEATURE_WEBHOOKS` | `false`. Later feature |
| `FEATURE_PUBLIC_DM` | `false`. Later feature |
| `IG_WEBHOOK_VERIFY_TOKEN` | Only when `FEATURE_WEBHOOKS` is on |

Model IDs are always read from config, never hard-coded. `AUTO_REPLY_THRESHOLD` below 0.85 is not allowed (D7). Raising it needs team agreement based on evaluation data.

## 5. AI module contract (`packages/ai`)

### 5.1 Providers and fallback

- One OpenAI SDK client per provider, created from base URL, key and model in config.
- Order: Gemini first, Groq second.
- Timeout: `AI_TIMEOUT_MS` (15 s) per call.
- Switch to Groq on: network error, HTTP 5xx, HTTP 429 (rate limit), timeout.
- Invalid JSON or schema failure: one retry on the same provider. If still invalid, try Groq once. If Groq also fails, return `needs_human: true` with reason `ai_failed`.
- Before each call, check the daily limit for the business (`ai_calls` count today, Europe/Skopje day). Above the limit no call is made and the comment waits for a human with reason `ai_limit`.
- Evaluation calls are not counted against a business limit.

- A provider is used only when both its key and its model are set. With no provider configured, every call returns `ai_not_configured` and the worker uses its mock, so every comment waits for a human.
- The fallback rules are in `packages/ai/src/runner.ts`. Prompts are in `src/prompts/`, schemas in `src/schemas/`, post-validation in `src/validate.ts`.

### 5.2 Comment analysis response

Zod schema `CommentAnalysis`. This is the contract between the AI module, the worker and the dashboard. Changing it means updating this file, `DB.md`, the worker and the dashboard, and needs team agreement.

| Field | Type | Rule |
|---|---|---|
| `intent` | enum | `price`, `availability`, `delivery`, `order`, `praise`, `complaint`, `spam`, `other` |
| `script` | enum | `cyrillic`, `latin` |
| `product_id` | string or null | Must be an ID from the context sent to the model, else set to null and `needs_human` true |
| `variant` | string or null | Must be a variant of that product in the knowledge base |
| `city` | string or null | Cyrillic city name. Must be a delivery zone if delivery is asked |
| `confidence` | number | 0 to 1 |
| `needs_human` | boolean | True for missing data, complaints, `never_auto` topics |
| `reason` | string or null | Short English reason when `needs_human` is true |
| `reply` | string or null | Macedonian Cyrillic only. Null when no reply should be suggested |

Example:

```json
{
  "intent": "price",
  "script": "latin",
  "product_id": "0193c0de-...",
  "variant": "црвени",
  "city": "Куманово",
  "confidence": 0.92,
  "needs_human": false,
  "reason": null,
  "reply": "Здраво! Букет 15 рози е 1.080 ден. Доставата до Куманово е 150 ден., истиот ден. Нарачајте преку линкот во профилот."
}
```

Post-validation in code (not trusted to the model):
- `product_id` and `variant` exist in the business knowledge base.
- `reply` contains no Latin letters except brand names from the knowledge base, and every number in it appears in the context.
- `intent = complaint` forces `needs_human = true`.

Other schemas in `packages/ai/schemas`:
- `CaptionSuggestions`: array of exactly 3 strings.
- `OrderExtraction`: `address`, `phone`, `day`, each string or null, plus `missing` (list of field names).

### 5.3 Prompts

- Stored in `packages/ai/prompts/`, one file per task (`comment-analysis`, `captions`, `order-extraction`).
- Each prompt has a version string (for example `comment-analysis@3`). The version is logged in every `ai_calls` row and in evaluation results.
- Any change bumps the version and needs an evaluation run before merging to `main`.
- Prompts get only the business context needed: matched products, zone, active promotions, rules and tone.

### 5.4 Normalization and context

- Text is lowercased and transliterated so Cyrillic and Latin map to the same form (for example "ц" and "c", "ч" and "c", "ш" and "s").
- The function is `normalizeText` in `packages/db/src/normalize.ts`, because the seed and every product write need it to fill `aliases_normalized` and `city_normalized`. `packages/ai` imports it from `@leadbuddy/db` and does not keep its own copy.
- Products are matched by `pg_trgm` similarity against normalized aliases (see `DB.md`), word by word: each word of the comment (3 letters or more) is compared with each alias word, and the best 5 products go into the prompt. Queries are in `packages/db/src/queries/knowledge.ts`.
- The prompt context has every final price already calculated (variant price, price with an active promotion), so the model never calculates and every number it may use is in the context.
- City is matched against `delivery_zones` with the same normalization.

### 5.5 Logging to `ai_calls`

Every call (success or failure, including evaluation) writes one row: business, task, provider, model, prompt version, input and output token counts, latency in ms, status (`ok`, `invalid_json`, `schema_error`, `timeout`, `rate_limited`, `error`), fallback used, and the related comment or message ID. The full prompt and response text are not stored for real buyers.

## 6. Instagram integration

Base: `https://graph.instagram.com/{IG_API_VERSION}`. All calls with plain `fetch` in one module in `apps/worker`.

### 6.1 Endpoints

| Use | Endpoint |
|---|---|
| OAuth authorize | `https://www.instagram.com/oauth/authorize` |
| Short-lived token | `POST https://api.instagram.com/oauth/access_token` |
| Long-lived token | `GET /access_token?grant_type=ig_exchange_token` |
| Refresh token | `GET /refresh_access_token?grant_type=ig_refresh_token` |
| Account | `GET /me?fields=user_id,username` |
| Create container | `POST /{ig-user-id}/media` (`image_url`, `caption`, `is_carousel_item`, `media_type=CAROUSEL`, `children`) |
| Container status | `GET /{container-id}?fields=status_code` |
| Publish | `POST /{ig-user-id}/media_publish` (`creation_id`) |
| List media | `GET /{ig-user-id}/media?fields=id,caption,timestamp,permalink` |
| Comments | `GET /{ig-media-id}/comments?fields=id,text,timestamp,from,replies` |
| Public reply | `POST /{ig-comment-id}/replies` |
| Hide comment | `POST /{ig-comment-id}?hide=true` |
| Private reply (testers) | `POST /{ig-user-id}/messages` with `recipient.comment_id` |
| Conversations (testers) | `GET /{ig-user-id}/conversations` and `GET /{conversation-id}?fields=messages` |
| Send DM (testers) | `POST /{ig-user-id}/messages` with `recipient.id` |

Private replies and DMs go only to users in the business's test account list. With `FEATURE_PUBLIC_DM` off, the code refuses to message anyone else.

### 6.2 Polling

- Comments: every `POLL_INTERVAL_MINUTES` (2) for posts published in the last 30 days.
- Messages: every 2 minutes, only if private messages are on and the business has test accounts.
- New items are inserted with `ON CONFLICT DO NOTHING` on the Instagram ID.

### 6.3 Tokens

- Long-lived tokens (valid about 60 days) are stored encrypted with AES-256-GCM.
- Daily job refreshes tokens older than 7 days.
- If a refresh fails or the token is invalid (error code 190), the account is marked `needs_reconnect` and the owner sees a banner. Polling stops for that account.

### 6.4 Errors and rate limits

- Read `X-Business-Use-Case-Usage` on every response. If any value is above 80%, skip the next polling cycle for that account and log a warning.
- HTTP 429 or rate-limit error codes: exponential backoff (1, 2, 4, 8 minutes, max 15) through pg-boss retry.
- HTTP 5xx: retry up to 3 times with backoff.
- Other 4xx: no retry, log, and show the error on the related post, reply or order.

## 7. Background jobs (pg-boss)

| Job | Trigger | What it does |
|---|---|---|
| `poll-comments` | Cron every 2 min | For each connected account, fetch new comments on posts from the last 30 days, store them, enqueue `analyze-comment` |
| `analyze-comment` | New comment | Normalize, build context, call AI, store `comment_analyses`, create lead, apply automation level |
| `send-reply` | Approval or auto rule | Send public reply or hide, store result in `replies` |
| `send-private-reply` | Lead from a tester | Send the one private reply, store in `dm_messages` |
| `poll-messages` | Cron every 2 min | Fetch tester messages, store, enqueue `extract-order` |
| `extract-order` | New tester message | AI extraction, create order with `source = dm` or flag for human |
| `publish-post` | Scheduled time (`startAfter`) | Create containers, poll status every 5 s up to 5 min, publish, store `ig_media_id` |
| `refresh-ig-tokens` | Cron daily 03:00 | Refresh tokens older than 7 days |
| `cleanup-retention` | Cron weekly, Sunday 04:00 | Delete data past retention (see `DB.md`) |

Job names and payloads are in `packages/db/src/jobs.ts`. The web app adds jobs through `apps/web/src/lib/queue.ts`. The queues exist after the worker has run once. Before that, or when the queue is down, the reply is marked as failed and the user can try again.

All cron times are Europe/Skopje. Jobs are idempotent: running a job twice must not send a reply twice or create a duplicate order.

Worker structure (`apps/worker/src`):

- `ports/` holds the interfaces the jobs use: `InstagramClient` (section 6) and `AiClient` (section 5). `packages/ai` and the real Instagram client will implement them.
- `mocks/` holds the implementations used until then. The Instagram mock returns no new comments or messages and answers writes with fake IDs. The AI mock returns `ai_not_configured`, so every comment waits for a human.
- `jobs/` holds one handler per job. Each takes the `businessId` from the payload and scopes every query to it. Retries: 429 and 5xx from Instagram are retried with backoff, other errors mark the reply or post as failed.
- `send-reply` sends only replies with status `pending`. A failed reply is never sent later by itself, because the user may have sent another one since.
- Instagram tokens are encrypted with `packages/db/src/token-crypto.ts` (section 11), because the seed needs it too. `lib/automation.ts` holds the automation level rules (PRD.md AC-C6 to AC-C9).
- `extract-order` only logs the extracted fields for now. Creating the `dm` order comes with the DM flow and will use the price calculation in `packages/db/src/pricing.ts`.
- Run it with `pnpm dev:worker`. Handler tests in `jobs/jobs.test.ts` run against the local Postgres, so `pnpm test` needs `docker compose up -d postgres`.

## 8. Logging

- pino JSON logs to stdout in web and worker.
- Every log line has `service`, `job` (worker), `businessId` when known and `requestId` (web).
- Never log tokens, API keys, passwords, phone numbers, addresses or full comment text of real buyers.

## 9. Testing strategy

- Vitest (unit and integration):
  - `packages/ai`: normalization, schema validation, fallback rules, post-validation, daily limit
  - `packages/db`: price calculation (product, variant, promotion, delivery), lead matching, order status transitions
  - `apps/worker`: job logic with Instagram and AI mocked, idempotency
- Playwright (3 tests on seed data):
  1. Comment analysis visible and reply approved
  2. Public order page creates an order linked to a lead
  3. Post creation with crop and caption choice (publish mocked)
- CI (GitHub Actions): lint, typecheck and Vitest on every push to `dev` and on pull requests. Playwright on pull requests to `main`.
- Instagram and AI are never called for real in CI.

## 10. Local development and demo

Local:

```
pnpm install
pnpm setup:env
docker compose up -d postgres
pnpm db:migrate
pnpm db:seed
pnpm dev
pnpm dev:worker
```

`pnpm setup:env` copies `.env.example` to `.env` and fills `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY` and `SEED_OWNER_PASSWORD` with random values.

Docker: one `Dockerfile` with the targets `web`, `worker` and `app`. In `docker-compose.yml`, the `migrate` service runs `prisma migrate deploy` and exits, and web and worker start after it succeeds. Inside Docker, `DATABASE_URL` points to the `postgres` service. The seed runs with `docker compose run --rm migrate pnpm db:seed`.

Demo:

1. `docker compose up -d --build` (postgres, migrate, web, worker).
2. `cloudflared tunnel --url http://localhost:3000` and copy the URL.
3. Set `APP_PUBLIC_URL` to that URL and restart web and worker.
4. Update the redirect URI in the Meta app and the link in bio on the test profile.
5. Run the scenario in `PRD.md` section 8.

The laptop must stay on and awake during the demo.

## 11. Security rules

- Instagram tokens encrypted with AES-256-GCM. Key only in `.env`.
- Passwords hashed with bcrypt.
- No secrets in Git, logs, client bundles or error messages.
- Every database query is scoped by `business_id` of the logged-in user (see `DB.md`). Role checks on the server for every owner-only action.
- The public order page accepts only the listed fields, validates them with Zod and calculates prices on the server.
- Rate limit the public order page per IP.
- Uploaded images are re-encoded by sharp and stripped of metadata. Only JPEG, PNG and WebP are accepted as input.
- When `FEATURE_WEBHOOKS` is on: verify `X-Hub-Signature-256` on every request.
- No real buyer data on the Gemini free tier.

## 12. Open questions

- Exact `AI_DAILY_LIMIT_PER_BUSINESS` value after measuring real usage (500 until then).
- Gemini and Groq model IDs, chosen after the first evaluation run.
