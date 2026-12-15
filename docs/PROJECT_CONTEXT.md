# LeadBuddy - Project Context

**LeadBuddy** is an AI sales assistant on Instagram for small local businesses in North Macedonia.

This file is the single source of truth for what the project is and how it works. If any other file says something different, this file and `DECISIONS.md` win.

---

## 1. Context

**Why it matters:** it sets the scale. This is a one-semester university project for 4 students, so always prefer the simplest solution that works.

- Student project for the course "Team Project" (Тимски проект) at FINKI, Ss. Cyril and Methodius University, Skopje.
- Team of 4 students.
- The mentor has accepted the idea. The goal now is a working university project with a demo. A startup is a possibility later, but it is not the focus.
- The demo must cost 0 EUR (free tiers and local execution).

## 2. Problem and solution

**Why it matters:** every feature must serve this problem. Anything that does not is out of scope.

Many small businesses in North Macedonia sell through Instagram. Buyers ask about price, delivery and availability in comments, often in Latin script ("kolku cini buketot do Kumanovo?"). The owner replies by hand and late, and some buyers are lost.

LeadBuddy is a web application that:

- writes post captions from product data and publishes them to Instagram after approval
- reads comments, recognizes the intent and suggests a reply based only on the business's own data
- records interested people as leads and guides them to an order
- shows which posts bring orders, not just likes

## 3. Key decisions

**Why it matters:** these are fixed constraints. Do not bring back removed options (local models, AI images) unless the team agrees. The full list is in `DECISIONS.md`.

- **No local AI.** No Ollama and no local models. AI runs only through hosted APIs: **Gemini** (Google) is the main model, **Groq** is the fallback. Both are called through the OpenAI SDK with OpenAI-compatible base URLs, so switching provider means changing only the base URL and the model name.
- **No AI images or video.** The user uploads their own photos.
- **Grounded replies only.** The AI answers only from the business's knowledge base. If the data is missing, the comment goes to a human.
- **Instagram API with Standard Access only.** No Meta Advanced Access.
- **Later, as additional features:** webhooks and DMs to all buyers. These are possible only if the business is a registered company verified by Meta (Business Verification) and the app passes Meta App Review. They are prepared in code but turned off with the feature flags `FEATURE_WEBHOOKS` and `FEATURE_PUBLIC_DM`.

## 4. Users

**Why it matters:** buyers never log in, so every buyer-facing step must happen on Instagram or on the public order page.

- **Business owner** (or employee): works in the web dashboard.
- **Buyer**: uses only Instagram (comments, messages) and the public order page. Never sees the app.

## 5. How it works

**Why it matters:** this is the end-to-end behavior the code must implement.

### 5.1 Setup (done once)

**Why it matters:** the knowledge base is the only source the AI may answer from, so its quality decides the quality of every reply.

- Login and connection of an Instagram professional account (Business Login for Instagram).
- Knowledge base:
  - products: name, description, price, stock, variants (color, size) and aliases in Cyrillic and Latin, for example "букет, buket, рози, ruzi"
  - product photos
  - delivery zones: city, price, delivery time
  - promotions with start and end dates
  - FAQ entries and topics the AI must never answer on its own (complaints, returns)
- Settings: formal "Вие" or informal "ти", automation level, whether private messages are sent, list of test accounts.

### 5.2 Posts

**Why it matters:** publishing is the main Meta API integration and proves the Instagram connection works end to end.

1. The user picks a product and uploads one or more photos (carousel up to 10).
2. The user crops them in the browser to 4:5 or 1:1.
3. The server processes them with sharp: EXIF rotation, sRGB JPEG, max 1440 px wide, under 8 MB, metadata removed (including GPS).
4. The AI writes three caption suggestions from the product data (price, promotion, delivery). The user picks one, edits it and approves.
5. At the scheduled time the worker:
   - creates a media container (`POST /me/media` with the public image URL)
   - waits for status `FINISHED`
   - publishes (`POST /me/media_publish`) and stores `ig_media_id`

The image must be publicly reachable, so it is served through Cloudflare Tunnel.

### 5.3 Comments

**Why it matters:** this is the core feature and the new part of the project: understanding Macedonian comments in both Cyrillic and Latin script.

1. Every 2 minutes the worker fetches new comments on posts from the last 30 days. This is polling, because webhooks need Advanced Access. Each comment is stored once (unique `ig_comment_id`).
2. The text is normalized (transliteration, Cyrillic and Latin to the same form). Then context is fetched from the knowledge base:
   - the relevant products, matched by aliases (`pg_trgm`)
   - the delivery zone for the mentioned city
   - active promotions and rules
