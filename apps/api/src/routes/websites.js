import { Router } from 'express';
import { env } from '../config/env.js';
import { Website } from '../data/models/Website.js';
import { AuditRun } from '../data/models/AuditRun.js';
import { parseSiteUrl, domainResolves, siteResponds } from '../services/urlCheck.js';
import { assertCanAddWebsite } from '../services/billingService.js';
import { mongoBillingStore } from '../services/billingStore.js';
import { normalizeScheduleMinutes } from '../domain/plans.js';
import { badRequest, conflict, notFound, forbidden } from '../lib/httpError.js';
import { requireDb } from '../middleware/ensureDb.js';

export const websitesRouter = Router();

// Every route below touches MongoDB, so the connection is ensured per request.
websitesRouter.use(requireDb);

async function planFor(userId) {
  const subscription = await mongoBillingStore.findSubscriptionByUserId(userId);
  return subscription?.plan ?? 'free';
}

function publicWebsite(website) {
  return {
    id: String(website._id),
    url: website.url,
    domain: website.domain,
    label: website.label,
    status: website.status,
    scheduleMinutes: website.scheduleMinutes,
    nextRunAt: website.nextRunAt,
    lastRunAt: website.lastRunAt,
    lastRunStatus: website.lastRunStatus,
    createdAt: website.createdAt,
  };
}

websitesRouter.get('/', async (req, res, next) => {
  try {
    const websites = await Website.find({ userId: req.auth.sub }).sort({ createdAt: 1 }).lean();
    const withScores = await Promise.all(
      websites.map(async (website) => {
        const lastRun = await AuditRun.findOne({ websiteId: website._id, status: 'success' })
          .sort({ finishedAt: -1 })
          .select('report.overallScore finishedAt')
          .lean();
        return {
          ...publicWebsite(website),
          lastScore: lastRun?.report?.overallScore ?? null,
          lastReportAt: lastRun?.finishedAt ?? null,
        };
      }),
    );
    res.json({ websites: withScores, plan: await planFor(req.auth.sub) });
  } catch (error) {
    next(error);
  }
});

websitesRouter.post('/', async (req, res, next) => {
  try {
    const { url, label, scheduleMinutes } = req.body ?? {};
    const parsed = parseSiteUrl(url);
    if (!parsed.ok) throw badRequest(parsed.reason);

    const hostname = new URL(parsed.url).hostname;
    if (!(await domainResolves(hostname))) {
      throw badRequest('That domain does not resolve. Check the address and try again');
    }
    const probe = await siteResponds(parsed.url, {
      timeoutMs: env.crawler.timeoutMs,
      userAgent: env.crawler.userAgent,
    });
    if (!probe.ok) {
      throw badRequest(`That site answered with HTTP ${probe.status}, so it cannot be audited right now`);
    }

    await assertCanAddWebsite(mongoBillingStore, req.auth.sub);
    const plan = await planFor(req.auth.sub);
    const minutes = normalizeScheduleMinutes(plan, scheduleMinutes);

    const existing = await Website.findOne({ userId: req.auth.sub, url: parsed.url }).lean();
    if (existing) throw conflict('You are already auditing that website');

    const website = await Website.create({
      userId: req.auth.sub,
      url: parsed.url,
      domain: hostname,
      label: typeof label === 'string' ? label.trim().slice(0, 80) : undefined,
      scheduleMinutes: minutes,
      nextRunAt: new Date(Date.now() + minutes * 60_000),
      verifiedAt: new Date(),
    });

    res.status(201).json({ website: publicWebsite(website.toObject()) });
  } catch (error) {
    next(error);
  }
});

websitesRouter.get('/:id', async (req, res, next) => {
  try {
    const website = await Website.findById(req.params.id).lean();
    if (!website) throw notFound('Website not found');
    if (String(website.userId) !== req.auth.sub) throw forbidden('That website belongs to another account');

    const runs = await AuditRun.find({ websiteId: website._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    res.json({
      website: publicWebsite(website),
      plan: await planFor(req.auth.sub),
      runs: runs.map((run) => ({
        id: String(run._id),
        status: run.status,
        trigger: run.trigger,
        attempt: run.attempt,
        startedAt: run.startedAt,
        finishedAt: run.finishedAt,
        failureReason: run.failureReason,
        overallScore: run.report?.overallScore ?? null,
        aiSuggestions: run.aiSuggestions?.items ?? null,
        report: run.report ?? null,
      })),
    });
  } catch (error) {
    next(error);
  }
});

websitesRouter.patch('/:id', async (req, res, next) => {
  try {
    const website = await Website.findById(req.params.id);
    if (!website) throw notFound('Website not found');
    if (String(website.userId) !== req.auth.sub) throw forbidden('That website belongs to another account');

    const { label, scheduleMinutes, status } = req.body ?? {};
    if (typeof label === 'string') website.label = label.trim().slice(0, 80);
    if (scheduleMinutes !== undefined) {
      const plan = await planFor(req.auth.sub);
      website.scheduleMinutes = normalizeScheduleMinutes(plan, scheduleMinutes);
      website.nextRunAt = new Date(Date.now() + website.scheduleMinutes * 60_000);
    }
    if (status === 'active' || status === 'paused') {
      if (status === 'active') await assertCanAddWebsite(mongoBillingStore, req.auth.sub);
      website.status = status;
    }
    await website.save();
    res.json({ website: publicWebsite(website.toObject()) });
  } catch (error) {
    next(error);
  }
});

websitesRouter.delete('/:id', async (req, res, next) => {
  try {
    const website = await Website.findById(req.params.id).lean();
    if (!website) throw notFound('Website not found');
    if (String(website.userId) !== req.auth.sub) throw forbidden('That website belongs to another account');
    await AuditRun.deleteMany({ websiteId: website._id });
    await Website.deleteOne({ _id: website._id });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});
