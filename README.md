# LeadBuddy

Instagram comment-to-order assistant for small Macedonian businesses.

Before changing anything, read `AGENTS.md` and the documents in `docs/`. Where the work stands is in `docs/PROGRESS.md`.

## First-time setup

You need Git, Node.js 24, pnpm 12 and Docker Desktop.

```
npm install -g pnpm@12.29.0
git clone https://github.com/marioGitW/LeadBuddy.git
cd LeadBuddy
git checkout dev
pnpm install
pnpm setup:env
docker compose up -d postgres
pnpm db:migrate
pnpm db:seed
```

- `pnpm setup:env` creates `.env` from `.env.example` with new random secrets. It never overwrites an existing `.env`. Never commit `.env`.
- Docker Desktop must be running before `docker compose`.
- Use your own Git name and email (`git config user.name`, `git config user.email`).

## Daily work

| Command           | What it does                                        |
| ----------------- | --------------------------------------------------- |
| `pnpm dev`        | Web app on http://localhost:3000                    |
| `pnpm dev:worker` | Background worker (run it in a second terminal)     |
| `pnpm lint`       | ESLint                                              |
| `pnpm typecheck`  | TypeScript in every package                         |
| `pnpm test`       | Vitest. Needs Postgres running and the seed applied |
| `pnpm format`     | Prettier                                            |
| `pnpm db:seed`    | Reset the demo data (safe to run again)             |

Log in as `owner@demo.local` with `SEED_OWNER_PASSWORD` from your `.env`.

Before you push: `pnpm format`, `pnpm lint`, `pnpm typecheck` and `pnpm test` must pass. CI runs the same checks on every push to `dev`.

## AI keys

Without keys the app works, and every comment waits for a human. To turn the AI on, set these in `.env`, then restart the worker:

- `GEMINI_API_KEY` from https://aistudio.google.com/apikey and `GEMINI_MODEL`
- `GROQ_API_KEY` from https://console.groq.com/keys and `GROQ_MODEL`

A provider is used only when both its key and its model are set. Instagram is mocked until its real client is built.

## Whole stack in Docker

```
docker compose up -d --build
docker compose run --rm migrate pnpm db:seed
```

This starts Postgres, applies migrations, then starts the web app (port 3000) and the worker. Stop it with `docker compose down`. The demo steps are in `docs/TECH.md` section 10.

## Working on a feature

1. Pull `dev` and pick the next item from `docs/PROGRESS.md`. Put your name under In progress.
2. Follow `AGENTS.md`: ask before schema, dependency or scope changes, and keep the documents up to date.
3. Commit small changes to `dev` with a short message such as `feat: add product list`.
4. Move the item to Done in `docs/PROGRESS.md` when it is finished.

AI tools must not add themselves as co-authors (D17). Claude Code is set up for that in `.claude/settings.json`. Turn it off yourself in any other AI tool you use.
