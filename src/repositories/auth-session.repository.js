import { AuthSession } from "../models/auth-session.model.js";

const createAuthSession = (payload) => AuthSession.create(payload);

const findAuthSessionById = (sessionId) => AuthSession.findOne({ sessionId });

const findAuthSessionsByUserSessionId = (userSessionId) =>
  AuthSession.find({ userSessionId }).sort({ createdAt: -1 });

const findAuthSessionsByUserId = (userId) =>
  AuthSession.find({ userId }).sort({ createdAt: -1 });

const updateAuthSessionById = (sessionId, payload, options = {}) =>
  AuthSession.findOneAndUpdate({ sessionId }, payload, {
    new: true,
    ...options,
  });

const revokeAuthSessionsByUserSessionId = (userSessionId) =>
  AuthSession.updateMany(
    {
      userSessionId,
      revokedAt: null,
    },
    {
      revokedAt: new Date(),
    },
  );

export {
  createAuthSession,
  findAuthSessionById,
  findAuthSessionsByUserId,
  findAuthSessionsByUserSessionId,
  revokeAuthSessionsByUserSessionId,
  updateAuthSessionById,
};
