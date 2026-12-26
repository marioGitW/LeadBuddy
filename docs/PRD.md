# LeadBuddy - Product Requirements (PRD)

What we build and why. Read `DECISIONS.md` first. If this file contradicts it, it wins.

Older names "CommentCart" and "Нарачко" mean LeadBuddy.

## 1. Problem

Small businesses in North Macedonia sell through Instagram. Buyers ask about price, delivery and availability in comments, often in Latin script ("kolku cini buketot do Kumanovo?"). Owners reply by hand and late, and buyers are lost. Owners also do not know which posts bring orders.

## 2. Goals

- G1: Every buying question in a comment gets a correct, grounded reply suggestion in Macedonian Cyrillic within one polling cycle (2 minutes) plus AI time.
- G2: Interested buyers are recorded as leads and guided to an order.
- G3: Every order is linked to the post it came from.
- G4: The team measures AI quality on a labeled benchmark and picks models and the auto-reply threshold from data.
- G5: A working live demo at 0 EUR.

## 3. Non-goals

- AI-generated images or video
- Platforms other than Instagram
- Online payment (cash on delivery only)
- Mobile app
- Meta Advanced Access, Business Verification or App Review for the MVP
- A startup-grade product. This is a one-semester university project for 4 students. Prefer the simplest solution that works.

## 4. Users and roles

| Role | Who | Access |
|---|---|---|
| Owner | Business owner | Everything for their business: knowledge base, settings, automation level, Instagram connection, users, posts, comments, orders, analytics |
| Employee | Staff of the business | Approves and edits replies, manages leads and orders, creates and schedules posts. Sees the knowledge base but cannot change it. Cannot change settings, automation level, the Instagram connection or users |
| Buyer | Instagram user | Never logs in. Uses only Instagram (comments, DMs if tester) and the public order page |

- One installation supports many businesses. Every business has its own data, separated by `business_id`.
- Each user belongs to exactly one business and has one role in it. A person who works for two businesses uses two accounts.
- The evaluation benchmark is run by the team through a script, not by a user role.

## 5. Features per module

Each module has user stories and testable acceptance criteria (AC).

### 5.1 Setup

User stories:
- As an owner, I register, log in and connect my Instagram professional account, so LeadBuddy can publish and read comments.
- As an owner, I fill the knowledge base, so the AI answers only from my data.
- As an owner, I set the business name, tone, automation level, private message on or off and the list of test accounts.
- As an owner, I add the people who work with me and choose their role.
- As a user, I change my own password.

AC:
- AC-S1: Login uses email and password (Auth.js, bcrypt). Wrong password shows an error and does not log in.
- AC-S2: Instagram connection uses Business Login for Instagram. After success the account username is shown and the token is stored encrypted.
- AC-S3: Products have name, description, price, stock, variants (color, size) and aliases. Aliases accept Cyrillic and Latin values ("букет, buket, рози, ruzi").
- AC-S4: Delivery zones have city, price and delivery time. Promotions have start and end dates and are active only inside that range. Both are whole days in Europe/Skopje, and the last day is included.
- AC-S5: FAQ entries and `never_auto` topics can be added. A comment on a `never_auto` topic always goes to a human.
- AC-S6: Default automation level for a new business is 1.
- AC-S7: An employee cannot open or save settings, automation level, Instagram connection or users (server returns 403).
- AC-S8: An employee sees the knowledge base (products, delivery zones, promotions, FAQ and `never_auto` topics) but cannot change it (server returns 403).
- AC-S9: Two promotions for the same product, or two for all products, never run on the same day. When a new promotion overlaps another, the form names it and asks the owner whether to switch to the new one. After the owner confirms, a promotion that starts earlier ends the day before the new one, and any other is deleted. A promotion for one product wins over one for all products.
- AC-S10: Saved settings apply from the next comment. Test accounts are saved in lowercase without "@". The order page address (`slug`) cannot be changed in settings, so the link in bio keeps working.
- AC-S11: An owner adds, changes and deletes the users of their business, gives them the role owner or employee, and types their first password (at least 8 characters). A business can have several owners. Nobody can demote or delete themselves, so every business always has an owner. A changed role or a deleted user takes effect at once.
- AC-S12: Every user can change their own password by entering the current one. An owner can set a new password for other users.
- AC-S13: Anyone can register a business with its name, the order page address (`slug`), their own name, email and password. They become its owner and are logged in. The form suggests the address from the business name ("Цвеќарница Роза" gives `cvekarnica-roza`) and the owner can change it before saving. An address or email that is already used is refused. One visitor gets 10 tries in an hour.

### 5.2 Posts

User stories:
- As a user, I pick a product, upload my photos, crop them and get three caption suggestions, so I can publish quickly.
- As a user, I schedule a post, so it is published without me.

