# LeadBuddy - Progress

Where the work stands. Update this file in the same commit as the work: move a task to Done with the date, and keep Next in order. Dates are Europe/Skopje.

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
| 2026-12-15 | `packages/ai`: Gemini then Groq through the OpenAI SDK, fallback and retry rules, daily limit, `ai_calls` logging, versioned prompts for the 3 tasks, Zod schemas, knowledge base context with word-by-word `pg_trgm` matching, post-validation in code. The worker uses it when keys are set. Waiting for review and API keys |

## In progress

| Who | What |
|---|---|
| - | Nothing right now |

## Next

1. Real Instagram client in the worker (replaces the mock)
2. Dockerfiles for web and worker, so `docker compose up -d` runs the whole demo (`TECH.md` section 10)
3. Playwright tests (`TECH.md` section 9) and running them on pull requests to `main`
4. Evaluation script and the labeled comment set (D12), then choose `GEMINI_MODEL` and `GROQ_MODEL` from the results
