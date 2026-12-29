# JewelWish AI — Commercial WhatsApp Cloud API Setup Guide

Use this checklist to connect any real jewellery showroom to **Meta WhatsApp Cloud API** with per-store encrypted credentials, webhook delivery receipts, automatic `STOP` opt-out compliance, and greeting card PNG attachments.

> **Important:** Stage 2A focuses on **WhatsApp + Commercial SaaS**. Outbound Voice AI stays safely simulated until Stage 2B.

---

## 1. Prerequisites in Meta Business Manager

1. Create a **Meta Business Portfolio** for the jewellery store (or your SaaS Tech Provider account).
2. Go to [Meta for Developers](https://developers.facebook.com/) → **My Apps** → **Create App** → choose **Business** → add the **WhatsApp** product.
3. Add the store's **dedicated WhatsApp Business phone number** (must not be actively logged into the mobile WhatsApp app).
4. Record these three IDs from **WhatsApp → API Setup**:
   - **WhatsApp Business Account ID (WABA ID)**
   - **Phone Number ID**
   - **Meta App Secret** (under **App Settings → Basic**) — used to verify `X-Hub-Signature-256` on webhooks.

## 2. Create a Permanent System User Access Token

Temporary tokens expire in 24 hours. For a commercial store:
1. In **Meta Business Settings → Users → System Users**, create a system user (e.g., `JewelWish API`).
2. Assign the app & WhatsApp Business Account with **Full control**.
3. Click **Generate Token**, select permissions:
   - `whatsapp_business_messaging`
   - `whatsapp_business_management`
4. Copy the generated `EAAG...` permanent token.

## 3. Configure the Store in JewelWish AI

1. Sign in to the store's JewelWish AI dashboard → **WhatsApp Commercial Center** (`/dashboard/whatsapp`).
2. Paste:
   - **Business Account ID (WABA)**
   - **Phone Number ID**
   - **Display Name**
   - **Permanent System User Access Token** (encrypted immediately with AES-256-GCM; masked after saving)
   - **Meta App Secret** (optional but strongly recommended for production)
3. Click **Save Configuration**, then click **Test Meta Connection** to verify live credentials against Meta Graph API.
4. Keep **Enable Live Meta WhatsApp Sending** OFF until your templates and webhook are verified.

## 4. Configure the Meta Webhook (Delivery Receipts + Auto `STOP` Opt-Out)

1. Expose your backend over HTTPS (in production, e.g. `https://api.jewelwish.ai`; for local testing, use a tunnel like `ngrok http 4000` and set `PUBLIC_API_URL` in `backend/.env`).
2. In **Meta Developer Console → WhatsApp → Configuration → Webhook**:
   - **Callback URL:** copy from the JewelWish AI WhatsApp page (`<PUBLIC_API_URL>/api/v1/webhooks/whatsapp`)
   - **Verify Token:** copy the auto-generated `jw_verify_...` token from the same page
3. Click **Verify and Save**, then subscribe to the **`messages`** webhook field.
4. Now Meta will automatically:
   - Mark sent messages as `DELIVERED` / `READ` / `FAILED`
   - Opt out any customer who replies `STOP`, `UNSUBSCRIBE`, `CANCEL`, or `बंद` (and log a `ConsentRecord`)
   - Re-opt-in customers who reply `START` or `YES`

## 5. Submit & Approve Jewellery Message Templates

In **Meta WhatsApp Manager → Message Templates**, submit the template names listed on the JewelWish AI WhatsApp page:
- `jewelwish_birthday_greeting` (Marketing)
- `jewelwish_anniversary_wish` (Marketing)
- `jewelwish_festive_gold_update` (Marketing)
- `jewelwish_daily_rates_bulletin` (Utility)

## 6. Store Logo & Go-Live Checklist

1. In **Settings → Store Branding**, upload the shop's PNG/JPG logo (auto-embedded in Greeting Studio PNGs).
2. Add staff/manager accounts under **Settings → Team & Staff**.
3. Choose the store's SaaS tier under **Settings → Commercial Plans & WhatsApp Quota** (`Starter ₹1,999`, `Growth ₹4,999`, `Royal Enterprise ₹11,999`).
4. Toggle **Enable Live Meta WhatsApp Sending** ON and test with **your own mobile number first** before running a full customer campaign.
5. Set a strong 32+ character `ENCRYPTION_KEY` in production `backend/.env` and **never rotate it without re-encrypting stored tokens**.
