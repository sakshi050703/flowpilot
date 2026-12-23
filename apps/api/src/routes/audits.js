import { Router } from 'express';
import { Website } from '../data/models/Website.js';
import { AuditRun } from '../data/models/AuditRun.js';
import { mongoAuditStore } from '../services/auditStore.js';
import { mongoBillingStore } from '../services/billingStore.js';
import { enqueueRun, processRun } from '../services/auditQueue.js';
import { generateSuggestions } from '../services/aiService.js';
import { notFound, forbidden } from '../lib/httpError.js';
import { requireDb } from '../middleware/ensureDb.js';

export const auditsRouter = Router();

// Every route below touches MongoDB, so the connection is ensured per request.
auditsRouter.use(requireDb);

async function ownedWebsite(userId, websiteId) {
  const website = await Website.findById(websiteId).lean();
  if (!website) throw notFound('Website not found');
  if (String(website.userId) !== userId) throw forbidden('That website belongs to another account');
  return website;
}

auditsRouter.post('/websites/:id/runs', async (req, res, next) => {
  try {
    const website = await ownedWebsite(req.auth.sub, req.params.id);
    if (website.status === 'paused') {
      return res.status(409).json({ error: { code: 'paused', message: 'Resume this website before running an audit' } });
    }
    const subscription = await mongoBillingStore.findSubscriptionByUserId(req.auth.sub);
    const plan = subscription?.plan ?? 'free';
    const { run, enqueued } = await enqueueRun(mongoAuditStore, {
      website,
      plan,
      slotStart: new Date(),
      trigger: 'manual',
    });

    if (!enqueued) {
      return res.status(200).json({ runId: String(run._id), alreadyQueued: true });
    }

    // Runs inline: serverless hosts stop the process after the response, so a
    // fire-and-forget crawl would be killed half way. A single site audit fits
    // inside the function budget.
    const result = await processRun(mongoAuditStore, run._id, {
      generateSuggestionsFn: generateSuggestions,
    });
    res.status(202).json({ runId: String(run._id), status: result.status, reason: result.reason });
  } catch (error) {
    next(error);
  }
});

auditsRouter.get('/websites/:id/runs', async (req, res, next) => {
  try {
    const website = await ownedWebsite(req.auth.sub, req.params.id);
    const runs = await AuditRun.find({ websiteId: website._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .select('status trigger attempt startedAt finishedAt failureReason report.overallScore')
      .lean();
    res.json({ runs });
  } catch (error) {
    next(error);
  }
});

auditsRouter.get('/runs/:runId', async (req, res, next) => {
  try {
    const run = await AuditRun.findById(req.params.runId).lean();
    if (!run) throw notFound('Run not found');
    if (String(run.userId) !== req.auth.sub && req.auth.role !== 'admin') {
      throw forbidden('That run belongs to another account');
    }
    res.json({ run });
  } catch (error) {
    next(error);
  }
});