3. The AI returns JSON (see section 8): intent, script, product, variant, city, confidence, `needs_human`, reason and suggested reply. The response is validated with a Zod schema. If it is invalid, the call is retried once, then the comment goes to a human.
4. Automation levels:
   - level 1: everything waits for approval (recommended at the start)
   - level 2: praise gets an automatic reply, spam is hidden, everything else waits
   - level 3: everything with confidence 0.85 or higher is replied to automatically

   Complaints and anything with `needs_human` always go to a human.
5. Intents: `price`, `availability`, `delivery`, `order`, `praise`, `complaint`, `spam`, `other`.

### 5.4 From comment to order

**Why it matters:** it turns conversations into measurable sales, which is the main value for the business.

1. A comment with buying intent creates a lead, one per user per business.
2. Test account (a user with the Instagram Tester role in the Meta app):
   - the system sends one private reply: "За нарачка пратете ни адреса, телефон и ден"
   - if the buyer replies, the AI extracts address, phone and day from the message
   - an order is created (`source = dm`)
3. Buyer who is not a test account:
   - Standard Access does not allow DMs, so the public reply points to the link in bio
   - the link opens a public order page in the app: product, variant, quantity, name, phone, city, address, Instagram username
   - price, promotion and delivery are calculated from the knowledge base
   - the order (`source = order_page`) is linked to the lead by username
4. Every order stores the `post_id` of the post the buyer came from. Statuses: new, confirmed, shipped, paid, cancelled. Payment is cash on delivery.

### 5.5 Analytics

**Why it matters:** it shows which posts actually sell and feeds that back into new post suggestions.

Per post: comments, leads, orders and revenue. Example insight: posts with the price in the caption bring more orders. The AI uses the best-performing posts as examples for new suggestions.

### 5.6 Evaluation (research part)

**Why it matters:** it replaces guessing with measurement. The team chooses the model and the auto-reply threshold based on data, and the final report gets concrete numbers.

What it is: a separate script (not a user-facing feature) that checks how well each AI model understands Macedonian comments.

Why it is done:

- to choose the main and fallback model by accuracy, speed and cost, especially for Latin-script comments
- to check that the 0.85 confidence threshold for automatic replies is safe, and raise it if the model is wrong too often at that level
- to find weak spots (for example sarcasm like "баш супер, трет ден ја чекам нарачката" being read as praise) and fix the prompt
- to give the report and the defense real numbers instead of "the AI works well"

When it is done:

- weeks 1 to 3: collect and label the comments (can start right away, only the intent list must be agreed first)
- when the AI module works (around weeks 4 to 6): first run, then choose the models and improve the prompt
- after every prompt change: run again, like a regression test (takes a few minutes)
- weeks 9 and 10: final run, these numbers go into the report

How it is done:

- **Data:** 300 hand-labeled comments, about half Cyrillic and half Latin. Collected from a pilot business (with permission) and written by the team, including typos and slang. Two members label each comment independently, then resolve disagreements.
- **Models:** 2 or 3 models through the same AI module, for example a Gemini Flash-Lite model, a Gemini Flash model and a model on Groq. A simple rule-based classifier is the baseline.
- **Metrics:**
  - accuracy, precision, recall and F1 per intent
  - the same split by Cyrillic and Latin
  - accuracy of the detected product and city
  - share of `needs_human`
  - latency and cost per 1,000 comments
- **Cost:** almost nothing (300 comments through a cheap model cost about 0.2 USD). If the free daily limit is too low, split the run over several days.
- **Smaller option:** 100 comments and 2 models if the team needs less work.

## 6. What Standard Access allows

**Why it matters:** it defines what can be built and demoed without Meta verification.

| Feature | Standard Access |
|---|---|
| Publishing and scheduling | Yes |
| Reading comments on own posts | Yes (polling) |
| Public reply, hiding and deleting comments | Yes |
| Webhooks | No (replaced by polling) |
| Private reply and DM | Only to people with a role in the app (testers) |

## 7. Architecture

**Why it matters:** it splits the system so 4 people can work in parallel, and the AI provider or the Instagram API can change in one place.

- **Web app (Next.js):** dashboard, REST API (route handlers), public order page, photo upload.
- **Worker (Node.js + pg-boss):** comment and message polling, AI analysis, scheduled publishing, Instagram token refresh.
- **AI module (shared package):**
  - one OpenAI-compatible client
  - Gemini as the main model, Groq as the fallback on error, rate limit or timeout
  - Zod schemas for every response
  - every call is logged in `ai_calls`
- **PostgreSQL:** all data and the job queue (pg-boss, no Redis).
- **`uploads/`:** processed JPEG images.
- **Cloudflare Tunnel:** public HTTPS link for the order page and for images that Instagram downloads.
- Everything starts with **Docker Compose** (web, worker, PostgreSQL).

## 8. Example AI response for a comment

