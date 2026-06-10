import { Session } from "../models/session.model.js";

const createSession = (payload) => Session.create(payload);

const findSessionById = (sessionId) => Session.findOne({ sessionId });

const findSessionsByUserId = (userId) =>
  Session.find({ userId })
    .select("-refreshTokenHash")
    .sort({ createdAt: -1 });

const findActiveSessionById = (sessionId) =>
  Session.findOne({
    sessionId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });

const updateSessionById = (sessionId, payload, options = {}) =>
  Session.findOneAndUpdate({ sessionId }, payload, {
    new: true,
    ...options,
  });

export {
  createSession,
  findActiveSessionById,
  findSessionById,
  findSessionsByUserId,
  updateSessionById,
};