AC:
- AC-P1: Upload accepts 1 to 10 images. More than 10 is rejected.
- AC-P2: Crop is 4:5 or 1:1 in the browser.
- AC-P3: The server output is sRGB JPEG, EXIF rotation applied, max 1440 px wide, under 8 MB, with all metadata (including GPS) removed.
- AC-P4: The AI returns exactly three caption suggestions built from product data (price, active promotion, delivery). No price or promotion appears that is not in the knowledge base.
- AC-P5: A post is published only after a user approves the caption.
- AC-P6: At the scheduled time the worker creates the media container, waits for `FINISHED`, publishes and stores `ig_media_id`. On failure the post status is `failed` with the error message shown.
- AC-P7: Carousels publish all images in the chosen order.

### 5.3 Comments

User stories:
- As a user, I see new comments with intent, product, city and a suggested reply, so I can answer fast.
- As an owner, I choose how much is automatic.

AC:
- AC-C1: New comments on posts from the last 30 days appear within 2 minutes plus AI time. Each comment is stored once (unique `ig_comment_id`).
- AC-C2: Cyrillic and Latin comments with the same meaning match the same product through aliases.
- AC-C3: The AI response matches the schema in `TECH.md`. An invalid response gets one retry, then the comment goes to a human.
- AC-C4: AI replies are always in Macedonian Cyrillic, in the tone from settings ("Вие" or "ти"). A reply that a user edits or writes may contain Latin letters, for example the size "XL" or a brand name.
- AC-C5: If the asked product, variant or city is not in the knowledge base, `needs_human` is true and no reply is sent automatically.
- AC-C6: Level 1: nothing is sent without approval.
- AC-C7: Level 2: praise is replied to and spam is hidden automatically only at confidence 0.85 or higher. Everything else waits.
- AC-C8: Level 3: any intent at confidence 0.85 or higher is replied to automatically.
- AC-C9: `complaint`, `never_auto` topics and `needs_human` always wait for a human at every level.
- AC-C10: A user can approve, edit and send, hide, or ignore each suggestion.
- AC-C11: When the daily AI call limit of the business is reached, new comments are stored and wait for a human with reason "AI limit".
- AC-C12: The inbox has the tabs waiting, replied, hidden and ignored, and new comments appear without reloading the page. A comment gets one reply or is hidden once, also when two users click at the same time. It waits until Instagram accepts the reply. If sending fails, the user sees it and can try again with the same text. An ignored comment can still be answered later.

Intents: `price`, `availability`, `delivery`, `order`, `praise`, `complaint`, `spam`, `other`.

### 5.4 Leads and orders

User stories:
- As a user, I see every interested buyer as a lead, so nobody is forgotten.
- As a buyer, I order through the link in bio without logging in.
- As a tester buyer, I order by replying to a private message.

