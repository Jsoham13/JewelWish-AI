-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "direction" TEXT NOT NULL DEFAULT 'OUTBOUND',
ADD COLUMN     "provider_raw_response" JSONB;

-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "billing_cycle" TEXT NOT NULL DEFAULT 'MONTHLY',
ADD COLUMN     "monthly_whatsapp_quota" INTEGER NOT NULL DEFAULT 5000,
ADD COLUMN     "plan_code" TEXT NOT NULL DEFAULT 'GROWTH',
ADD COLUMN     "razorpay_customer_id" TEXT,
ADD COLUMN     "razorpay_subscription_id" TEXT,
ADD COLUMN     "whatsapp_used_this_month" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "whatsapp_access_token_enc" TEXT,
ADD COLUMN     "whatsapp_auto_daily_birthday" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "whatsapp_auto_send_hour_ist" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "whatsapp_live_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "whatsapp_verify_token" TEXT,
ADD COLUMN     "whatsapp_webhook_secret_enc" TEXT;
