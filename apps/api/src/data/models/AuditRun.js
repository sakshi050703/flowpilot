import mongoose from 'mongoose';

// One row per audit attempt. `runKey` is the idempotency key:
// websiteId + scheduled slot (or a manual request id). A unique index on it is
// what stops a retry or a duplicate cron tick from creating a second result.
const auditRunSchema = new mongoose.Schema(
  {
    websiteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Website', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    runKey: { type: String, required: true, unique: true },
    trigger: { type: String, enum: ['schedule', 'manual', 'retry'], default: 'schedule' },
    status: { type: String, enum: ['queued', 'running', 'success', 'failed'], default: 'queued', index: true },
    attempt: { type: Number, default: 1 },
    startedAt: { type: Date },
    finishedAt: { type: Date },
    failureReason: { type: String },
    report: {
      overallScore: Number,
      categories: {
        performance: Number,
        seo: Number,
        accessibility: Number,
        content: Number,
      },
      checks: [
        {
          id: String,
          label: String,
          category: String,
          passed: Boolean,
          weight: Number,
          detail: String,
        },
      ],
      pagesCrawled: [String],
    },
    aiSuggestions: {
      provider: String,
      model: String,
      generatedAt: Date,
      items: [
        {
          area: String,
          priority: String,
          title: String,
          why: String,
          action: String,
        },
      ],
      raw: String,
    },
  },
  { timestamps: true },
);

export const AuditRun = mongoose.models.AuditRun ?? mongoose.model('AuditRun', auditRunSchema);
