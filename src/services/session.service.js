import {
  createSession,
  findSessionById,
  updateSessionById,
} from "../repositories/session.repository.js";
import { hashToken, verifyRefreshToken } from "./token.service.js";

const createHttpError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

const ROTATED_TOKEN_GRACE_MS = 20 * 1000;

const createUserSession = async ({
  userId,
  sessionId,
  refreshToken,
  userAgent = null,
  ip = null,
  expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
}) => {
  if (!userId || !sessionId || !refreshToken) {
    throw createHttpError(
      "User id, session id, and refresh token are required",
      400,
    );
  }

  return createSession({
    userId,
    sessionId,
    refreshTokenHash: hashToken(refreshToken),
    userAgent,
    ip,
    expiresAt,
  });
};

const rotateUserSession = async ({
  oldSessionId,
  newSessionId,
  userId,
  refreshToken,
  userAgent = null,
  ip = null,
  expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
}) => {
  if (!oldSessionId || !newSessionId || !userId || !refreshToken) {
    throw createHttpError(
      "Old session id, new session id, user id, and refresh token are required",
      400,
    );
  }

  const newSession = await createSession({
    userId,
    sessionId: newSessionId,
    refreshTokenHash: hashToken(refreshToken),
    userAgent,
    ip,
    expiresAt,
  });

  await updateSessionById(oldSessionId, {
    revokedAt: new Date(),
    replacedBySessionId: newSessionId,
    lastSeenAt: new Date(),
  });

  return newSession;
};

const revokeUserSession = async (sessionId) => {
  if (!sessionId) {
    throw createHttpError("Session id is required", 400);
  }

  return updateSessionById(sessionId, {
    revokedAt: new Date(),
  });
};

const validateSession = async (refreshToken) => {
  if (!refreshToken) {
    throw createHttpError("Refresh token is required", 401);
  }

  const payload = verifyRefreshToken(refreshToken);
  const session = await findSessionById(payload.sessionId);

  if (!session) {
    throw createHttpError("Session not found", 401);
  }

  if (session.revokedAt && session.replacedBySessionId) {
    const revokedAgeMs = Date.now() - session.revokedAt.getTime();

    if (revokedAgeMs < ROTATED_TOKEN_GRACE_MS) {
      throw createHttpError("Refresh token recently rotated", 409);
    }
    await revokeSessionChain(session.replacedBySessionId);
    throw createHttpError("Refresh token reuse detected", 401);
  }

  if (session.revokedAt || session.expiresAt <= new Date()) {
    throw createHttpError("Session not found or inactive", 401);
  }

  if (session.userId.toString() !== payload.userId) {
    throw createHttpError("Session user mismatch", 401);
  }

  if (session.refreshTokenHash !== hashToken(refreshToken)) {
    await revokeUserSession(payload.sessionId);
    throw createHttpError("Refresh token mismatch", 401);
  }

  return session;
};

const revokeSessionChain = async (sessionId) => {
  let currentSessionId = sessionId;

  while (currentSessionId) {
    const session = await findSessionById(currentSessionId);

    if (!session) {
      break;
    }

    if (!session.revokedAt) {
      await updateSessionById(currentSessionId, {
        revokedAt: new Date(),
      });
    }

    currentSessionId = session.replacedBySessionId;
  }
};

export {
  createUserSession,
  revokeUserSession,
  revokeSessionChain,
  rotateUserSession,
  validateSession,
};
