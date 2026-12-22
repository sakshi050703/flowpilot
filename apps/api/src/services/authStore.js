import { User } from '../data/models/User.js';
import { RefreshToken } from '../data/models/RefreshToken.js';
import { PasswordResetToken } from '../data/models/PasswordResetToken.js';

// Mongo-backed implementation of the store interface authService depends on.
// Tests use an in-memory implementation of the same shape, so the security
// logic is tested without a database.
export const mongoAuthStore = {
  async findUserByEmail(email) {
    return User.findOne({ email: email.toLowerCase() }).lean();
  },
  async findUserById(id) {
    return User.findById(id).lean();
  },
  async createUser(doc) {
    const user = await User.create(doc);
    return user.toObject();
  },
  async updateUser(id, patch) {
    return User.findByIdAndUpdate(id, patch, { new: true }).lean();
  },
  async createRefreshToken(doc) {
    const row = await RefreshToken.create(doc);
    return row.toObject();
  },
  async findRefreshTokenByHash(tokenHash) {
    return RefreshToken.findOne({ tokenHash }).lean();
  },
  async updateRefreshToken(id, patch) {
    return RefreshToken.findByIdAndUpdate(id, patch, { new: true }).lean();
  },
  async revokeFamily(familyId, at) {
    await RefreshToken.updateMany({ familyId, revokedAt: null }, { revokedAt: at });
  },
  async revokeAllForUser(userId, at) {
    await RefreshToken.updateMany({ userId, revokedAt: null }, { revokedAt: at });
  },
  async createResetToken(doc) {
    const row = await PasswordResetToken.create(doc);
    return row.toObject();
  },
  async findResetTokenByHash(tokenHash) {
    return PasswordResetToken.findOne({ tokenHash }).lean();
  },
  async updateResetToken(id, patch) {
    return PasswordResetToken.findByIdAndUpdate(id, patch, { new: true }).lean();
  },
};
