import 'server-only';
import { z } from 'zod';

const optionalNonEmptyString = z.string().trim().min(1).optional();

export const publicEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_URL: z.url().default('http://localhost:3000'),
  ADMIN_URL: z.url().default('http://admin.localhost:3000'),
  NEXT_PUBLIC_SUPABASE_URL: z.url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalNonEmptyString,
  NEXT_PUBLIC_RAZORPAY_KEY_ID: optionalNonEmptyString,
});

export const serverOnlyEnvSchema = z.object({
  DATABASE_URL: optionalNonEmptyString,
  DIRECT_URL: optionalNonEmptyString,
  SUPABASE_SERVICE_ROLE_KEY: optionalNonEmptyString,
  RAZORPAY_KEY_ID: optionalNonEmptyString,
  RAZORPAY_KEY_SECRET: optionalNonEmptyString,
  RAZORPAY_WEBHOOK_SECRET: optionalNonEmptyString,
  SMTP_HOST: optionalNonEmptyString,
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  SMTP_USER: optionalNonEmptyString,
  SMTP_PASS: optionalNonEmptyString,
  EMAIL_FROM: z.email().optional(),
  OUTBOX_RUNNER_SECRET: optionalNonEmptyString,
  R2_ACCOUNT_ID: optionalNonEmptyString,
  R2_ACCESS_KEY_ID: optionalNonEmptyString,
  R2_SECRET_ACCESS_KEY: optionalNonEmptyString,
  R2_BUCKET_NAME: optionalNonEmptyString,
  R2_PUBLIC_BASE_URL: z.url().optional(),
});

export const serverEnvSchema = publicEnvSchema.extend(serverOnlyEnvSchema.shape);

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * Validates environment variables without exposing secret values in error messages.
 */
export function parseEnv(rawEnv: Record<string, string | undefined>): ServerEnv {
  const normalized: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(rawEnv)) {
    const trimmed = value?.trim();
    normalized[key] = trimmed === '' ? undefined : trimmed;
  }

  const parsed = serverEnvSchema.safeParse(normalized);
  if (!parsed.success) {
    const invalidFields = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${invalidFields}`);
  }

  return parsed.data;
}

let cachedEnv: ServerEnv | null = null;

/**
 * Returns validated server environment configuration, cached per process.
 */
export function getServerEnv(): ServerEnv {
  if (!cachedEnv) {
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}