AC:
- AC-O1: A comment with intent `price`, `availability`, `delivery` or `order` creates a lead. There is at most one lead per Instagram user per business. The lead stores the Instagram username. A buyer who ordered first and comments later keeps the same lead.
- AC-O2: Test accounts (Instagram Tester role) get exactly one private reply: "За нарачка пратете ни адреса, телефон и ден". Only if private messages are on in settings.
- AC-O3: When a tester replies, the AI extracts address, phone and day. An order with `source = dm` is created. Missing fields go to a human.
- AC-O4: Non-tester buyers get a public reply that points to the link in bio. No DM is sent to them.
- AC-O5: The public order page has product, variant, quantity, name, phone, city, address and Instagram username. It works without login. One order can have several products. A product that is out of stock cannot be ordered. An order does not change the stock, the owner updates it by hand.
- AC-O6: Price, active promotion and delivery price are calculated on the server from the knowledge base. The buyer cannot change them. A promotion with a fixed amount is taken off each piece, the same as in AI replies. Delivery is paid once and is not discounted.
- AC-O7: The order (`source = order_page`) is linked to the lead with the same username in that business. If none exists, a new lead is created. A user can merge two leads by hand, by typing the username of the other one. The lead that comes from a comment stays and gets the orders and messages of both. Two leads that both come from comments are different Instagram users and cannot be merged.
- AC-O8: Every order stores `post_id` (from the lead's first comment, or null if unknown).
- AC-O9: Status order is strict: `new`, `confirmed`, `shipped`, `paid`. `cancelled` is allowed from any status before `paid`. Any other change is rejected.
- AC-O10: Private messages say that an automated assistant replies and that a human can take over.
- AC-O11: The leads list has the tabs new, contacted, ordered and lost. A user can change the status by hand, but a lead with an order that is not cancelled stays ordered.

### 5.5 Analytics

User stories:
- As an owner, I see which posts bring orders and revenue.

AC:
- AC-A1: Per post: comments, leads, orders and revenue (sum of non-cancelled orders).
- AC-A2: Numbers match a manual count on the seed data.
- AC-A3: Caption suggestions use the 3 best posts by orders as examples when there are any.

Analytics and AI suggestions from the best posts are the first module to cut if time runs out (see section 6).

### 5.6 Evaluation (research part)

A separate script, not a user feature.

AC:
- AC-E1: Dataset of about 300 hand-labeled comments, about half Cyrillic and half Latin. Two members label each comment independently and resolve disagreements.
- AC-E2: Pilot business comments are anonymized (names, usernames, phones, addresses removed) before they are stored or sent to any AI provider.
- AC-E3: The script runs 2 or 3 models through the same AI module and a rule-based baseline.
- AC-E4: Output: accuracy, precision, recall and F1 per intent, the same split by script, product and city accuracy, share of `needs_human`, latency and cost per 1,000 comments, and the prompt version.
- AC-E5: A full run finishes in minutes and can be repeated after every prompt change.

## 6. MVP and later

MVP, in priority order:

1. Setup and knowledge base
2. Comments with AI analysis and automation levels
3. Leads, public order page and orders
4. Posts with scheduled publishing
5. DM flow for testers
6. Evaluation benchmark
7. Analytics and AI suggestions from the best posts (cut first)

If time runs out, cut analytics first. A smaller benchmark (100 comments, 2 models) is the next fallback.

Later (prepared in code, off by default):

| Feature | Flag | Needs |
|---|---|---|
| Webhooks instead of polling | `FEATURE_WEBHOOKS` | Advanced Access, Business Verification, App Review |
| DMs to all buyers | `FEATURE_PUBLIC_DM` | Advanced Access, Business Verification, App Review |

## 7. Instagram Standard Access limits

| Need | Standard Access | How LeadBuddy works around it |
|---|---|---|
| Publishing and scheduling | Yes | Worker publishes at the scheduled time |
| Reading comments | Yes, no webhooks | Polling every 2 minutes |
| Public reply, hide, delete | Yes | Used directly |
| Private reply and DM | Only to app testers | Testers get the DM flow. Everyone else uses the public order page (link in bio) |

The public URL comes from a free Cloudflare quick tunnel. It changes on restart, so it is read from config and the link in bio is updated by hand before the demo.

## 8. Demo scenario

Live, with a real Instagram test profile and the seed business (florist).

1. Log in as owner. Show the knowledge base with Cyrillic and Latin aliases.
2. Create a post with 2 photos, crop, pick one of three captions, publish.
3. A tester comments in Latin script ("kolku cini buketot so crveni ruzi do kumanovo?").
4. Within about 2 minutes the comment appears with intent, product, city and a Cyrillic reply suggestion. Approve it.
5. The tester gets the private reply, answers with address, phone and day. The order appears with `source = dm`.
6. A second account (non-tester) asks a question and gets a public reply pointing to the link in bio. Order through the public order page. The order appears linked to the lead.
7. A comment about a missing variant ("жолти рози") goes to a human.
8. A complaint goes to a human even at level 3.
9. Show analytics per post and the evaluation results table.

No real buyer data is used in the demo.

## 9. Success metrics

- Evaluation: intent accuracy and F1 per intent on the benchmark, reported separately for Cyrillic and Latin, compared to the baseline.
- Auto-reply safety: at confidence 0.85 or higher, the chosen model's intent accuracy on the benchmark. If it is too low, the threshold is raised.
- Product and city detection accuracy on the benchmark.
- End to end: the demo scenario runs without manual fixes.
- Cost: 0 EUR for the demo.

## 10. Timeline

No fixed date. The plan follows weeks 1 to 10 from the start of work:

- Weeks 1 to 3: setup, schema, knowledge base, collecting and labeling comments
- Weeks 4 to 6: AI module, comments, first evaluation run
- Weeks 7 and 8: orders, DM flow, posts, analytics
- Weeks 9 and 10: final evaluation run, demo preparation, report

## 11. Privacy

- No real buyer data is sent to the Gemini free tier, because Google may use free-tier data to improve its products.
- Pilot business comments are anonymized before evaluation.
- Contact data is stored only if the buyer sends it.
- A privacy policy page and a way to delete a buyer's data exist (North Macedonian Law on Personal Data Protection).
- Buyer data is kept 12 months (see `DB.md`).

## 12. Out of scope

AI image and video generation, TikTok and other platforms, online payment, mobile app, local AI models, text-to-speech, speech-to-text, video generation.

## 13. Open questions

- Exact demo date, once the mentor sets it.
- Exact daily AI call limit per business (default 500 in config until measured).
- Final threshold for automatic replies after the evaluation (starts at 0.85).
- DECISIONS.md has no D15. Confirm this is intentional.
