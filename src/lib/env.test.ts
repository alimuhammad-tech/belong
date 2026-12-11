import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { parseEnv } from './env';

describe('parseEnv', () => {
  it('applies safe defaults when optional variables are omitted', () => {
    const env = parseEnv({});
    expect(env.NODE_ENV).toBe('development');
    expect(env.APP_URL).toBe('http://localhost:3000');
  });

  it('parses valid full placeholder configuration', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      APP_URL: 'https://belong.example.com',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/belong_dev',
      NEXT_PUBLIC_SUPABASE_URL: 'https://placeholder.supabase.co',
      SMTP_PORT: '1025',
      EMAIL_FROM: 'noreply@example.com',
    });

    expect(env.NODE_ENV).toBe('test');
    expect(env.APP_URL).toBe('https://belong.example.com');
    expect(env.SMTP_PORT).toBe(1025);
    expect(env.EMAIL_FROM).toBe('noreply@example.com');
  });

  it('treats empty or whitespace-only strings as undefined for optional fields', () => {
    const env = parseEnv({
      APP_URL: '',
      EMAIL_FROM: '   ',
      SMTP_PORT: '   ',
    });

    expect(env.APP_URL).toBe('http://localhost:3000');
    expect(env.EMAIL_FROM).toBeUndefined();
    expect(env.SMTP_PORT).toBeUndefined();
  });

  it('rejects invalid APP_URL without leaking other env values', () => {
    const secretSentinel = 'super_secret_token_do_not_leak';
    expect(() =>
      parseEnv({
        APP_URL: 'not-a-valid-url',
        RAZORPAY_KEY_SECRET: secretSentinel,
      }),
    ).toThrow(/Invalid environment configuration: APP_URL/);

    try {
      parseEnv({
        APP_URL: 'not-a-valid-url',
        RAZORPAY_KEY_SECRET: secretSentinel,
      });
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).not.toContain(secretSentinel);
    }
  });

  it('rejects out-of-range SMTP_PORT', () => {
    expect(() =>
      parseEnv({
        SMTP_PORT: '99999',
      }),
    ).toThrow(/Invalid environment configuration: SMTP_PORT/);
  });
});
