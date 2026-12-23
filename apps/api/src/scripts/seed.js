import { ensureDb } from '../data/connect.js';
import { User } from '../data/models/User.js';
import { Website } from '../data/models/Website.js';
import { AuditRun } from '../data/models/AuditRun.js';
import { Subscription } from '../data/models/Subscription.js';
import { hashPassword } from '../services/authService.js';
import { runAudit } from '../services/auditService.js';
import { generateSuggestions } from '../services/aiService.js';
import { logger } from '../lib/logger.js';

// Seeds a reviewer account and an admin account, plus one finished audit so the
// dashboard has something to show before anyone clicks anything.
const DEMO_EMAIL = process.env.SEED_DEMO_EMAIL ?? 'demo@flowpilot.dev';
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD;
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'admin@flowpilot.dev';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD;
const DEMO_SITES = (process.env.SEED_SITES ?? 'https://example.com,https://www.iana.org').split(',');

if (!DEMO_PASSWORD || !ADMIN_PASSWORD) {
  console.error('Set SEED_DEMO_PASSWORD and SEED_ADMIN_PASSWORD before seeding');
  process.exit(1);
}

async function upsertUser({ email, password, role, plan }) {
  const passwordHash = await hashPassword(password);
  const existing = await User.findOne({ email });
  if (existing) {
    existing.passwordHash = passwordHash;
    existing.role = role;
    existing.plan = plan;
    existing.disabled = false;
    await existing.save();
    return existing;
  }
  return User.create({ email, passwordHash, role, plan });
}

async function main() {
  await ensureDb();

  const admin = await upsertUser({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, role: 'admin', plan: 'free' });
  const demo = await upsertUser({ email: DEMO_EMAIL, password: DEMO_PASSWORD, role: 'user', plan: 'pro' });

  await Subscription.findOneAndUpdate(
    { userId: demo._id },
    {
      $set: {
        userId: demo._id,
        provider: 'mock',
        plan: 'pro',
        status: 'active',
        providerSubscriptionId: 'sub_seed_pro',
        periodEnd: new Date(Date.now() + 30 * 86_400_000),
      },
    },
    { upsert: true },
  );

  for (const [index, url] of DEMO_SITES.entries()) {
    const trimmed = url.trim();
    if (!trimmed) continue;
    const hostname = new URL(trimmed).hostname;
    const website = await Website.findOneAndUpdate(
      { userId: demo._id, url: trimmed },
      {
        $set: {
          userId: demo._id,
          url: trimmed,
          domain: hostname,
          label: hostname.replace(/^www\./, ''),
          status: 'active',
          scheduleMinutes: 60,
          nextRunAt: new Date(Date.now() + (index + 1) * 3600_000),
          verifiedAt: new Date(),
        },
      },
      { upsert: true, new: true },
    );

    const runKey = `${website._id}:seed`;
    const already = await AuditRun.findOne({ runKey });
    if (already) continue;

    try {
      const { report } = await runAudit(trimmed);
      let aiSuggestions;
      try {
        aiSuggestions = await generateSuggestions(report);
      } catch (error) {
        logger.warn('seed: ai suggestions skipped', { reason: error.message });
      }
      await AuditRun.create({
        websiteId: website._id,
        userId: demo._id,
        runKey,
        trigger: 'manual',
        status: 'success',
        attempt: 1,
        startedAt: new Date(),
        finishedAt: new Date(),
        report,
        ...(aiSuggestions ? { aiSuggestions } : {}),
      });
      await Website.updateOne(
        { _id: website._id },
        { $set: { lastRunAt: new Date(), lastRunStatus: 'success' } },
      );
      logger.info('seed: audit stored', { url: trimmed, score: report.overallScore });
    } catch (error) {
      logger.warn('seed: audit failed, site kept without a report', { url: trimmed, reason: error.message });
    }
  }

  console.log(`seeded admin ${admin.email} and demo ${demo.email} with ${DEMO_SITES.length} site(s)`);
  process.exit(0);
}

main().catch((error) => {
  console.error('seed failed', error.message);
  process.exit(1);
});
