import { Subscription } from '../data/models/Subscription.js';
import { User } from '../data/models/User.js';
import { Website } from '../data/models/Website.js';

// Mongo-backed implementation of the store interface billingService depends on.
// Tests use an in-memory implementation with the same shape.
export const mongoBillingStore = {
  async findSubscriptionByUserId(userId) {
    return Subscription.findOne({ userId }).lean();
  },
  async saveSubscription(doc) {
    const saved = await Subscription.findOneAndUpdate(
      { userId: doc.userId },
      { $set: { ...doc, userId: doc.userId } },
      { new: true, upsert: true },
    ).lean();
    return saved;
  },
  async setUserPlan(userId, plan) {
    await User.updateOne({ _id: userId }, { $set: { plan } });
  },
  async listWebsitesByUserId(userId) {
    return Website.find({ userId }).lean();
  },
  async setWebsiteStatus(websiteId, status) {
    await Website.updateOne({ _id: websiteId }, { $set: { status } });
  },
};
