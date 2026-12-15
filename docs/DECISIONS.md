# LeadBuddy - Decisions

The decisions the team has agreed on. If any file in the project contradicts this list, this list wins. Details are in `PROJECT_CONTEXT.md`.

## Active decisions

| ID | Decision |
|---|---|
| D1 | AI runs only through hosted APIs: Gemini (Google) is the main model, Groq is the fallback. Both are called through the OpenAI SDK with OpenAI-compatible base URLs. |
| D2 | No AI-generated images or video. The user uploads their own photos, and the server prepares them for Instagram with sharp. |
| D3 | Instagram only. Image posts and carousels. |
| D4 | Instagram API with Standard Access only. Comments are fetched by polling every 2 minutes. Private replies and DMs only to test accounts. Everyone else orders through the public order page (link in bio). |
| D5 | Webhooks and DMs to all buyers are later additional features. They need a registered company verified by Meta (Business Verification) and Meta App Review. Prepared in code behind `FEATURE_WEBHOOKS` and `FEATURE_PUBLIC_DM`, both off. |
| D6 | The AI answers only from the business's knowledge base. Missing data, complaints and `never_auto` topics go to a human. |
| D7 | Default automation level is 1 (everything waits for approval). Level 3 auto-replies only at confidence 0.85 or higher. |
| D8 | TypeScript everywhere: Next.js (web and API), Node.js worker, PostgreSQL with Prisma. |
| D9 | pg-boss in PostgreSQL for background and scheduled jobs. No Redis. |
| D10 | Uploaded images are stored in `uploads/` and served through Cloudflare Tunnel. |
| D11 | Focus on Macedonian comments in Cyrillic and Latin script. Replies are always in Macedonian Cyrillic. |
| D12 | The model benchmark on about 300 labeled comments is part of the project. |
| D13 | Demo cost is 0 EUR. |
| D14 | Team of 4. |
| D16 | Git strategy: two long-lived branches. "main" holds only stable, working versions. "dev" is where all team members commit their daily work. Nobody commits directly to "main". Changes reach "main" only by merging "dev" when it is stable. Commit messages are short, one line. |
| D17 | No AI contributors: commits are authored only by team members with their own Git identity. AI agents must never add "Co-Authored-By" trailers, "Generated with" lines or any other AI attribution to commits, pull requests or code. Automatic AI attribution is turned off in every AI tool the team uses. Agents never push to "main", never force push and never rewrite Git history without asking. |

## Not used in this project

Do not add these without the team agreeing first:

- Ollama or any local model
- AI image generation (ComfyUI, Stable Diffusion or similar)
- Text-to-speech, speech-to-text and video generation (Piper, Whisper, FFmpeg or MoviePy reels)
- TikTok and other platforms
- Python backend (FastAPI, SQLAlchemy, Alembic)
- Celery, Redis, MinIO
- LangChain, vector databases, embeddings

## API keys and endpoints

- `GEMINI_API_KEY` from Google AI Studio. OpenAI-compatible base URL: `https://generativelanguage.googleapis.com/v1beta/openai/`
- `GROQ_API_KEY` from console.groq.com. OpenAI-compatible base URL: `https://api.groq.com/openai/v1`
- Groq (groq.com) is not Grok (xAI). The project uses Groq.
- Model IDs are kept in configuration, not in code, because providers rename and retire models.

## Out of scope

AI image and video generation, TikTok and other platforms, online payment, mobile app.
