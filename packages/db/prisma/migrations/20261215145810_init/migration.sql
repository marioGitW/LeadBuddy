-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('owner', 'employee');

-- CreateEnum
CREATE TYPE "tone" AS ENUM ('formal', 'informal');

-- CreateEnum
CREATE TYPE "ig_account_status" AS ENUM ('active', 'needs_reconnect');

-- CreateEnum
CREATE TYPE "variant_attribute" AS ENUM ('color', 'size');

-- CreateEnum
CREATE TYPE "kb_rule_type" AS ENUM ('faq', 'never_auto');

-- CreateEnum
CREATE TYPE "post_status" AS ENUM ('draft', 'scheduled', 'publishing', 'published', 'failed');

-- CreateEnum
CREATE TYPE "comment_status" AS ENUM ('new', 'analyzed', 'waiting_human', 'replied', 'hidden', 'ignored');

-- CreateEnum
CREATE TYPE "intent" AS ENUM ('price', 'availability', 'delivery', 'order', 'praise', 'complaint', 'spam', 'other');

-- CreateEnum
CREATE TYPE "script" AS ENUM ('cyrillic', 'latin');

-- CreateEnum
CREATE TYPE "reply_kind" AS ENUM ('public_reply', 'hide');

-- CreateEnum
CREATE TYPE "reply_mode" AS ENUM ('manual', 'auto');

-- CreateEnum
CREATE TYPE "send_status" AS ENUM ('pending', 'sent', 'failed');

-- CreateEnum
CREATE TYPE "ai_task" AS ENUM ('comment_analysis', 'captions', 'order_extraction');

-- CreateEnum
CREATE TYPE "ai_provider" AS ENUM ('gemini', 'groq');

-- CreateEnum
CREATE TYPE "ai_call_status" AS ENUM ('ok', 'invalid_json', 'schema_error', 'timeout', 'rate_limited', 'error', 'skipped_limit');

-- CreateEnum
CREATE TYPE "lead_status" AS ENUM ('new', 'contacted', 'ordered', 'lost');

-- CreateEnum
CREATE TYPE "dm_direction" AS ENUM ('inbound', 'outbound');

-- CreateEnum
CREATE TYPE "order_source" AS ENUM ('dm', 'order_page');

-- CreateEnum
CREATE TYPE "order_status" AS ENUM ('new', 'confirmed', 'shipped', 'paid', 'cancelled');

-- CreateEnum
CREATE TYPE "eval_source" AS ENUM ('pilot', 'team');

