# LeadBuddy - Progress

Where the work stands. Update this file in the same commit as the work: move a task to Done with the date, and keep Next in order. Dates are Europe/Skopje.

## Done

| Date | What |
|---|---|
| 2026-12-15 | Repository created with `main` and `dev`. Project documents and `AGENTS.md` added |
| 2026-12-15 | Claude Code AI attribution turned off in `.claude/settings.json` (D17) |
| 2026-12-15 | Workspace skeleton, `.env.example` and Postgres 17 in `docker-compose.yml` |
| 2026-12-15 | `PROJECT_CONTEXT.md` removed. Its content lives in `PRD.md`, `TECH.md` and `DB.md` |

## In progress

| Who | What |
|---|---|
| Mario | Root tooling (TypeScript, ESLint, Prettier, Vitest) and CI on `dev` |

## Next

1. `packages/db`: Prisma schema from `DB.md`, first migration, idempotent seed, `pnpm db:migrate` and `pnpm db:seed`
2. `apps/web`: Next.js 16 with Tailwind, shadcn/ui and Auth.js login for the seeded owner
3. `apps/worker`: pg-boss worker with the jobs in `TECH.md` section 7, Instagram and AI mocked
4. `packages/ai`: Gemini and Groq client with fallback, Zod schemas, Cyrillic and Latin normalization
5. Playwright tests (`TECH.md` section 9) and running them on pull requests to `main`
