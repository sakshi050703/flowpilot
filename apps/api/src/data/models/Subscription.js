import mongoose from 'mongoose';

// Current billing state per user, kept in sync by webhook/callback handling.
// This is the only source of truth for a user's plan.
const subscriptionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    provider: { type: String, required: true },
    plan: { type: String, enum: ['free', 'pro', 'business'], default: 'free' },
    status: {
      type: String,
      enum: ['active', 'past_due', 'cancelled', 'expired', 'pending'],
      default: 'active',
    },
    providerSubscriptionId: { type: String, index: true },
    providerCustomerId: { type: String },
    currentPeriodEnd: { type: Date },
    cancelAtPeriodEnd: { type: Boolean, default: false },
    events: [
      {
        type: { type: String },
        providerEventId: String,
        receivedAt: Date,
        payloadDigest: String,
      },
    ],
  },
  { timestamps: true },
);

// Webhook replay protection: one row per provider event id we have applied.
subscriptionSchema.index({ 'events.providerEventId': 1 });

export const Subscription =
  mongoose.models.Subscription ?? mongoose.model('Subscription', subscriptionSchema);
