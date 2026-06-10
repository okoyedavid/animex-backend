import { UserSession } from "../models/user-session.model.js";

const createUserSession = (payload) => UserSession.create(payload);

const findUserSessionById = (userSessionId) =>
  UserSession.findOne({ userSessionId });

const findActiveUserSessionById = (userSessionId) =>
  UserSession.findOne({
    userSessionId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });

const findUserSessionsByUserId = (userId) =>
  UserSession.find({ userId }).sort({ lastSeenAt: -1, createdAt: -1 });

const updateUserSessionById = (userSessionId, payload, options = {}) =>
  UserSession.findOneAndUpdate({ userSessionId }, payload, {
    new: true,
    ...options,
  });

const revokeUserSessionsByUserId = (userId, excludeUserSessionId = null) => {
  const filter = {
    userId,
    revokedAt: null,
  };

  if (excludeUserSessionId) {
    filter.userSessionId = { $ne: excludeUserSessionId };
  }

  return UserSession.updateMany(filter, {
    revokedAt: new Date(),
    currentAuthSessionId: null,
  });
};

export {
  createUserSession,
  findActiveUserSessionById,
  findUserSessionById,
  findUserSessionsByUserId,
  revokeUserSessionsByUserId,
  updateUserSessionById,
};
