import { AuditRun } from '../data/models/AuditRun.js';
import { Website } from '../data/models/Website.js';
import { User } from '../data/models/User.js';

export const mongoAuditStore = {
  async createRun(doc) {
    try {
      const run = await AuditRun.create(doc);
      return run.toObject();
    } catch (error) {
      if (error.code === 11000) {
        const duplicate = new Error('Run already exists for this slot');
        duplicate.code = 'duplicate_run';
        throw duplicate;
      }
      throw error;
    }
  },
  async claimRun(id) {
    return AuditRun.findOneAndUpdate(
      { _id: id, status: 'queued' },
      { $set: { status: 'running', startedAt: new Date() } },
      { new: true },
    ).lean();
  },
  async saveRunResult(id, patch) {
    return AuditRun.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
  },
  async getWebsite(id) {
    return Website.findById(id).lean();
  },
  async updateWebsite(id, patch) {
    return Website.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
  },
  async getUserPlan(userId) {
    const user = await User.findById(userId).select('plan').lean();
    return user?.plan ?? 'free';
  },
  async listDueWebsites(now, limit) {
    return Website.aggregate([
      { $match: { status: 'active', nextRunAt: { $lte: now } } },
      { $limit: limit },
      {
        $lookup: {
          from: 'users',
          localField: 'userId',
          foreignField: '_id',
          as: 'owner',
        },
      },
      {
        $addFields: {
          plan: { $ifNull: [{ $arrayElemAt: ['$owner.plan', 0] }, 'free'] },
        },
      },
      { $project: { owner: 0 } },
    ]);
  },
  async listStaleRuns(cutoff) {
    return AuditRun.find({ status: 'running', startedAt: { $lt: cutoff } }).lean();
  },
  async listQueuedRuns(limit) {
    return AuditRun.find({
      status: 'queued',
      $or: [{ retryAt: { $exists: false } }, { retryAt: { $lte: new Date() } }],
    })
      .sort({ createdAt: 1 })
      .limit(limit)
      .lean();
  },
};
