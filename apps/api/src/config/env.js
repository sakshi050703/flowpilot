import 'dotenv/config';

function buildMongoUri() {
  if (process.env.MONGODB_URI) return process.env.MONGODB_URI;
  const user = process.env.MONGODB_USER;
  const password = process.env.MONGODB_PASSWORD;
  const host = process.env.MONGODB_HOST;
  if (!user || !password || !host) return undefined;
  const db = process.env.MONGODB_DB ?? 'flowpilot';
  return `mongodb+srv://${user}:${encodeURIComponent(password)}@${host}/${db}?retryWrites=true&w=majority`;
}

function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
  apiBaseUrl: process.env.API_BASE_URL ?? 'http://localhost:4000',
  mongoUri: buildMongoUri() ?? required('MONGODB_URI', 'mongodb://127.0.0.1:27017/flowpilot'),
  jwt: {
    accessSecret: required('JWT_ACCESS_SECRET', 'dev-only-access-secret-change-me'),
    refreshSecret: required('JWT_REFRESH_SECRET', 'dev-only-refresh-secret-change-me'),
    accessTtlMinutes: Number(process.env.ACCESS_TOKEN_TTL_MINUTES ?? 15),
    refreshTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 7),
  },
  billing: {
    provider: process.env.BILLING_PROVIDER ?? 'mock',
    // Fail closed in production: an unset secret makes every webhook verify fail.
    webhookSecret:
      process.env.BILLING_WEBHOOK_SECRET ??
      ((process.env.NODE_ENV ?? 'development') === 'production' ? '' : 'dev-only-webhook-secret'),
    keyId: process.env.BILLING_KEY_ID ?? '',
    keySecret: process.env.BILLING_KEY_SECRET ?? '',
  },
  ai: {
    provider: process.env.AI_PROVIDER ?? 'mock',
    apiKey: process.env.AI_API_KEY ?? '',
    model: process.env.AI_MODEL ?? '',
  },
  crawler: {
    timeoutMs: Number(process.env.CRAWL_TIMEOUT_MS ?? 15000),
    maxPages: Number(process.env.CRAWL_MAX_PAGES ?? 5),
    userAgent:
      process.env.CRAWL_USER_AGENT ??
      'FlowPilotAuditBot/0.1 (+https://github.com/your-handle/flowpilot)',
  },
  cronEnabled: (process.env.CRON_ENABLED ?? 'true') !== 'false',
  cronSecret: process.env.CRON_SECRET ?? '',
  // Comma separated. Accounts signing up with these addresses get the admin role.
  adminEmails: (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean),
};
