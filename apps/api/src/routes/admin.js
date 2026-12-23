import { Router } from 'express';
import { User } from '../data/models/User.js';
import { Website } from '../data/models/Website.js';
import { AuditRun } from '../data/models/AuditRun.js';
import { RefreshToken } from '../data/models/RefreshToken.js';
import { notFound, badRequest } from '../lib/httpError.js';
import { requireDb } from '../middleware/ensureDb.js';

export const adminRouter = Router();

// Every route below touches MongoDB, so the connection is ensured per request.
adminRouter.use(requireDb);

adminRouter.get('/users', async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit ?? 50), 100);
    const users = await User.find().sort({ createdAt: -1 }).limit(limit).lean();
    const rows = await Promise.all(
      users.map(async (user) => ({
        id: String(user._id),
        email: user.email,
        name: user.name,
        role: user.role,
        plan: user.plan,
        disabled: user.disabled,
        createdAt: user.createdAt,
        websiteCount: await Website.countDocuments({ userId: user._id }),
        lastRunAt: (await AuditRun.findOne({ userId: user._id }).sort({ createdAt: -1 }).select('createdAt').lean())
          ?.createdAt ?? null,
      })),
    );
    res.json({ users: rows });
  } catch (error) {
    next(error);
  }
});

adminRouter.post('/users/:id/disable', async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) throw notFound('User not found');
    if (String(user._id) === req.auth.sub) throw badRequest('You cannot disable your own admin account');
    user.disabled = true;
    await user.save();
    await RefreshToken.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date() });
    res.json({ ok: true, disabled: true });
  } catch (error) {
    next(error);
  }
});

adminRouter.post('/users/:id/enable', async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) throw notFound('User not found');
    user.disabled = false;
    await user.save();
    res.json({ ok: true, disabled: false });
  } catch (error) {
    next(error);
  }
});

adminRouter.get('/runs', async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit ?? 50), 100);
    const runs = await AuditRun.find()
      .sort({ createdAt: -1 })
      .limit(limit)
      .select('websiteId userId status attempt createdAt finishedAt failureReason report.overallScore')
      .lean();
    res.json({ runs });
  } catch (error) {
    next(error);
  }
});
