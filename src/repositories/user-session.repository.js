import { UserSession } from "../models/user-session.model.js";

const createUserSession = (payload, options = {}) =>
  UserSession.create([payload], options).then(([doc]) => doc);

const findUserSessionById = (userSessionId, options = {}) =>
  UserSession.findOne({ userSessionId }, null, options);

const findActiveUserSessionById = (userSessionId, options = {}) =>
  UserSession.findOne({
    userSessionId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  }, null, options);

const findUserSessionsByUserId = (userId, options = {}) =>
  UserSession.find({ userId }, null, options).sort({
    lastSeenAt: -1,
    createdAt: -1,
  });

const updateUserSessionById = (userSessionId, payload, options = {}) =>
  UserSession.findOneAndUpdate({ userSessionId }, payload, {
    new: true,
    ...options,
  });

const revokeUserSessionsByUserId = (
  userId,
  excludeUserSessionId = null,
  options = {},
) => {
  const filter = {
    userId,
    revokedAt: null,
  };

  if (excludeUserSessionId) {
    filter.userSessionId = { $ne: excludeUserSessionId };
  }

  return UserSession.updateMany(
    filter,
    {
      revokedAt: new Date(),
      currentAuthSessionId: null,
    },
    options,
  );
};

export {
  createUserSession,
  findActiveUserSessionById,
  findUserSessionById,
  findUserSessionsByUserId,
  revokeUserSessionsByUserId,
  updateUserSessionById,
};
