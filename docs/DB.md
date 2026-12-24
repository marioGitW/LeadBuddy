# LeadBuddy - Database (DB)

The data model. Read `DECISIONS.md`, `PRD.md` and `TECH.md` first. This file is the source for `packages/db/prisma/schema.prisma`. Change this file first, then the schema, then the migration.

## 1. Conventions

| Topic | Rule |
|---|---|
| Database | PostgreSQL 17 with the `pg_trgm` extension |
| Table names | Plural, snake_case (`product_variants`) |
| Column names | snake_case (`business_id`) |
| Prisma models | Singular, PascalCase model, camelCase fields, mapped with `@@map` and `@map` |
| Primary key | `id uuid`, UUID v7, `@default(uuid(7))` in Prisma |
| Foreign keys | `<table_singular>_id` (`product_id`) |
| Timestamps | `timestamptz` in UTC. Every table has `created_at` (default `now()`) and `updated_at` (`@updatedAt`). Shown in Europe/Skopje |
| Money | `integer` in whole денари (MKD). No floats |
| Enums | Postgres enums through Prisma enums, lowercase snake_case values |
| Booleans | `is_` or verb prefix only when it reads naturally (`needs_human`) |
| Deletion | Hard delete everywhere, except `products` and `posts`, which use `archived_at` |
| Tenancy | Every tenant table has `business_id` (see section 6) |

## 2. Enums

| Enum | Values |
|---|---|
| `user_role` | `owner`, `employee` |
| `tone` | `formal` ("Вие"), `informal` ("ти") |
| `ig_account_status` | `active`, `needs_reconnect` |
| `variant_attribute` | `color`, `size` |
| `kb_rule_type` | `faq`, `never_auto` |
| `post_status` | `draft`, `scheduled`, `publishing`, `published`, `failed` |
| `comment_status` | `new`, `analyzed`, `waiting_human`, `replied`, `hidden`, `ignored` |
| `intent` | `price`, `availability`, `delivery`, `order`, `praise`, `complaint`, `spam`, `other` |
| `script` | `cyrillic`, `latin` |
| `reply_kind` | `public_reply`, `hide` |
| `reply_mode` | `manual`, `auto` |
| `send_status` | `pending`, `sent`, `failed` |
| `ai_task` | `comment_analysis`, `captions`, `order_extraction` |
| `ai_provider` | `gemini`, `groq` |
| `ai_call_status` | `ok`, `invalid_json`, `schema_error`, `timeout`, `rate_limited`, `error`, `skipped_limit` |
| `lead_status` | `new`, `contacted`, `ordered`, `lost` |
| `dm_direction` | `inbound`, `outbound` |
| `order_source` | `dm`, `order_page` |
| `order_status` | `new`, `confirmed`, `shipped`, `paid`, `cancelled` |
| `eval_source` | `pilot`, `team` |

## 3. Tables

21 tables. Every table also has `created_at timestamptz not null default now()` and `updated_at timestamptz not null`. They are not repeated below. "FK" means foreign key, "cascade" means `ON DELETE CASCADE`.

### 3.1 Business and knowledge base

**businesses**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| name | text | no | | |
| slug | text | no | | Unique. Used in the order page URL |
| tone | tone | no | `formal` | |
| automation_level | smallint | no | 1 | Check 1 to 3 |
| private_replies_enabled | boolean | no | false | |
| test_accounts | text[] | no | `{}` | Instagram usernames with the Tester role. Lowercase, without "@" |

**users**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| email | text | no | | Unique, stored lowercase |
| password_hash | text | no | | bcrypt |
| name | text | no | | |
| role | user_role | no | `employee` | |

**instagram_accounts**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade. Unique (one account per business) |
| ig_user_id | text | no | | Unique |
| username | text | no | | |
| access_token_enc | text | no | | AES-256-GCM, base64 of iv, tag and ciphertext |
| token_expires_at | timestamptz | no | | |
| token_refreshed_at | timestamptz | no | | |
| status | ig_account_status | no | `active` | |
| last_polled_at | timestamptz | yes | | |

**products**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| name | text | no | | |
| description | text | yes | | |
| price | integer | no | | Денари. Check >= 0 |
| stock | integer | no | 0 | Check >= 0 |
| aliases | text[] | no | `{}` | Cyrillic and Latin, as typed |
| aliases_normalized | text | no | `''` | Name and aliases, normalized and joined with spaces. Set by the app on every write |
| archived_at | timestamptz | yes | | Archived products are hidden and not matched |

**product_variants**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| product_id | uuid | no | | FK products, cascade |
| attribute | variant_attribute | no | | |
| value | text | no | | Cyrillic, for example "црвени" |
| aliases | text[] | no | `{}` | |
| price_delta | integer | no | 0 | Added to product price |
| stock | integer | yes | | Null means use product stock |

