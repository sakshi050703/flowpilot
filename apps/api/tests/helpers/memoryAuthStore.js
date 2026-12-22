// In-memory implementation of the store interface authService depends on.
// Same shape as src/services/authStore.js, no database needed.
export function createMemoryAuthStore() {
  let seq = 0;
  const nextId = () => `id_${++seq}`;
  const users = new Map();
  const refreshTokens = [];
  const resetTokens = [];

  const byId = (rows, id) => rows.find((row) => row._id === id);

  return {
    users,
    refreshTokens,
    resetTokens,
    async findUserByEmail(email) {
      return [...users.values()].find((user) => user.email === email) ?? null;
    },
    async findUserById(id) {
      return users.get(id) ?? null;
    },
    async createUser(doc) {
      const user = {
        _id: nextId(),
        role: 'user',
        plan: 'free',
        disabled: false,
        createdAt: new Date(),
        ...doc,
      };
      users.set(user._id, user);
      return user;
    },
    async updateUser(id, patch) {
      const user = users.get(id);
      if (!user) return null;
      Object.assign(user, patch);
      return user;
    },
    async createRefreshToken(doc) {
      const row = { _id: nextId(), revokedAt: null, rotatedAt: null, createdAt: new Date(), ...doc };
      refreshTokens.push(row);
      return row;
    },
    async findRefreshTokenByHash(tokenHash) {
      return refreshTokens.find((row) => row.tokenHash === tokenHash) ?? null;
    },
    async updateRefreshToken(id, patch) {
      const row = byId(refreshTokens, id);
      if (!row) return null;
      Object.assign(row, patch);
      return row;
    },
    async revokeFamily(familyId, at) {
      for (const row of refreshTokens) {
        if (row.familyId === familyId && !row.revokedAt) row.revokedAt = at;
      }
    },
    async revokeAllForUser(userId, at) {
      for (const row of refreshTokens) {
        if (row.userId === userId && !row.revokedAt) row.revokedAt = at;
      }
    },
    async createResetToken(doc) {
      const row = { _id: nextId(), usedAt: null, createdAt: new Date(), ...doc };
      resetTokens.push(row);
      return row;
    },
    async findResetTokenByHash(tokenHash) {
      return resetTokens.find((row) => row.tokenHash === tokenHash) ?? null;
    },
    async updateResetToken(id, patch) {
      const row = byId(resetTokens, id);
      if (!row) return null;
      Object.assign(row, patch);
      return row;
    },
  };
}
