# LeadBuddy - Progress

Where the work stands. New to the project: start with the setup in `README.md`. Update this file in the same commit as the work: move a task to Done with the date, and keep Next in order. Dates are Europe/Skopje.

## Done

| Date | What |
|---|---|
| 2026-12-15 | Repository created with `main` and `dev`. Project documents and `AGENTS.md` added |
| 2026-12-15 | Claude Code AI attribution turned off in `.claude/settings.json` (D17) |
| 2026-12-15 | Workspace skeleton, `.env.example` and Postgres 17 in `docker-compose.yml` |
| 2026-12-15 | `PROJECT_CONTEXT.md` removed. Its content lives in `PRD.md`, `TECH.md` and `DB.md` |
| 2026-12-15 | `PROGRESS.md` added and linked in `AGENTS.md` |
| 2026-12-15 | Root tooling: TypeScript 6.0 strict, ESLint, Prettier, Vitest and the `lint`, `typecheck`, `test` scripts |
| 2026-12-15 | GitHub Actions CI runs format check, lint, typecheck and Vitest on pushes to `dev` and on pull requests |
| 2026-12-15 | `packages/db`: Prisma 7 schema from `DB.md` (21 tables), `init` migration with `pg_trgm`, trigram index and check constraints, `normalizeText`, idempotent demo seed, `pnpm db:migrate` and `pnpm db:seed`. CI applies the migration and runs the seed twice |

| 2026-12-15 | `apps/web`: Next.js 16 with Tailwind 4, shadcn/ui and Auth.js login for the seeded owner. Protected dashboard home with business name and counts, scoped by the session `businessId`. CI also builds the app |
| 2026-12-15 | `apps/worker`: pg-boss worker with pino logs and all 9 jobs from `TECH.md` section 7, cron in Europe/Skopje. Instagram and AI are mocked behind interfaces. Automation levels, token encryption, tester-only private replies and idempotency covered by 27 tests, most against Postgres |
| 2026-12-15 | `packages/ai`: Gemini then Groq through the OpenAI SDK, fallback and retry rules, daily limit, `ai_calls` logging, versioned prompts for the 3 tasks, Zod schemas, knowledge base context with word-by-word `pg_trgm` matching, post-validation in code. The worker uses it when keys are set |
| 2026-12-15 | Docker: `Dockerfile` for web and worker, `migrate` service, `docker compose up -d --build` runs the whole stack. `pnpm setup:env` creates `.env`. README has the setup steps for teammates. Waiting for review |
| 2026-12-24 | Products: list, add, edit, archive and restore, with variants and aliases. Dashboard menu. Owner-only API routes with the role read from the database. Employees see products but cannot change them (AC-S8). Tests for the queries, validation and API |
| 2026-12-24 | Delivery zones, promotions, FAQ and never_auto topics: list, add, edit and delete. A new promotion that overlaps another asks the owner to switch (AC-S9). The daily AI limit now starts at midnight also on days when the clocks change. The seed works after demo rows were deleted and added again |
| 2026-12-24 | Business settings: name, tone, automation level, private messages and test accounts (AC-S10). Owner-only pages answer 403 to employees (AC-S7) |
| 2026-12-24 | Users and roles: the owner adds, changes and deletes users (AC-S11). Every user can change their own password (AC-S12) |
| 2026-12-24 | Registration: anyone can create a business and becomes its owner (AC-S13). Setup and knowledge base is finished, except the Instagram connection, which is under Integration work |
| 2026-12-24 | Comments inbox: tabs, suggested replies, approve, edit, hide, ignore and trying again after a failure (AC-C10, AC-C12). The web app queues replies with pg-boss and the worker sends them to the mocked Instagram. The demo business has a connected demo account |
| 2026-12-26 | Leads: list with tabs, status changes by hand and merging of two leads (AC-O7, AC-O11). A buyer who ordered first and comments later keeps one lead (AC-O1) |
| 2026-12-26 | Public order page `/order/{slug}`: several products, prices calculated on the server, orders linked to a lead and its post, limit per visitor (AC-O5 to AC-O8). AI replies and orders use the same price calculation |

## In progress

| Who | What |
|---|---|
| - | Nothing right now |

## Next

Setup is finished. Before the features, someone adds the AI keys to their `.env` (see `README.md`).

Features, in the MVP order from `PRD.md` section 6:

1. Orders screen with status changes (AC-O9)
2. Posts: photo upload with crop, three caption suggestions, scheduled publishing
3. DM flow for testers: order from the extracted message (`extract-order`)
4. Evaluation benchmark (D12): labeled comment set and evaluation script, then choose `GEMINI_MODEL` and `GROQ_MODEL`
5. Analytics per post (cut first if time is short)

Integration work:

- Real Instagram client in the worker (replaces the mock) and the Instagram connection (OAuth) in the web app
- Playwright tests (`TECH.md` section 9) and running them on pull requests to `main`