**Why it matters:** this JSON is the contract between the AI module, the worker and the dashboard. Changing it means changing all three.

Comment: "kolku cini buketot so crveni ruzi do kumanovo?"

```json
{
  "intent": "price",
  "script": "latin",
  "product_id": "...",
  "variant": "црвени",
  "city": "Куманово",
  "confidence": 0.92,
  "needs_human": false,
  "reason": null,
  "reply": "Здраво! Букет 15 рози е 1.080 ден. Доставата до Куманово е 150 ден., истиот ден. Нарачајте преку линкот во профилот."
}
```

If the buyer asks for "жолти рози" and the knowledge base has no such variant, the AI returns `"needs_human": true` and does not invent an answer.

Rules for replies:

- Replies are always in Macedonian Cyrillic, even when the comment is in Latin script.
- The tone ("Вие" or "ти") comes from the business settings.
- Never invent prices, variants, delivery zones or promises that are not in the knowledge base.
- Private messages say that an automated assistant is replying and that a human can take over.

## 9. Tech stack

**Why it matters:** one language (TypeScript) across web, worker and AI keeps the whole team on one toolchain.

- Language: TypeScript everywhere
- Frontend: Next.js (App Router), React, Tailwind CSS, shadcn/ui
- Backend: Next.js route handlers, Zod, Auth.js
- Background jobs: Node.js worker, pg-boss
- Database: PostgreSQL, Prisma, `pg_trgm`
- AI: OpenAI SDK with the OpenAI-compatible base URLs of Gemini and Groq
- Instagram: Instagram API with Instagram Login (`graph.instagram.com`), plain `fetch`, no SDK
- Images: react-dropzone, react-easy-crop, sharp
- Environment: Docker Compose, Cloudflare Tunnel
- Quality: Vitest, Playwright, ESLint, Prettier, GitHub Actions
- Teamwork: GitHub, pull requests, GitHub Projects

## 10. Database

**Why it matters:** the schema is the shared contract between all modules. Agree on it before parallel work starts.

21 tables in PostgreSQL:

- **Business and knowledge base:** `users`, `businesses`, `instagram_accounts`, `products` (`aliases text[]`), `product_variants`, `delivery_zones`, `promotions`, `kb_rules`
- **Posts:** `media_files`, `posts`, `post_media`
- **Comments and AI:** `comments`, `comment_analyses`, `replies`, `ai_calls`
- **Sales:** `leads`, `dm_messages`, `orders`, `order_items`
- **Evaluation:** `eval_samples`, `eval_results`

Important constraints:

- `comments.ig_comment_id` is unique
- `comment_analyses.comment_id` is unique
- `leads` is unique by (`business_id`, `ig_scoped_user_id`)
- every query is filtered by `business_id`
- `orders.post_id` is used for per-post analytics

## 11. Security and privacy

**Why it matters:** the app stores Instagram access tokens and buyers' personal data.

- Instagram tokens are encrypted (AES-256-GCM). Keys live in `.env`, never in Git.
- Passwords are hashed with bcrypt.
- Only necessary data is stored. Contact data only if the buyer sends it.
- Metadata is removed from uploaded images.
- Privacy policy page and a way to delete a buyer's data, in line with the North Macedonian Law on Personal Data Protection.
- When webhooks are turned on: verify `X-Hub-Signature-256` on every request.

## 12. Costs

**Why it matters:** the demo must run at 0 EUR, so every new dependency or service needs a free option.

- Demo: 0 EUR (free tiers of Gemini and Groq, a laptop with Docker, Cloudflare Tunnel).
- Optional:
  - a small payment for AI if free limits are not enough, or when testing with real customer data (on the free tier Google uses the data to improve its products)
  - a small VPS for 24/7 operation
  - a domain

## 13. What already exists

**Why it matters:** it avoids repeating work and shows which materials match the current plan.

- Clickable HTML prototype ("LeadBuddy прототип") with simulated AI (rules instead of a model). It shows:
  - comments with analysis and suggested reply
  - DM flow to an order for testers
  - order page and orders
  - posts and knowledge base
  - analytics and a small accuracy table
- Project documentation for the mentor (PDF, 9 pages, with ER diagram and architecture diagram). Matches this file.
- Short team overview (PDF, 3 pages). Matches this file.
- The work split between members is not final yet. Proposal: frontend, backend and database, Instagram and worker, AI and evaluation.

## 14. Writing rules

**Why it matters:** Macedonian text in the UI, in AI replies and in documents must be correct and look written by a person.

- Macedonian text uses only Macedonian Cyrillic, with no Bulgarian or other Cyrillic letters or words.
- Documents the team submits look simple and human-written: no long dashes (use the plain "-"), no arrows, no middle dots, no approximate or multiplication signs, and no semicolons.
