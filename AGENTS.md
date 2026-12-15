# LeadBuddy - Rules for AI Coding Agents (AGENTS)

Every AI coding agent must read this file and follow it before changing anything in this repository. The project is LeadBuddy. Older names "CommentCart" and "Нарачко" mean the same project.

## 1. Read first, in this order

1. `docs/DECISIONS.md`
2. `docs/PRD.md`
3. `docs/TECH.md`
4. `docs/DB.md`
5. `AGENTS.md` (this file)
6. `docs/PROGRESS.md` (what is done, in progress and next)

Read the code you will change, and its tests, before editing.

## 2. Source of truth

If two documents disagree, the higher one wins:

1. `DECISIONS.md`
2. `PRD.md`
3. `TECH.md` and `DB.md`
4. `AGENTS.md`

Code never overrides the documents. If code and documents disagree, ask before changing either.

## 3. Asking for decisions and feedback

Whenever you need a decision or feedback, use the AskUserQuestion tool:

- At most 4 questions per call. Each question has 2 to 4 options.
- Put the recommended option first and add "(Recommended)" to its label. Use the option description for a one-sentence reason.
- Keep each header at most 12 characters.
- Do not add an "Other" option. The user can always type their own answer.
- If the tool is not available, ask in plain text with numbered options and a recommended default, and say that the tool was not available.

You must ask, and never guess, before:

- any change to scope or to a feature in `PRD.md`
- any change to the database schema
- any change to the AI response format (`TECH.md` section 5)
- adding, removing or upgrading a dependency
- anything that touches a decision in `DECISIONS.md`
- turning on a feature flag or adding a new one

Also ask when a request is ambiguous or contradicts these documents.

## 4. Git rules (D16)

- Two long-lived branches: `main` and `dev`.
- All daily work is committed to `dev`.
- Never commit or push to `main`. Changes reach `main` only by merging `dev` when it is stable.
- Merging `dev` into `main`: at the end of each week and before each demo, only if CI on `dev` is green and Playwright passes. One assigned team member opens a pull request from `dev` to `main` and another member approves it. Agents do not open or merge this pull request unless the assigned member asks.
- Commit messages: English, one line, at most 72 characters, with a prefix:
  - `feat:` new behavior
  - `fix:` bug fix
  - `docs:` documentation only
  - `test:` tests only
  - `chore:` tooling, config, dependencies
- Example: `feat: add order page price calculation`
- Make small commits. One logical change per commit.

## 5. No AI contributors (D17)

- Commits are authored only by team members, with their own Git identity. Never change `user.name` or `user.email`.
- Never add `Co-Authored-By` trailers, "Generated with" lines or any other AI attribution to commits, pull requests, code or comments.
- Automatic AI attribution must stay turned off in every AI tool.
- Never push to `main`.
- Never force push, rebase pushed commits, amend pushed commits or rewrite Git history in any other way without asking.

## 6. Hard rules

Never add any of these without team agreement (`DECISIONS.md`, "Not used in this project"):

- Ollama or any local model
- AI image generation (ComfyUI, Stable Diffusion or similar)
- Text-to-speech, speech-to-text, video generation (Piper, Whisper, FFmpeg or MoviePy reels)
- TikTok and other platforms
- Python backend (FastAPI, SQLAlchemy, Alembic)
- Celery, Redis, MinIO
- LangChain, vector databases, embeddings

Also never:

- commit secrets, tokens, API keys or a real `.env` file
- hard-code model IDs (they come from config)
- change the AI response schema or the database schema without updating the documents in the same change
- send private replies or DMs to anyone who is not in the business's test account list
- send real buyer data to the Gemini free tier
- write a query on a tenant table without a `business_id` filter
- invent prices, variants, delivery zones or promises in prompts, replies or seed data that do not exist in the knowledge base
- lower `AUTO_REPLY_THRESHOLD` below 0.85
- skip, disable or delete a test to make CI pass

## 7. How to make a change

1. Read the relevant documents and code.
2. If the request is ambiguous or conflicts with the documents, ask with AskUserQuestion.
3. Keep the change small and scoped to the request. No unrelated refactors or formatting changes.
4. Follow the existing structure in `TECH.md` section 3.
5. Write or update tests.
6. Run the definition of done checks (section 10).
7. Update the documents if behavior, schema, config or contracts changed.
8. Update `docs/PROGRESS.md`: move the task to Done with the date, and adjust Next if needed.
9. Commit to `dev` with a short message.

## 8. Database changes

Only after approval (section 3), and in this order:

1. Update `DB.md`.
2. Update `packages/db/prisma/schema.prisma`.
3. Run `pnpm prisma migrate dev --name <short_snake_case_name>`.
4. Update the seed if needed and keep it idempotent.

One migration per logical change. A migration already pushed to `dev` is never edited or deleted. Fix mistakes with a new migration. Do not use `prisma db push`.

## 9. When to update the documents

Update in the same commit or the next one, before pushing:

| Change | Update |
|---|---|
| New or changed feature, acceptance criteria | `PRD.md` |
| New env variable, job, endpoint, dependency, folder | `TECH.md` and `.env.example` |
| Schema, index, enum, retention | `DB.md` |
| AI response schema or prompt contract | `TECH.md` section 5 |
| Agent workflow rule | `AGENTS.md` |
| Task started, finished or reordered | `docs/PROGRESS.md` |

`DECISIONS.md` is changed only by the team.

## 10. Definition of done

A change is done when:

- `pnpm lint` passes
- `pnpm typecheck` passes
- `pnpm test` (Vitest) passes
- new logic has tests (AI module, normalization, pricing, worker jobs)
- the documents are updated (section 9)
- CI on `dev` is green after push
- before merging to `main`: `pnpm test:e2e` (Playwright) passes

## 11. Language rules

| Where | Language |
|---|---|
| Code, identifiers, comments, docs, commit messages, logs | English |
| UI text | Macedonian, Cyrillic only |
| AI replies to buyers, private messages, captions | Macedonian, Cyrillic only, even when the comment is in Latin script |

- Use only Macedonian Cyrillic letters and words. No Bulgarian, Serbian or Russian letters or words.
- Tone in replies comes from business settings ("Вие" or "ти").
- In documents the team submits: no long dashes (use "-"), no arrows, no middle dots, no approximate or multiplication signs, no semicolons.

## 12. Feature flags and "later" features

- `FEATURE_WEBHOOKS` and `FEATURE_PUBLIC_DM` are off by default and stay off in the MVP.
- Write code for these features only when the team asks. Keep it behind the flag, so the app works the same with the flag off.
- Never turn a flag on, change its default or add a new flag without asking.
- Do not build other features marked "later" or "out of scope" in `PRD.md`. Ask first.
- If time is short, analytics is the first module to cut (`PRD.md` section 6).