-- CreateTable
CREATE TABLE "businesses" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "tone" "tone" NOT NULL DEFAULT 'formal',
    "automation_level" SMALLINT NOT NULL DEFAULT 1,
    "private_replies_enabled" BOOLEAN NOT NULL DEFAULT false,
    "test_accounts" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "businesses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "user_role" NOT NULL DEFAULT 'employee',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "instagram_accounts" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "ig_user_id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "access_token_enc" TEXT NOT NULL,
    "token_expires_at" TIMESTAMPTZ(6) NOT NULL,
    "token_refreshed_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "ig_account_status" NOT NULL DEFAULT 'active',
    "last_polled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "instagram_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" INTEGER NOT NULL,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "aliases_normalized" TEXT NOT NULL DEFAULT '',
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_variants" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "attribute" "variant_attribute" NOT NULL,
    "value" TEXT NOT NULL,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "price_delta" INTEGER NOT NULL DEFAULT 0,
    "stock" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_zones" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "city" TEXT NOT NULL,
    "city_normalized" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "delivery_time" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "delivery_zones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotions" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "product_id" UUID,
    "title" TEXT NOT NULL,
    "discount_percent" SMALLINT,
    "discount_amount" INTEGER,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "promotions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kb_rules" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "type" "kb_rule_type" NOT NULL,
    "topic" TEXT NOT NULL,
    "answer" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kb_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_files" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "path" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "media_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "posts" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "product_id" UUID,
    "caption" TEXT NOT NULL,
    "status" "post_status" NOT NULL DEFAULT 'draft',
    "scheduled_at" TIMESTAMPTZ(6),
    "published_at" TIMESTAMPTZ(6),
    "ig_media_id" TEXT,
    "permalink" TEXT,
    "error" TEXT,
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "post_media" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "media_file_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "post_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comments" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "ig_comment_id" TEXT NOT NULL,
    "ig_user_id" TEXT NOT NULL,
    "username" TEXT,
    "text" TEXT NOT NULL,
    "ig_created_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "comment_status" NOT NULL DEFAULT 'new',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comment_analyses" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "comment_id" UUID NOT NULL,
    "intent" "intent",
    "script" "script",
    "product_id" UUID,
    "variant" TEXT,
    "city" TEXT,
    "confidence" DECIMAL(3,2),
    "needs_human" BOOLEAN NOT NULL,
    "reason" TEXT,
    "suggested_reply" TEXT,
    "prompt_version" TEXT,
    "ai_call_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "comment_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "replies" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "comment_id" UUID NOT NULL,
    "kind" "reply_kind" NOT NULL,
    "mode" "reply_mode" NOT NULL,
    "text" TEXT,
    "sent_by_user_id" UUID,
    "status" "send_status" NOT NULL DEFAULT 'pending',
    "ig_reply_id" TEXT,
    "error" TEXT,
    "sent_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "replies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_calls" (
    "id" UUID NOT NULL,
    "business_id" UUID,
    "task" "ai_task" NOT NULL,
    "provider" "ai_provider",
    "model" TEXT,
    "prompt_version" TEXT NOT NULL,
    "input_tokens" INTEGER,
    "output_tokens" INTEGER,
    "latency_ms" INTEGER,
    "status" "ai_call_status" NOT NULL,
    "fallback_used" BOOLEAN NOT NULL DEFAULT false,
    "comment_id" UUID,
    "dm_message_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_calls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leads" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "ig_scoped_user_id" TEXT,
    "username" TEXT,
    "first_comment_id" UUID,
    "first_post_id" UUID,
    "status" "lead_status" NOT NULL DEFAULT 'new',
    "private_reply_sent_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dm_messages" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "ig_message_id" TEXT,
    "direction" "dm_direction" NOT NULL,
    "text" TEXT NOT NULL,
    "status" "send_status" NOT NULL DEFAULT 'sent',
    "sent_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "dm_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "lead_id" UUID,
    "post_id" UUID,
    "source" "order_source" NOT NULL,
    "status" "order_status" NOT NULL DEFAULT 'new',
    "customer_name" TEXT,
    "phone" TEXT,
    "city" TEXT NOT NULL,
    "address" TEXT,
    "delivery_day" TEXT,
    "ig_username" TEXT,
    "delivery_zone_id" UUID,
    "subtotal" INTEGER NOT NULL,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "delivery_price" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "confirmed_at" TIMESTAMPTZ(6),
    "shipped_at" TIMESTAMPTZ(6),
    "paid_at" TIMESTAMPTZ(6),
    "cancelled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "product_id" UUID,
    "variant_id" UUID,
    "product_name" TEXT NOT NULL,
    "variant_value" TEXT,
    "quantity" INTEGER NOT NULL,
    "unit_price" INTEGER NOT NULL,
    "line_total" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eval_samples" (
    "id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "script" "script" NOT NULL,
    "source" "eval_source" NOT NULL,
    "label_intent" "intent" NOT NULL,
    "label_product" TEXT,
    "label_city" TEXT,
    "label_needs_human" BOOLEAN NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "eval_samples_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eval_results" (
    "id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "sample_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "prompt_version" TEXT NOT NULL,
    "predicted_intent" "intent",
    "predicted_product" TEXT,
    "predicted_city" TEXT,
    "confidence" DECIMAL(3,2),
    "needs_human" BOOLEAN,
    "latency_ms" INTEGER,
    "cost_usd" DECIMAL(10,6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "eval_results_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "businesses_slug_key" ON "businesses"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_business_id_idx" ON "users"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "instagram_accounts_business_id_key" ON "instagram_accounts"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "instagram_accounts_ig_user_id_key" ON "instagram_accounts"("ig_user_id");

-- CreateIndex
CREATE INDEX "products_business_id_archived_at_idx" ON "products"("business_id", "archived_at");

-- CreateIndex
CREATE INDEX "products_aliases_normalized_idx" ON "products" USING GIN ("aliases_normalized" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "product_variants_business_id_idx" ON "product_variants"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_variants_product_id_attribute_value_key" ON "product_variants"("product_id", "attribute", "value");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_zones_business_id_city_normalized_key" ON "delivery_zones"("business_id", "city_normalized");

-- CreateIndex
CREATE INDEX "promotions_business_id_idx" ON "promotions"("business_id");

-- CreateIndex
CREATE INDEX "kb_rules_business_id_idx" ON "kb_rules"("business_id");

-- CreateIndex
CREATE INDEX "media_files_business_id_idx" ON "media_files"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "posts_ig_media_id_key" ON "posts"("ig_media_id");

-- CreateIndex
CREATE INDEX "posts_business_id_status_scheduled_at_idx" ON "posts"("business_id", "status", "scheduled_at");

-- CreateIndex
CREATE INDEX "posts_business_id_published_at_idx" ON "posts"("business_id", "published_at");

-- CreateIndex
CREATE INDEX "post_media_business_id_idx" ON "post_media"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "post_media_post_id_position_key" ON "post_media"("post_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "comments_ig_comment_id_key" ON "comments"("ig_comment_id");

-- CreateIndex
CREATE INDEX "comments_business_id_status_ig_created_at_idx" ON "comments"("business_id", "status", "ig_created_at");

-- CreateIndex
CREATE INDEX "comments_post_id_idx" ON "comments"("post_id");

-- CreateIndex
CREATE UNIQUE INDEX "comment_analyses_comment_id_key" ON "comment_analyses"("comment_id");

-- CreateIndex
CREATE INDEX "comment_analyses_business_id_idx" ON "comment_analyses"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "replies_ig_reply_id_key" ON "replies"("ig_reply_id");

-- CreateIndex
CREATE INDEX "replies_business_id_idx" ON "replies"("business_id");

-- CreateIndex
CREATE INDEX "ai_calls_business_id_created_at_idx" ON "ai_calls"("business_id", "created_at");

-- CreateIndex
CREATE INDEX "leads_business_id_username_idx" ON "leads"("business_id", "username");

-- CreateIndex
CREATE UNIQUE INDEX "leads_business_id_ig_scoped_user_id_key" ON "leads"("business_id", "ig_scoped_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "dm_messages_ig_message_id_key" ON "dm_messages"("ig_message_id");

-- CreateIndex
CREATE INDEX "dm_messages_business_id_idx" ON "dm_messages"("business_id");

-- CreateIndex
CREATE INDEX "orders_business_id_status_created_at_idx" ON "orders"("business_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "orders_business_id_post_id_idx" ON "orders"("business_id", "post_id");

-- CreateIndex
CREATE INDEX "order_items_business_id_idx" ON "order_items"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "eval_results_run_id_sample_id_provider_model_key" ON "eval_results"("run_id", "sample_id", "provider", "model");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instagram_accounts" ADD CONSTRAINT "instagram_accounts_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_zones" ADD CONSTRAINT "delivery_zones_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kb_rules" ADD CONSTRAINT "kb_rules_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_media" ADD CONSTRAINT "post_media_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_media" ADD CONSTRAINT "post_media_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_media" ADD CONSTRAINT "post_media_media_file_id_fkey" FOREIGN KEY ("media_file_id") REFERENCES "media_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment_analyses" ADD CONSTRAINT "comment_analyses_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment_analyses" ADD CONSTRAINT "comment_analyses_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment_analyses" ADD CONSTRAINT "comment_analyses_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment_analyses" ADD CONSTRAINT "comment_analyses_ai_call_id_fkey" FOREIGN KEY ("ai_call_id") REFERENCES "ai_calls"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "replies" ADD CONSTRAINT "replies_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "replies" ADD CONSTRAINT "replies_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "replies" ADD CONSTRAINT "replies_sent_by_user_id_fkey" FOREIGN KEY ("sent_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_calls" ADD CONSTRAINT "ai_calls_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_calls" ADD CONSTRAINT "ai_calls_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "comments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_calls" ADD CONSTRAINT "ai_calls_dm_message_id_fkey" FOREIGN KEY ("dm_message_id") REFERENCES "dm_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_first_comment_id_fkey" FOREIGN KEY ("first_comment_id") REFERENCES "comments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_first_post_id_fkey" FOREIGN KEY ("first_post_id") REFERENCES "posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dm_messages" ADD CONSTRAINT "dm_messages_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dm_messages" ADD CONSTRAINT "dm_messages_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_delivery_zone_id_fkey" FOREIGN KEY ("delivery_zone_id") REFERENCES "delivery_zones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eval_results" ADD CONSTRAINT "eval_results_sample_id_fkey" FOREIGN KEY ("sample_id") REFERENCES "eval_samples"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Check constraints from docs/DB.md, written by hand (Prisma has no syntax for them)
-- ---------------------------------------------------------------------------

-- businesses: automation level 1 to 3
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_automation_level_check" CHECK ("automation_level" BETWEEN 1 AND 3);

-- users: email is stored lowercase
ALTER TABLE "users" ADD CONSTRAINT "users_email_lowercase_check" CHECK ("email" = lower("email"));

-- products: price and stock not negative
ALTER TABLE "products" ADD CONSTRAINT "products_price_check" CHECK ("price" >= 0);
ALTER TABLE "products" ADD CONSTRAINT "products_stock_check" CHECK ("stock" >= 0);

-- delivery_zones: price not negative
ALTER TABLE "delivery_zones" ADD CONSTRAINT "delivery_zones_price_check" CHECK ("price" >= 0);

-- promotions: percent 1 to 100, end after start, exactly one discount kind
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_discount_percent_check" CHECK ("discount_percent" BETWEEN 1 AND 100);
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_dates_check" CHECK ("ends_at" > "starts_at");
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_one_discount_check" CHECK (("discount_percent" IS NULL) <> ("discount_amount" IS NULL));

-- kb_rules: faq needs an answer, never_auto has none
ALTER TABLE "kb_rules" ADD CONSTRAINT "kb_rules_answer_check" CHECK (("type" = 'faq' AND "answer" IS NOT NULL) OR ("type" = 'never_auto' AND "answer" IS NULL));

-- media_files: under 8 MB
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_bytes_check" CHECK ("bytes" < 8388608);

-- post_media: carousel position 0 to 9
ALTER TABLE "post_media" ADD CONSTRAINT "post_media_position_check" CHECK ("position" BETWEEN 0 AND 9);

-- comment_analyses: confidence 0 to 1
ALTER TABLE "comment_analyses" ADD CONSTRAINT "comment_analyses_confidence_check" CHECK ("confidence" BETWEEN 0 AND 1);

-- orders: total = subtotal - discount + delivery_price
ALTER TABLE "orders" ADD CONSTRAINT "orders_total_check" CHECK ("total" = "subtotal" - "discount" + "delivery_price");

-- order_items: quantity above 0
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_quantity_check" CHECK ("quantity" > 0);