Unique (`product_id`, `attribute`, `value`).

**delivery_zones**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| city | text | no | | Cyrillic, for example "Куманово" |
| city_normalized | text | no | | Set by the app |
| price | integer | no | | Денари. Check >= 0 |
| delivery_time | text | no | | For example "истиот ден" |

Unique (`business_id`, `city_normalized`).

**promotions**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| product_id | uuid | yes | | FK products, cascade. Null means all products |
| title | text | no | | |
| discount_percent | smallint | yes | | Check 1 to 100 |
| discount_amount | integer | yes | | Денари |
| starts_at | timestamptz | no | | Midnight in Skopje at the start of the first day |
| ends_at | timestamptz | no | | Midnight in Skopje after the last day. Check `ends_at > starts_at` |

Check: exactly one of `discount_percent` and `discount_amount` is set.

Promotions with the same `product_id` (or both null) never overlap. The app enforces this on every write (`PRD.md` AC-S9).

**kb_rules**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| type | kb_rule_type | no | | |
| topic | text | no | | Question (faq) or topic (never_auto) |
| answer | text | yes | | Required for faq, null for never_auto |

### 3.2 Posts

**media_files**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| path | text | no | | Relative to `uploads/` |
| width | integer | no | | |
| height | integer | no | | |
| bytes | integer | no | | Check < 8 MB |

**posts**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| product_id | uuid | yes | | FK products, set null |
| caption | text | no | | |
| status | post_status | no | `draft` | |
| scheduled_at | timestamptz | yes | | |
| published_at | timestamptz | yes | | |
| ig_media_id | text | yes | | Unique |
| permalink | text | yes | | |
| error | text | yes | | Last publishing error |
| archived_at | timestamptz | yes | | |

**post_media**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| post_id | uuid | no | | FK posts, cascade |
| media_file_id | uuid | no | | FK media_files, restrict |
| position | smallint | no | | Check 0 to 9 |

Unique (`post_id`, `position`).

### 3.3 Comments and AI

**comments**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| post_id | uuid | no | | FK posts, cascade |
| ig_comment_id | text | no | | Unique |
| ig_user_id | text | no | | Instagram-scoped user ID of the author |
| username | text | yes | | Null after anonymization |
| text | text | no | | |
| ig_created_at | timestamptz | no | | |
| status | comment_status | no | `new` | |

**comment_analyses**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| comment_id | uuid | no | | FK comments, cascade. Unique |
| intent | intent | yes | | Null when the AI failed or the limit was reached |
| script | script | yes | | |
| product_id | uuid | yes | | FK products, set null |
| variant | text | yes | | |
| city | text | yes | | |
| confidence | numeric(3,2) | yes | | Check 0 to 1 |
| needs_human | boolean | no | | |
| reason | text | yes | | |
| suggested_reply | text | yes | | Macedonian Cyrillic |
| prompt_version | text | yes | | |
| ai_call_id | uuid | yes | | FK ai_calls, set null |

**replies**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| comment_id | uuid | no | | FK comments, cascade |
| kind | reply_kind | no | | |
| mode | reply_mode | no | | |
| text | text | yes | | Null for `hide` |
| sent_by_user_id | uuid | yes | | FK users, set null. Null for auto |
| status | send_status | no | `pending` | |
| ig_reply_id | text | yes | | Unique |
| error | text | yes | | |
| sent_at | timestamptz | yes | | |

**ai_calls**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | yes | | FK businesses, cascade. Null for evaluation runs |
| task | ai_task | no | | |
| provider | ai_provider | yes | | Null when skipped by the limit |
| model | text | yes | | |
| prompt_version | text | no | | |
| input_tokens | integer | yes | | |
| output_tokens | integer | yes | | |
| latency_ms | integer | yes | | |
| status | ai_call_status | no | | |
| fallback_used | boolean | no | false | |
| comment_id | uuid | yes | | FK comments, set null |
| dm_message_id | uuid | yes | | FK dm_messages, set null |

### 3.4 Sales

**leads**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| ig_scoped_user_id | text | yes | | Null when the lead came only from the order page |
| username | text | yes | | Stored lowercase without "@". Null after anonymization |
| first_comment_id | uuid | yes | | FK comments, set null |
| first_post_id | uuid | yes | | FK posts, set null |
| status | lead_status | no | `new` | |
| private_reply_sent_at | timestamptz | yes | | Ensures one private reply per tester |

Unique (`business_id`, `ig_scoped_user_id`).

**dm_messages**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| lead_id | uuid | no | | FK leads, cascade |
| ig_message_id | text | yes | | Unique. Null while an outbound message is pending |
| direction | dm_direction | no | | |
| text | text | no | | |
| status | send_status | no | `sent` | For outbound messages |
| sent_at | timestamptz | yes | | |

