import { AuthSession } from "../models/auth-session.model.js";

const createAuthSession = (payload, options = {}) =>
  AuthSession.create([payload], options).then(([doc]) => doc);

const findAuthSessionById = (sessionId, options = {}) =>
  AuthSession.findOne({ sessionId }, null, options);

const findAuthSessionsByUserSessionId = (userSessionId, options = {}) =>
  AuthSession.find({ userSessionId }, null, options).sort({ createdAt: -1 });

const findAuthSessionsByUserId = (userId, options = {}) =>
  AuthSession.find({ userId }, null, options).sort({ createdAt: -1 });

const updateAuthSessionById = (sessionId, payload, options = {}) =>
  AuthSession.findOneAndUpdate({ sessionId }, payload, {
    new: true,
    ...options,
  });

const revokeAuthSessionsByUserSessionId = (userSessionId, options = {}) =>
  AuthSession.updateMany(
    {
      userSessionId,
      revokedAt: null,
    },
    {
      revokedAt: new Date(),
    },
    options,
  );

export {
  createAuthSession,
  findAuthSessionById,
  findAuthSessionsByUserId,
  findAuthSessionsByUserSessionId,
  revokeAuthSessionsByUserSessionId,
  updateAuthSessionById,
};
