import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  STORAGE_DIR: z.string().default('./storage/greetings'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),

  // Safety toggles — keep false until real credentials & consents are activated
  ENABLE_LIVE_VOICE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  ENABLE_LIVE_WHATSAPP: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  ENABLE_LIVE_AI: z
    .string()
    .optional()
    .transform((v) => v === 'true'),

  // Optional future AI / Channel credentials
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().optional().default('gemini-2.0-flash'),
  EXOTEL_ACCOUNT_SID: z.string().optional().default(''),
  EXOTEL_API_KEY: z.string().optional().default(''),
  EXOTEL_API_TOKEN: z.string().optional().default(''),
  EXOTEL_CALLER_ID: z.string().optional().default(''),
  EXOTEL_SUBDOMAIN: z.string().optional().default('api.exotel.com'),
  STT_PROVIDER: z.string().optional().default('mock'),
  STT_API_KEY: z.string().optional().default(''),
  TTS_PROVIDER: z.string().optional().default('mock'),
  TTS_API_KEY: z.string().optional().default(''),
  WHATSAPP_ACCESS_TOKEN: z.string().optional().default(''),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(''),
  WHATSAPP_BUSINESS_ACCOUNT_ID: z.string().optional().default(''),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().optional().default(''),
  WHATSAPP_APP_SECRET: z.string().optional().default(''),
  WHATSAPP_API_VERSION: z.string().optional().default('v21.0'),
  ENCRYPTION_KEY: z.string().optional().default(''),
  PUBLIC_API_URL: z.string().optional().default('http://localhost:4000'),
  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  REDIS_URL: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  RESOLVED_STORAGE_DIR: path.resolve(__dirname, '../../', parsed.data.STORAGE_DIR),
  CORS_ORIGINS: parsed.data.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean),
};