**orders**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| lead_id | uuid | yes | | FK leads, set null |
| post_id | uuid | yes | | FK posts, set null. Used for per-post analytics |
| source | order_source | no | | |
| status | order_status | no | `new` | Transitions enforced in code (see `PRD.md` AC-O9) |
| customer_name | text | yes | | Null after anonymization |
| phone | text | yes | | Null after anonymization |
| city | text | no | | |
| address | text | yes | | Null after anonymization |
| delivery_day | text | yes | | |
| ig_username | text | yes | | Lowercase, without "@" |
| delivery_zone_id | uuid | yes | | FK delivery_zones, set null |
| subtotal | integer | no | | Денари |
| discount | integer | no | 0 | |
| delivery_price | integer | no | | |
| total | integer | no | | Check `total = subtotal - discount + delivery_price` |
| confirmed_at | timestamptz | yes | | |
| shipped_at | timestamptz | yes | | |
| paid_at | timestamptz | yes | | |
| cancelled_at | timestamptz | yes | | |

**order_items**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| business_id | uuid | no | | FK businesses, cascade |
| order_id | uuid | no | | FK orders, cascade |
| product_id | uuid | yes | | FK products, set null |
| variant_id | uuid | yes | | FK product_variants, set null |
| product_name | text | no | | Snapshot at order time |
| variant_value | text | yes | | Snapshot |
| quantity | integer | no | | Check > 0 |
| unit_price | integer | no | | Snapshot, денари |
| line_total | integer | no | | |

### 3.5 Evaluation

Not tenant data. No `business_id`. Pilot comments are anonymized before insert.

**eval_samples**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| text | text | no | | Anonymized |
| script | script | no | | |
| source | eval_source | no | | |
| label_intent | intent | no | | Agreed label |
| label_product | text | yes | | Product name in the eval knowledge base |
| label_city | text | yes | | |
| label_needs_human | boolean | no | | |
| notes | text | yes | | Labeling disagreements |

**eval_results**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | uuid v7 | PK |
| run_id | uuid | no | | Groups one run |
| sample_id | uuid | no | | FK eval_samples, cascade |
| provider | text | no | | `gemini`, `groq` or `baseline` |
| model | text | no | | |
| prompt_version | text | no | | |
| predicted_intent | intent | yes | | |
| predicted_product | text | yes | | |
| predicted_city | text | yes | | |
| confidence | numeric(3,2) | yes | | |
| needs_human | boolean | yes | | |
| latency_ms | integer | yes | | |
| cost_usd | numeric(10,6) | yes | | |

Unique (`run_id`, `sample_id`, `provider`, `model`).

## 4. Relations

```mermaid
erDiagram
  businesses ||--o{ users : has
  businesses ||--o| instagram_accounts : connects
  businesses ||--o{ products : sells
  products ||--o{ product_variants : has
  businesses ||--o{ delivery_zones : ships_to
  businesses ||--o{ promotions : runs
  products |o--o{ promotions : discounted_by
  businesses ||--o{ kb_rules : has
  businesses ||--o{ media_files : stores
  businesses ||--o{ posts : publishes
  products |o--o{ posts : featured_in
  posts ||--o{ post_media : contains
  media_files ||--o{ post_media : used_in
  posts ||--o{ comments : receives
  comments ||--o| comment_analyses : analyzed_by
  comments ||--o{ replies : answered_by
  users |o--o{ replies : sends
  ai_calls |o--o{ comment_analyses : produced
  businesses ||--o{ leads : has
  comments |o--o{ leads : first_comment
  leads ||--o{ dm_messages : exchanges
  leads |o--o{ orders : places
  posts |o--o{ orders : attributed_to
  delivery_zones |o--o{ orders : delivered_in
  orders ||--o{ order_items : contains
  products |o--o{ order_items : ordered_as
  product_variants |o--o{ order_items : ordered_variant
  eval_samples ||--o{ eval_results : scored_in
```

## 5. Indexes

Unique constraints:

- `businesses.slug`
- `users.email`
- `instagram_accounts.business_id`, `instagram_accounts.ig_user_id`
- `product_variants (product_id, attribute, value)`
- `delivery_zones (business_id, city_normalized)`
- `posts.ig_media_id`
- `post_media (post_id, position)`
- `comments.ig_comment_id`
- `comment_analyses.comment_id`
- `replies.ig_reply_id`
- `leads (business_id, ig_scoped_user_id)`
- `dm_messages.ig_message_id`
- `eval_results (run_id, sample_id, provider, model)`

Other indexes:

