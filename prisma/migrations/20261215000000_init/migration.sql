-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "customer_status" AS ENUM ('ACTIVE', 'DEACTIVATED');

-- CreateEnum
CREATE TYPE "staff_status" AS ENUM ('ACTIVE', 'DEACTIVATED');

-- CreateEnum
CREATE TYPE "actor_kind" AS ENUM ('CUSTOMER', 'STAFF', 'AI_AGENT', 'SYSTEM');

-- CreateEnum
CREATE TYPE "staff_kind" AS ENUM ('HUMAN', 'AI_AGENT', 'OUTBOX');

-- CreateEnum
CREATE TYPE "product_status" AS ENUM ('DRAFT', 'PUBLISHED', 'UNPUBLISHED');

-- CreateEnum
CREATE TYPE "checkout_purpose" AS ENUM ('PURCHASE', 'EXCHANGE');

-- CreateEnum
CREATE TYPE "checkout_status" AS ENUM ('OPEN', 'CONFIRMED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "payment_method" AS ENUM ('UPI', 'CARD', 'NET_BANKING');

-- CreateEnum
CREATE TYPE "simulated_outcome" AS ENUM ('SUCCESS', 'FAILURE');

-- CreateEnum
CREATE TYPE "order_status" AS ENUM ('PLACED', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "job_state" AS ENUM ('ASSIGNED', 'READY');

-- CreateEnum
CREATE TYPE "return_remedy" AS ENUM ('REFUND', 'EXCHANGE');

-- CreateEnum
CREATE TYPE "return_status" AS ENUM ('REQUESTED', 'PICKED_UP', 'RECEIVED', 'ACCEPTED', 'REJECTED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "refund_status" AS ENUM ('REQUESTED', 'PENDING_REVIEW', 'PROCESSING', 'COMPLETED', 'DECLINED');

-- CreateEnum
CREATE TYPE "ticket_category" AS ENUM ('GENERAL', 'PRODUCT', 'DELIVERY', 'RETURN', 'PAYMENT', 'SAFETY', 'LEGAL');

-- CreateEnum
CREATE TYPE "ticket_priority" AS ENUM ('NORMAL', 'HIGH');

-- CreateEnum
CREATE TYPE "ticket_status" AS ENUM ('QUEUED', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "ticket_entry_kind" AS ENUM ('MESSAGE', 'INTERNAL_NOTE', 'STATUS_CHANGE');

-- CreateEnum
CREATE TYPE "content_type" AS ENUM ('BANNER', 'FEATURED_COLLECTION', 'ARTICLE', 'LOOKBOOK');

-- CreateEnum
CREATE TYPE "tier" AS ENUM ('SILVER', 'GOLD', 'PLATINUM');

-- CreateEnum
CREATE TYPE "audience" AS ENUM ('EVERYONE', 'SIGNED_IN', 'MEMBERS');

-- CreateEnum
CREATE TYPE "offer_type" AS ENUM ('FIXED', 'PERCENT');

-- CreateEnum
CREATE TYPE "points_kind" AS ENUM ('EARN', 'REDEEM', 'RESTORE', 'REVERSE', 'ADJUST', 'EXPIRE');

-- CreateEnum
CREATE TYPE "ai_bucket" AS ENUM ('SHARED', 'TRY_ON');

-- CreateEnum
CREATE TYPE "ai_usage_status" AS ENUM ('RESERVED', 'SETTLED', 'RELEASED');

-- CreateEnum
CREATE TYPE "chat_feature" AS ENUM ('SUPPORT', 'STYLIST');

-- CreateEnum
CREATE TYPE "chat_role" AS ENUM ('CUSTOMER', 'ASSISTANT', 'TOOL');

-- CreateEnum
CREATE TYPE "funnel_step" AS ENUM ('PRODUCT_VIEW', 'CART', 'CHECKOUT', 'CONFIRMATION', 'STYLIST', 'TRY_ON');

-- CreateTable
CREATE TABLE "customer" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "birth_date" DATE NOT NULL,
    "status" "customer_status" NOT NULL DEFAULT 'ACTIVE',
    "deactivated_at" TIMESTAMPTZ(3),
    "erase_after" DATE,
    "cart_version" BIGINT NOT NULL DEFAULT 0,
    "marketing_opt_in" BOOLEAN NOT NULL DEFAULT false,
    "ai_consent_at" TIMESTAMPTZ(3),
    "try_on_consent_at" TIMESTAMPTZ(3),
    "failed_sign_in_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_session" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_account" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "account_id" TEXT NOT NULL,
    "provider_id" TEXT NOT NULL,
    "password" TEXT,
    "access_token" TEXT,
    "refresh_token" TEXT,
    "id_token" TEXT,
    "access_token_expires_at" TIMESTAMPTZ(3),
    "refresh_token_expires_at" TIMESTAMPTZ(3),
    "scope" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_verification" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "address" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "customer_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "recipient_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "line1" TEXT NOT NULL,
    "line2" TEXT,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "pincode" TEXT NOT NULL,
    "country" TEXT NOT NULL DEFAULT 'IN',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "address_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "measurement_profile" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "customer_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "measurements" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "measurement_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_user" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "kind" "staff_kind" NOT NULL DEFAULT 'HUMAN',
    "status" "staff_status" NOT NULL DEFAULT 'ACTIVE',
    "weaver_id" UUID,
    "failed_sign_in_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_session" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_account" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "account_id" TEXT NOT NULL,
    "provider_id" TEXT NOT NULL,
    "password" TEXT,
    "access_token" TEXT,
    "refresh_token" TEXT,
    "id_token" TEXT,
    "access_token_expires_at" TIMESTAMPTZ(3),
    "refresh_token_expires_at" TIMESTAMPTZ(3),
    "scope" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_verification" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "retired_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permission" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permission" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "role_permission_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "staff_role" (
    "staff_user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "assigned_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_role_pkey" PRIMARY KEY ("staff_user_id","role_id")
);

-- CreateTable
CREATE TABLE "setting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "setting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actor_kind" "actor_kind" NOT NULL,
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "changes" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_message" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "event_key" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "template" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mail_message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "category" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "parent_id" UUID,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "collection" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "collection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "collection_product" (
    "collection_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "collection_product_pkey" PRIMARY KEY ("collection_id","product_id")
);

-- CreateTable
CREATE TABLE "weaver" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "specialities" TEXT[],
    "story" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "weaver_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "portfolio_item" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "weaver_id" UUID NOT NULL,
    "image_key" TEXT NOT NULL,
    "alt_text" TEXT NOT NULL,
    "caption" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "portfolio_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "product_status" NOT NULL DEFAULT 'DRAFT',
    "category_id" UUID,
    "weaver_id" UUID,
    "product_type" TEXT,
    "description" TEXT,
    "craft" TEXT,
    "weave" TEXT,
    "state" TEXT,
    "region" TEXT,
    "fabric" TEXT,
    "occasion" TEXT,
    "care" TEXT,
    "technique" TEXT,
    "materials" TEXT,
    "specifications" TEXT,
    "dimensions" TEXT,
    "process" TEXT,
    "member_only" BOOLEAN NOT NULL DEFAULT false,
    "stitching_allowed" BOOLEAN NOT NULL DEFAULT false,
    "stitching_options" JSONB,
    "custom_colour_allowed" BOOLEAN NOT NULL DEFAULT false,
    "try_on_allowed" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "variant" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "colour" TEXT NOT NULL DEFAULT '',
    "size" TEXT NOT NULL DEFAULT '',
    "price_paise" BIGINT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "variant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_image" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "variant_id" UUID,
    "object_key" TEXT NOT NULL,
    "alt_text" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "is_try_on" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "product_image_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cart_line" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "customer_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "config_key" TEXT NOT NULL,
    "config_snapshot" JSONB NOT NULL,
    "quantity" INTEGER NOT NULL,
    "first_price_paise" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cart_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wishlist_item" (
    "customer_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wishlist_item_pkey" PRIMARY KEY ("customer_id","product_id")
);

-- CreateTable
CREATE TABLE "checkout_attempt" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "customer_id" UUID NOT NULL,
    "purpose" "checkout_purpose" NOT NULL DEFAULT 'PURCHASE',
    "status" "checkout_status" NOT NULL DEFAULT 'OPEN',
    "cart_version" BIGINT NOT NULL,
    "quote_json" JSONB NOT NULL,
    "quote_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "checkout_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_attempt" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "checkout_attempt_id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "method" "payment_method" NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "outcome" "simulated_outcome" NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_number" SERIAL NOT NULL,
    "customer_id" UUID NOT NULL,
    "checkout_attempt_id" UUID NOT NULL,
    "purchased_cart_version" BIGINT,
    "status" "order_status" NOT NULL DEFAULT 'PLACED',
    "confirmed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "address_snapshot" JSONB NOT NULL,
    "policy_snapshot" JSONB NOT NULL,
    "gift_wrap" BOOLEAN NOT NULL DEFAULT false,
    "gift_message" TEXT,
    "hide_prices" BOOLEAN NOT NULL DEFAULT false,
    "promised_date" DATE NOT NULL,
    "next_due_at" TIMESTAMPTZ(3),
    "total_paise" BIGINT NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_item" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "line_number" INTEGER NOT NULL,
    "product_id" UUID NOT NULL,
    "source_variant_id" UUID NOT NULL,
    "weaver_id" UUID NOT NULL,
    "product_name" TEXT NOT NULL,
    "weaver_name" TEXT NOT NULL,
    "weave" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "fabric" TEXT NOT NULL,
    "product_snapshot" JSONB NOT NULL,
    "config_snapshot" JSONB NOT NULL,
    "customised" BOOLEAN NOT NULL DEFAULT false,
    "quantity" INTEGER NOT NULL,
    "cancelled_quantity" INTEGER NOT NULL DEFAULT 0,
    "unit_price_paise" BIGINT NOT NULL,
    "stitching_paise" BIGINT NOT NULL DEFAULT 0,
    "colour_paise" BIGINT NOT NULL DEFAULT 0,
    "discount_paise" BIGINT NOT NULL DEFAULT 0,
    "points_paise" BIGINT NOT NULL DEFAULT 0,
    "coupon_paise" BIGINT NOT NULL DEFAULT 0,
    "tax_paise" BIGINT NOT NULL DEFAULT 0,
    "paid_paise" BIGINT NOT NULL DEFAULT 0,
    "exchange_credit_paise" BIGINT NOT NULL DEFAULT 0,
    "unit_allocations" JSONB NOT NULL,

    CONSTRAINT "order_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_event" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "event_key" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "actor_kind" "actor_kind" NOT NULL,
    "actor_id" UUID,
    "data" JSONB,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "invoice_number" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "tax_paise" BIGINT NOT NULL,
    "total_paise" BIGINT NOT NULL,
    "issued_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_job" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_item_id" UUID NOT NULL,
    "weaver_id" UUID NOT NULL,
    "due_date" DATE NOT NULL,
    "state" "job_state" NOT NULL DEFAULT 'ASSIGNED',
    "maker_response" TEXT,
    "ready_at" TIMESTAMPTZ(3),
    "ready_by_kind" "actor_kind",
    "ready_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "production_job_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "earning_entry" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "weaver_id" UUID NOT NULL,
    "order_item_id" UUID,
    "event_key" TEXT NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "entry_date" DATE NOT NULL,
    "paid_at" TIMESTAMPTZ(3),

    CONSTRAINT "earning_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "return_request" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_item_id" UUID NOT NULL,
    "request_key" TEXT NOT NULL,
    "unit_ordinals" INTEGER[],
    "reason" TEXT NOT NULL,
    "remedy" "return_remedy" NOT NULL,
    "status" "return_status" NOT NULL DEFAULT 'REQUESTED',
    "next_due_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "return_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund_request" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "return_request_id" UUID,
    "business_key" TEXT NOT NULL,
    "support_reference" TEXT,
    "status" "refund_status" NOT NULL DEFAULT 'REQUESTED',
    "amount_paise" BIGINT NOT NULL,
    "reason" TEXT NOT NULL,
    "reviewer_id" UUID,
    "review_note" TEXT,
    "reviewed_at" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refund_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund_line" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "refund_request_id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "unit_ordinals" INTEGER[],
    "money_paise" BIGINT NOT NULL DEFAULT 0,
    "coupon_paise" BIGINT NOT NULL DEFAULT 0,
    "points_paise" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "refund_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund_attempt" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "refund_request_id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "outcome" "simulated_outcome" NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refund_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exchange_link" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "original_order_item_id" UUID NOT NULL,
    "return_request_id" UUID,
    "checkout_attempt_id" UUID,
    "replacement_order_id" UUID,
    "request_key" TEXT NOT NULL,
    "unit_ordinals" INTEGER[],
    "credit_paise" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exchange_link_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ticket_number" SERIAL NOT NULL,
    "customer_id" UUID NOT NULL,
    "order_id" UUID,
    "conversation_id" UUID,
    "request_key" TEXT NOT NULL,
    "category" "ticket_category" NOT NULL DEFAULT 'GENERAL',
    "priority" "ticket_priority" NOT NULL DEFAULT 'NORMAL',
    "status" "ticket_status" NOT NULL DEFAULT 'QUEUED',
    "subject" TEXT NOT NULL,
    "owner_id" UUID,
    "human_assisted" BOOLEAN NOT NULL DEFAULT false,
    "resolution_summary" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(3),

    CONSTRAINT "ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_message" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ticket_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "kind" "ticket_entry_kind" NOT NULL DEFAULT 'MESSAGE',
    "author_kind" "actor_kind" NOT NULL,
    "author_id" UUID,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_attachment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ticket_id" UUID NOT NULL,
    "object_key" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_rating" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ticket_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "score" INTEGER NOT NULL,
    "comment" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_rating_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_item_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_photo" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "review_id" UUID NOT NULL,
    "object_key" TEXT NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "review_photo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_page" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" TEXT NOT NULL,
    "type" "content_type" NOT NULL,
    "title" TEXT NOT NULL,
    "draft" JSONB NOT NULL,
    "published" JSONB,
    "published_at" TIMESTAMPTZ(3),
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_page_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "placement" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slot" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "target_type" TEXT NOT NULL,
    "target_ref" TEXT NOT NULL,
    "content_page_id" UUID,
    "campaign_id" UUID,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "placement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "audience" "audience" NOT NULL DEFAULT 'EVERYONE',
    "min_tier" "tier",
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offer" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "campaign_id" UUID,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "type" "offer_type" NOT NULL,
    "amount_paise" BIGINT,
    "percent_bps" INTEGER,
    "max_discount_paise" BIGINT,
    "min_spend_paise" BIGINT NOT NULL DEFAULT 0,
    "eligibility" JSONB NOT NULL,
    "audience" "audience" NOT NULL DEFAULT 'EVERYONE',
    "min_tier" "tier",
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "total_limit" INTEGER,
    "per_customer_limit" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "rule_version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "offer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offer_redemption" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "offer_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "discount_paise" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "offer_redemption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "customer_id" UUID NOT NULL,
    "joined_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "membership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "points_entry" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "membership_id" UUID NOT NULL,
    "event_key" TEXT NOT NULL,
    "kind" "points_kind" NOT NULL,
    "points" INTEGER NOT NULL,
    "qualifying_spend_paise" BIGINT NOT NULL DEFAULT 0,
    "source_lot_id" UUID,
    "expires_at" TIMESTAMPTZ(3),
    "order_item_id" UUID,
    "reason" TEXT,
    "actor_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "points_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gift_coupon" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "membership_id" UUID NOT NULL,
    "issue_year" INTEGER NOT NULL,
    "value_paise" BIGINT NOT NULL,
    "expires_on" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gift_coupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupon_entry" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "gift_coupon_id" UUID NOT NULL,
    "event_key" TEXT NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "order_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coupon_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_usage" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "customer_id" UUID NOT NULL,
    "request_key" TEXT NOT NULL,
    "bucket" "ai_bucket" NOT NULL,
    "ist_date" DATE NOT NULL,
    "status" "ai_usage_status" NOT NULL DEFAULT 'RESERVED',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_conversation" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "customer_id" UUID NOT NULL,
    "feature" "chat_feature" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_message" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "conversation_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "role" "chat_role" NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weave_story" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "source_key" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "weave_story_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_summary" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "body" TEXT NOT NULL,
    "tags" TEXT[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_summary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "funnel_event" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "event_key" TEXT NOT NULL,
    "visitor_id" UUID NOT NULL,
    "step" "funnel_step" NOT NULL,
    "product_id" UUID,
    "campaign_id" UUID,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "funnel_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customer_email_key" ON "customer"("email");

-- CreateIndex
CREATE UNIQUE INDEX "customer_session_token_key" ON "customer_session"("token");

-- CreateIndex
CREATE INDEX "customer_session_user_id_idx" ON "customer_session"("user_id");

-- CreateIndex
CREATE INDEX "customer_account_user_id_idx" ON "customer_account"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_account_provider_id_account_id_key" ON "customer_account"("provider_id", "account_id");

-- CreateIndex
CREATE INDEX "customer_verification_identifier_idx" ON "customer_verification"("identifier");

-- CreateIndex
CREATE INDEX "address_customer_id_idx" ON "address"("customer_id");

-- CreateIndex
CREATE INDEX "measurement_profile_customer_id_idx" ON "measurement_profile"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "staff_user_email_key" ON "staff_user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "staff_user_weaver_id_key" ON "staff_user"("weaver_id");

-- CreateIndex
CREATE UNIQUE INDEX "staff_session_token_key" ON "staff_session"("token");

-- CreateIndex
CREATE INDEX "staff_session_user_id_idx" ON "staff_session"("user_id");

-- CreateIndex
CREATE INDEX "staff_account_user_id_idx" ON "staff_account"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "staff_account_provider_id_account_id_key" ON "staff_account"("provider_id", "account_id");

-- CreateIndex
CREATE INDEX "staff_verification_identifier_idx" ON "staff_verification"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "role_code_key" ON "role"("code");

-- CreateIndex
CREATE UNIQUE INDEX "role_name_key" ON "role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "permission_code_key" ON "permission"("code");

-- CreateIndex
CREATE INDEX "role_permission_permission_id_idx" ON "role_permission"("permission_id");

-- CreateIndex
CREATE INDEX "staff_role_role_id_idx" ON "staff_role"("role_id");

-- CreateIndex
CREATE INDEX "audit_log_target_created_at_idx" ON "audit_log"("target", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "mail_message_event_key_key" ON "mail_message"("event_key");

-- CreateIndex
CREATE INDEX "mail_message_created_at_idx" ON "mail_message"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "category_slug_key" ON "category"("slug");

-- CreateIndex
CREATE INDEX "category_parent_id_idx" ON "category"("parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "collection_slug_key" ON "collection"("slug");

-- CreateIndex
CREATE INDEX "collection_product_product_id_idx" ON "collection_product"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "weaver_code_key" ON "weaver"("code");

-- CreateIndex
CREATE UNIQUE INDEX "weaver_slug_key" ON "weaver"("slug");

-- CreateIndex
CREATE INDEX "portfolio_item_weaver_id_position_idx" ON "portfolio_item"("weaver_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "product_code_key" ON "product"("code");

-- CreateIndex
CREATE UNIQUE INDEX "product_slug_key" ON "product"("slug");

-- CreateIndex
CREATE INDEX "product_status_weave_state_fabric_id_idx" ON "product"("status", "weave", "state", "fabric", "id");

-- CreateIndex
CREATE INDEX "product_weaver_id_status_idx" ON "product"("weaver_id", "status");

-- CreateIndex
CREATE INDEX "product_category_id_idx" ON "product"("category_id");

-- CreateIndex
CREATE UNIQUE INDEX "variant_sku_key" ON "variant"("sku");

-- CreateIndex
CREATE INDEX "variant_product_id_active_price_paise_idx" ON "variant"("product_id", "active", "price_paise");

-- CreateIndex
CREATE UNIQUE INDEX "variant_product_id_colour_size_key" ON "variant"("product_id", "colour", "size");

-- CreateIndex
CREATE INDEX "product_image_product_id_position_idx" ON "product_image"("product_id", "position");

-- CreateIndex
CREATE INDEX "product_image_variant_id_idx" ON "product_image"("variant_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_image_product_id_object_key_key" ON "product_image"("product_id", "object_key");

-- CreateIndex
CREATE INDEX "cart_line_variant_id_idx" ON "cart_line"("variant_id");

-- CreateIndex
CREATE UNIQUE INDEX "cart_line_customer_id_variant_id_config_key_key" ON "cart_line"("customer_id", "variant_id", "config_key");

-- CreateIndex
CREATE INDEX "wishlist_item_product_id_idx" ON "wishlist_item"("product_id");

-- CreateIndex
CREATE INDEX "checkout_attempt_customer_id_created_at_idx" ON "checkout_attempt"("customer_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_attempt_reference_key" ON "payment_attempt"("reference");

-- CreateIndex
CREATE INDEX "payment_attempt_checkout_attempt_id_idx" ON "payment_attempt"("checkout_attempt_id");

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_number_key" ON "orders"("order_number");

-- CreateIndex
CREATE UNIQUE INDEX "orders_checkout_attempt_id_key" ON "orders"("checkout_attempt_id");

-- CreateIndex
CREATE INDEX "orders_customer_id_confirmed_at_id_idx" ON "orders"("customer_id", "confirmed_at" DESC, "id");

-- CreateIndex
CREATE INDEX "orders_status_next_due_at_idx" ON "orders"("status", "next_due_at");

-- CreateIndex
CREATE INDEX "orders_confirmed_at_idx" ON "orders"("confirmed_at");

-- CreateIndex
CREATE UNIQUE INDEX "orders_customer_id_purchased_cart_version_key" ON "orders"("customer_id", "purchased_cart_version");

-- CreateIndex
CREATE INDEX "order_item_product_id_idx" ON "order_item"("product_id");

-- CreateIndex
CREATE INDEX "order_item_source_variant_id_idx" ON "order_item"("source_variant_id");

-- CreateIndex
CREATE INDEX "order_item_weaver_id_idx" ON "order_item"("weaver_id");

-- CreateIndex
CREATE UNIQUE INDEX "order_item_order_id_line_number_key" ON "order_item"("order_id", "line_number");

-- CreateIndex
CREATE UNIQUE INDEX "order_event_event_key_key" ON "order_event"("event_key");

-- CreateIndex
CREATE INDEX "order_event_order_id_occurred_at_idx" ON "order_event"("order_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_order_id_key" ON "invoice"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_invoice_number_key" ON "invoice"("invoice_number");

-- CreateIndex
CREATE UNIQUE INDEX "production_job_order_item_id_key" ON "production_job"("order_item_id");

-- CreateIndex
CREATE INDEX "production_job_weaver_id_state_due_date_idx" ON "production_job"("weaver_id", "state", "due_date");

-- CreateIndex
CREATE UNIQUE INDEX "earning_entry_event_key_key" ON "earning_entry"("event_key");

-- CreateIndex
CREATE INDEX "earning_entry_weaver_id_entry_date_idx" ON "earning_entry"("weaver_id", "entry_date");

-- CreateIndex
CREATE INDEX "earning_entry_order_item_id_idx" ON "earning_entry"("order_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "return_request_request_key_key" ON "return_request"("request_key");

-- CreateIndex
CREATE INDEX "return_request_order_item_id_idx" ON "return_request"("order_item_id");

-- CreateIndex
CREATE INDEX "return_request_status_next_due_at_idx" ON "return_request"("status", "next_due_at");

-- CreateIndex
CREATE UNIQUE INDEX "refund_request_business_key_key" ON "refund_request"("business_key");

-- CreateIndex
CREATE INDEX "refund_request_status_created_at_idx" ON "refund_request"("status", "created_at");

-- CreateIndex
CREATE INDEX "refund_request_order_id_idx" ON "refund_request"("order_id");

-- CreateIndex
CREATE INDEX "refund_request_return_request_id_idx" ON "refund_request"("return_request_id");

-- CreateIndex
CREATE INDEX "refund_request_reviewer_id_idx" ON "refund_request"("reviewer_id");

-- CreateIndex
CREATE INDEX "refund_line_order_item_id_idx" ON "refund_line"("order_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "refund_line_refund_request_id_order_item_id_key" ON "refund_line"("refund_request_id", "order_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "refund_attempt_reference_key" ON "refund_attempt"("reference");

-- CreateIndex
CREATE INDEX "refund_attempt_refund_request_id_idx" ON "refund_attempt"("refund_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "exchange_link_request_key_key" ON "exchange_link"("request_key");

-- CreateIndex
CREATE INDEX "exchange_link_original_order_item_id_idx" ON "exchange_link"("original_order_item_id");

-- CreateIndex
CREATE INDEX "exchange_link_return_request_id_idx" ON "exchange_link"("return_request_id");

-- CreateIndex
CREATE INDEX "exchange_link_checkout_attempt_id_idx" ON "exchange_link"("checkout_attempt_id");

-- CreateIndex
CREATE INDEX "exchange_link_replacement_order_id_idx" ON "exchange_link"("replacement_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_ticket_number_key" ON "ticket"("ticket_number");

-- CreateIndex
CREATE INDEX "ticket_status_priority_created_at_idx" ON "ticket"("status", "priority", "created_at");

-- CreateIndex
CREATE INDEX "ticket_order_id_idx" ON "ticket"("order_id");

-- CreateIndex
CREATE INDEX "ticket_conversation_id_idx" ON "ticket"("conversation_id");

-- CreateIndex
CREATE INDEX "ticket_owner_id_idx" ON "ticket"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_customer_id_request_key_key" ON "ticket"("customer_id", "request_key");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_message_ticket_id_sequence_key" ON "ticket_message"("ticket_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_attachment_object_key_key" ON "ticket_attachment"("object_key");

-- CreateIndex
CREATE INDEX "ticket_attachment_ticket_id_idx" ON "ticket_attachment"("ticket_id");

-- CreateIndex
CREATE UNIQUE INDEX "support_rating_ticket_id_key" ON "support_rating"("ticket_id");

-- CreateIndex
CREATE INDEX "support_rating_customer_id_idx" ON "support_rating"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "review_order_item_id_key" ON "review"("order_item_id");

-- CreateIndex
CREATE INDEX "review_product_id_visible_created_at_idx" ON "review"("product_id", "visible", "created_at");

-- CreateIndex
CREATE INDEX "review_customer_id_idx" ON "review"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "review_photo_object_key_key" ON "review_photo"("object_key");

-- CreateIndex
CREATE INDEX "review_photo_review_id_idx" ON "review_photo"("review_id");

-- CreateIndex
CREATE UNIQUE INDEX "content_page_slug_key" ON "content_page"("slug");

-- CreateIndex
CREATE INDEX "placement_slot_position_idx" ON "placement"("slot", "position");

-- CreateIndex
CREATE INDEX "placement_content_page_id_idx" ON "placement"("content_page_id");

-- CreateIndex
CREATE INDEX "placement_campaign_id_idx" ON "placement"("campaign_id");

-- CreateIndex
CREATE INDEX "campaign_starts_at_ends_at_idx" ON "campaign"("starts_at", "ends_at");

-- CreateIndex
CREATE INDEX "offer_campaign_id_idx" ON "offer"("campaign_id");

-- CreateIndex
CREATE INDEX "offer_starts_at_ends_at_idx" ON "offer"("starts_at", "ends_at");

-- CreateIndex
CREATE INDEX "offer_redemption_order_id_idx" ON "offer_redemption"("order_id");

-- CreateIndex
CREATE INDEX "offer_redemption_customer_id_offer_id_idx" ON "offer_redemption"("customer_id", "offer_id");

-- CreateIndex
CREATE UNIQUE INDEX "offer_redemption_offer_id_order_id_key" ON "offer_redemption"("offer_id", "order_id");

-- CreateIndex
CREATE UNIQUE INDEX "membership_customer_id_key" ON "membership"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "points_entry_event_key_key" ON "points_entry"("event_key");

-- CreateIndex
CREATE INDEX "points_entry_membership_id_expires_at_idx" ON "points_entry"("membership_id", "expires_at");

-- CreateIndex
CREATE INDEX "points_entry_source_lot_id_idx" ON "points_entry"("source_lot_id");

-- CreateIndex
CREATE INDEX "points_entry_order_item_id_idx" ON "points_entry"("order_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "gift_coupon_membership_id_issue_year_key" ON "gift_coupon"("membership_id", "issue_year");

-- CreateIndex
CREATE UNIQUE INDEX "coupon_entry_event_key_key" ON "coupon_entry"("event_key");

-- CreateIndex
CREATE INDEX "coupon_entry_gift_coupon_id_idx" ON "coupon_entry"("gift_coupon_id");

-- CreateIndex
CREATE INDEX "coupon_entry_order_id_idx" ON "coupon_entry"("order_id");

-- CreateIndex
CREATE INDEX "ai_usage_customer_id_ist_date_bucket_idx" ON "ai_usage"("customer_id", "ist_date", "bucket");

-- CreateIndex
CREATE UNIQUE INDEX "ai_usage_customer_id_request_key_key" ON "ai_usage"("customer_id", "request_key");

-- CreateIndex
CREATE INDEX "chat_conversation_customer_id_created_at_idx" ON "chat_conversation"("customer_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "chat_message_conversation_id_sequence_key" ON "chat_message"("conversation_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "weave_story_source_key_revision_key" ON "weave_story"("source_key", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "review_summary_product_id_revision_key" ON "review_summary"("product_id", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "funnel_event_event_key_key" ON "funnel_event"("event_key");

-- CreateIndex
CREATE INDEX "funnel_event_step_occurred_at_idx" ON "funnel_event"("step", "occurred_at");

-- CreateIndex
CREATE INDEX "funnel_event_visitor_id_occurred_at_idx" ON "funnel_event"("visitor_id", "occurred_at");

-- CreateIndex
CREATE INDEX "funnel_event_product_id_idx" ON "funnel_event"("product_id");

-- CreateIndex
CREATE INDEX "funnel_event_campaign_id_idx" ON "funnel_event"("campaign_id");

-- AddForeignKey
ALTER TABLE "customer_session" ADD CONSTRAINT "customer_session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_account" ADD CONSTRAINT "customer_account_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "address" ADD CONSTRAINT "address_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "measurement_profile" ADD CONSTRAINT "measurement_profile_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_user" ADD CONSTRAINT "staff_user_weaver_id_fkey" FOREIGN KEY ("weaver_id") REFERENCES "weaver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_session" ADD CONSTRAINT "staff_session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "staff_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_account" ADD CONSTRAINT "staff_account_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "staff_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_role" ADD CONSTRAINT "staff_role_staff_user_id_fkey" FOREIGN KEY ("staff_user_id") REFERENCES "staff_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_role" ADD CONSTRAINT "staff_role_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category" ADD CONSTRAINT "category_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection_product" ADD CONSTRAINT "collection_product_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "collection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection_product" ADD CONSTRAINT "collection_product_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portfolio_item" ADD CONSTRAINT "portfolio_item_weaver_id_fkey" FOREIGN KEY ("weaver_id") REFERENCES "weaver"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product" ADD CONSTRAINT "product_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product" ADD CONSTRAINT "product_weaver_id_fkey" FOREIGN KEY ("weaver_id") REFERENCES "weaver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "variant" ADD CONSTRAINT "variant_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_image" ADD CONSTRAINT "product_image_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_image" ADD CONSTRAINT "product_image_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "variant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_line" ADD CONSTRAINT "cart_line_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_line" ADD CONSTRAINT "cart_line_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "variant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishlist_item" ADD CONSTRAINT "wishlist_item_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishlist_item" ADD CONSTRAINT "wishlist_item_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "checkout_attempt" ADD CONSTRAINT "checkout_attempt_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_attempt" ADD CONSTRAINT "payment_attempt_checkout_attempt_id_fkey" FOREIGN KEY ("checkout_attempt_id") REFERENCES "checkout_attempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_checkout_attempt_id_fkey" FOREIGN KEY ("checkout_attempt_id") REFERENCES "checkout_attempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_source_variant_id_fkey" FOREIGN KEY ("source_variant_id") REFERENCES "variant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_weaver_id_fkey" FOREIGN KEY ("weaver_id") REFERENCES "weaver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_event" ADD CONSTRAINT "order_event_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_job" ADD CONSTRAINT "production_job_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_job" ADD CONSTRAINT "production_job_weaver_id_fkey" FOREIGN KEY ("weaver_id") REFERENCES "weaver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "earning_entry" ADD CONSTRAINT "earning_entry_weaver_id_fkey" FOREIGN KEY ("weaver_id") REFERENCES "weaver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "earning_entry" ADD CONSTRAINT "earning_entry_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_request" ADD CONSTRAINT "return_request_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_request" ADD CONSTRAINT "refund_request_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_request" ADD CONSTRAINT "refund_request_return_request_id_fkey" FOREIGN KEY ("return_request_id") REFERENCES "return_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_request" ADD CONSTRAINT "refund_request_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "staff_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_line" ADD CONSTRAINT "refund_line_refund_request_id_fkey" FOREIGN KEY ("refund_request_id") REFERENCES "refund_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_line" ADD CONSTRAINT "refund_line_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_attempt" ADD CONSTRAINT "refund_attempt_refund_request_id_fkey" FOREIGN KEY ("refund_request_id") REFERENCES "refund_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_link" ADD CONSTRAINT "exchange_link_original_order_item_id_fkey" FOREIGN KEY ("original_order_item_id") REFERENCES "order_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_link" ADD CONSTRAINT "exchange_link_return_request_id_fkey" FOREIGN KEY ("return_request_id") REFERENCES "return_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_link" ADD CONSTRAINT "exchange_link_checkout_attempt_id_fkey" FOREIGN KEY ("checkout_attempt_id") REFERENCES "checkout_attempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_link" ADD CONSTRAINT "exchange_link_replacement_order_id_fkey" FOREIGN KEY ("replacement_order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "chat_conversation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "staff_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_message" ADD CONSTRAINT "ticket_message_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_attachment" ADD CONSTRAINT "ticket_attachment_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_rating" ADD CONSTRAINT "support_rating_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_rating" ADD CONSTRAINT "support_rating_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review" ADD CONSTRAINT "review_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review" ADD CONSTRAINT "review_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review" ADD CONSTRAINT "review_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_photo" ADD CONSTRAINT "review_photo_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "review"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement" ADD CONSTRAINT "placement_content_page_id_fkey" FOREIGN KEY ("content_page_id") REFERENCES "content_page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement" ADD CONSTRAINT "placement_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer" ADD CONSTRAINT "offer_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaign"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_redemption" ADD CONSTRAINT "offer_redemption_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "offer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_redemption" ADD CONSTRAINT "offer_redemption_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_redemption" ADD CONSTRAINT "offer_redemption_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership" ADD CONSTRAINT "membership_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "points_entry" ADD CONSTRAINT "points_entry_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "points_entry" ADD CONSTRAINT "points_entry_source_lot_id_fkey" FOREIGN KEY ("source_lot_id") REFERENCES "points_entry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "points_entry" ADD CONSTRAINT "points_entry_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gift_coupon" ADD CONSTRAINT "gift_coupon_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupon_entry" ADD CONSTRAINT "coupon_entry_gift_coupon_id_fkey" FOREIGN KEY ("gift_coupon_id") REFERENCES "gift_coupon"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupon_entry" ADD CONSTRAINT "coupon_entry_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_conversation" ADD CONSTRAINT "chat_conversation_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_message" ADD CONSTRAINT "chat_message_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "chat_conversation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_summary" ADD CONSTRAINT "review_summary_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "funnel_event" ADD CONSTRAINT "funnel_event_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "funnel_event" ADD CONSTRAINT "funnel_event_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────────
-- Hand written: Prisma cannot express checks, partial indexes,
-- triggers or row level security.
-- ─────────────────────────────────────────────────────────────────

-- Emails are stored in lower case, so uniqueness ignores case.
ALTER TABLE "customer" ADD CONSTRAINT "customer_email_lower" CHECK ("email" = lower("email"));
ALTER TABLE "staff_user" ADD CONSTRAINT "staff_user_email_lower" CHECK ("email" = lower("email"));
ALTER TABLE "customer" ADD CONSTRAINT "customer_deactivation_dates"
  CHECK ("status" <> 'DEACTIVATED' OR ("deactivated_at" IS NOT NULL AND "erase_after" IS NOT NULL));

-- Catalog
ALTER TABLE "category" ADD CONSTRAINT "category_not_own_parent" CHECK ("parent_id" <> "id");
ALTER TABLE "product" ADD CONSTRAINT "product_published_is_complete" CHECK (
  "status" <> 'PUBLISHED' OR (
    "category_id" IS NOT NULL AND "weaver_id" IS NOT NULL AND
    "weave" IS NOT NULL AND "state" IS NOT NULL AND "fabric" IS NOT NULL
  )
);
ALTER TABLE "variant" ADD CONSTRAINT "variant_price_positive" CHECK ("price_paise" > 0);

-- Cart and orders
ALTER TABLE "cart_line" ADD CONSTRAINT "cart_line_quantity_positive" CHECK ("quantity" > 0);
ALTER TABLE "payment_attempt" ADD CONSTRAINT "payment_amount_positive" CHECK ("amount_paise" > 0);
ALTER TABLE "orders" ADD CONSTRAINT "order_total_not_negative" CHECK ("total_paise" >= 0);
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_quantities"
  CHECK ("quantity" > 0 AND "cancelled_quantity" BETWEEN 0 AND "quantity");
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_amounts_not_negative" CHECK (
  "unit_price_paise" > 0 AND "stitching_paise" >= 0 AND "colour_paise" >= 0 AND
  "discount_paise" >= 0 AND "points_paise" >= 0 AND "coupon_paise" >= 0 AND
  "tax_paise" >= 0 AND "paid_paise" >= 0 AND "exchange_credit_paise" >= 0
);
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_amounts_not_negative"
  CHECK ("tax_paise" >= 0 AND "total_paise" >= 0);

-- After the sale
ALTER TABLE "refund_request" ADD CONSTRAINT "refund_amount_not_negative" CHECK ("amount_paise" >= 0);
ALTER TABLE "refund_line" ADD CONSTRAINT "refund_line_not_negative"
  CHECK ("money_paise" >= 0 AND "coupon_paise" >= 0 AND "points_paise" >= 0);
ALTER TABLE "review" ADD CONSTRAINT "review_rating_range" CHECK ("rating" BETWEEN 1 AND 5);
ALTER TABLE "support_rating" ADD CONSTRAINT "support_rating_range" CHECK ("score" BETWEEN 1 AND 5);

-- Marketing and loyalty
ALTER TABLE "campaign" ADD CONSTRAINT "campaign_ends_after_start" CHECK ("ends_at" > "starts_at");
ALTER TABLE "offer" ADD CONSTRAINT "offer_ends_after_start" CHECK ("ends_at" > "starts_at");
ALTER TABLE "offer" ADD CONSTRAINT "offer_value" CHECK (
  ("type" = 'FIXED' AND "amount_paise" IS NOT NULL AND "amount_paise" > 0 AND "percent_bps" IS NULL) OR
  ("type" = 'PERCENT' AND "percent_bps" IS NOT NULL AND "percent_bps" BETWEEN 1 AND 10000 AND "amount_paise" IS NULL)
);
ALTER TABLE "gift_coupon" ADD CONSTRAINT "gift_coupon_value_positive" CHECK ("value_paise" > 0);

-- At most one success per checkout and per refund.
CREATE UNIQUE INDEX "payment_attempt_one_success" ON "payment_attempt" ("checkout_attempt_id") WHERE "outcome" = 'SUCCESS';
CREATE UNIQUE INDEX "refund_attempt_one_success" ON "refund_attempt" ("refund_request_id") WHERE "outcome" = 'SUCCESS';
-- No two active offers share a code.
CREATE UNIQUE INDEX "offer_active_code" ON "offer" ("code") WHERE "active" AND "code" IS NOT NULL;

-- The audit log can only be added to.
CREATE FUNCTION "audit_log_is_append_only"() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append only';
END $$;
CREATE TRIGGER "audit_log_no_change" BEFORE UPDATE OR DELETE ON "audit_log"
  FOR EACH ROW EXECUTE FUNCTION "audit_log_is_append_only"();

-- Row level security with no policies closes every table to Supabase's
-- Data API roles. The app connects as the table owner and is not affected.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
