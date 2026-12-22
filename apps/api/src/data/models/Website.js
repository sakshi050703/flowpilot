import mongoose from 'mongoose';

const websiteSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    url: { type: String, required: true },
    domain: { type: String, required: true, index: true },
    label: { type: String },
    status: { type: String, enum: ['active', 'paused'], default: 'active', index: true },
    scheduleMinutes: { type: Number, default: 24 * 60 },
    nextRunAt: { type: Date, index: true },
    lastRunAt: { type: Date },
    lastRunStatus: { type: String, enum: ['queued', 'running', 'success', 'failed'] },
    verifiedAt: { type: Date },
  },
  { timestamps: true },
);

websiteSchema.index({ userId: 1, url: 1 }, { unique: true });

export const Website = mongoose.models.Website ?? mongoose.model('Website', websiteSchema);