| Table | Index | Why |
|---|---|---|
| products | GIN on `aliases_normalized gin_trgm_ops` | Alias matching with `pg_trgm` (a trigram index cannot go on `text[]` directly) |
| products | (`business_id`, `archived_at`) | Active product lists |
| posts | (`business_id`, `status`, `scheduled_at`) | Scheduling and lists |
| posts | (`business_id`, `published_at`) | Polling posts from the last 30 days |
| comments | (`business_id`, `status`, `ig_created_at`) | Inbox |
| comments | (`post_id`) | Per-post analytics |
| leads | (`business_id`, `username`) | Order page matching |
| orders | (`business_id`, `status`, `created_at`) | Order lists |
| orders | (`business_id`, `post_id`) | Per-post analytics |
| ai_calls | (`business_id`, `created_at`) | Daily limit and retention |
| every tenant table | (`business_id`) | Tenant filter, where not covered above |

The trigram index is created in the Prisma schema with `@@index([aliasesNormalized(ops: raw("gin_trgm_ops"))], type: Gin)` and the `pg_trgm` extension is enabled with `postgresqlExtensions`. If that is not supported by the installed Prisma version, it goes into the migration SQL by hand.

## 6. Multi-tenancy

- Every tenant table has `business_id not null`. Evaluation tables are the only exception. `ai_calls.business_id` is null only for evaluation runs.
- Every query on a tenant table filters by `business_id`. No exceptions in dashboard and API code.
- Login and registration run before the business is known. Login finds the user by `email`. Registration only checks whether a `slug` or `email` is already used, because both are unique in the whole installation.
- The web app takes `business_id` from the session, never from the request body or URL.
- Data access goes through functions in `packages/db` that take `businessId` as their first argument.
- The public order page finds the business by `slug`, then scopes every query to that `business_id`.
- The worker loops over businesses and scopes each job to one `business_id` carried in the job payload.
- Child rows copy `business_id` from their parent. A row must never point to a parent in another business. Tests check this for orders, leads and comments.

## 7. Migrations (Prisma)

- Order of work: update `DB.md`, then `schema.prisma`, then `pnpm prisma migrate dev --name <short_description>`.
- Schema changes need team approval first (see `AGENTS.md`).
- One migration per logical change. Names are short snake_case (`add_lead_username`).
- A migration that is already pushed to `dev` is never edited or deleted. Fix it with a new migration.
- `prisma db push` is not used.
- Raw SQL in a migration (trigram index, check constraints) is allowed and must be commented.
- Migrations run with `prisma migrate deploy` in Docker and CI.

## 8. Seed data

`pnpm db:seed` is idempotent: it uses fixed UUIDs and upserts, so it can run many times. A row added by hand that takes the place of a demo row (the same user email, city, variant or promotion period) is removed. Other rows added by hand stay. Demo comments get their first status back, and replies sent to them from the inbox are removed.

- Business "Цвеќарница Демо" (slug `demo`), tone `formal`, automation level 1, private replies on, one test account username.
- Owner `owner@demo.local` with password from `SEED_OWNER_PASSWORD`, and one employee.
- 8 products with Cyrillic and Latin aliases (for example "букет, buket, рози, ruzi") and color and size variants. No "жолти" variant, for the missing-variant demo.
- A connected Instagram account that does not exist (`cvekarnica_demo`), so replies work with the mocked Instagram. It is added only when `TOKEN_ENCRYPTION_KEY` is set, and it never replaces another connected account.
- 5 delivery zones: Скопје, Куманово, Тетово, Битола, Охрид.
- 1 active promotion.
- 2 kb_rules of type `faq`, 2 of type `never_auto` (рекламации, враќање).
- 3 published posts with fake `ig_media_id` values.
- 20 comments, about half Cyrillic and half Latin, with analyses, and a sent reply for the ones that are replied to or hidden.
- 5 leads and 4 orders in different statuses with both sources.

No real person's data is in the seed.

## 9. Retention and deletion

Weekly job `cleanup-retention` (see `TECH.md`):

| Data | Kept |
|---|---|
| comments (with analyses and replies), leads, dm_messages, orders (with items) | 12 months from `created_at` |
| ai_calls | 90 days |
| eval tables | Until the end of the project |
| businesses, users, knowledge base, posts, media | Until deleted by the owner |

Buyer deletion on request (by Instagram username or user ID, inside one business):
- Delete their comments, leads and dm_messages.
- Orders are anonymized, not deleted: `customer_name`, `phone`, `address` and `ig_username` set to null, `lead_id` set to null. Totals stay for analytics.

Deleting a business deletes all its rows by cascade and its files in `uploads/`.

## 10. Open questions

- Whether `delivery_day` should become a date once the order flow is tested with real buyers. It is free text for now.
