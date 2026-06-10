import {
  createUserSession as createUserSessionRecord,
  findActiveUserSessionById,
  findUserSessionById,
  findUserSessionsByUserId,
  revokeUserSessionsByUserId,
  updateUserSessionById,
} from "../repositories/user-session.repository.js";
import {
  createAuthSession as createAuthSessionRecord,
  findAuthSessionById,
  revokeAuthSessionsByUserSessionId,
  updateAuthSessionById,
} from "../repositories/auth-session.repository.js";
import { hashToken, verifyRefreshToken } from "./token.service.js";

const createHttpError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

const ROTATED_TOKEN_GRACE_MS = 20 * 1000;
const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const buildExpiresAt = (expiresAt = new Date(Date.now() + DEFAULT_SESSION_TTL_MS)) =>
  expiresAt;

const createUserSession = async ({
  userId,
  userSessionId,
  currentAuthSessionId = null,
  userAgent = null,
  deviceName = null,
  ipAddress = null,
  location = {},
  expiresAt = buildExpiresAt(),
}) => {
  if (!userId || !userSessionId) {
    throw createHttpError("User id and user session id are required", 400);
  }

  return createUserSessionRecord({
    userId,
    userSessionId,
    currentAuthSessionId,
    userAgent,
    deviceName,
    ipAddress,
    city: location.city ?? null,
    region: location.region ?? null,
    country: location.country ?? null,
    expiresAt,
  });
};

const createAuthSession = async ({
  userId,
  userSessionId,
  sessionId,
  refreshToken,
  expiresAt = buildExpiresAt(),
}) => {
  if (!userId || !userSessionId || !sessionId || !refreshToken) {
    throw createHttpError(
      "User id, user session id, session id, and refresh token are required",
      400,
    );
  }

  return createAuthSessionRecord({
    userId,
    userSessionId,
    sessionId,
    refreshTokenHash: hashToken(refreshToken),
    expiresAt,
  });
};

const touchUserSession = async ({
  userSessionId,
  authSessionId = null,
  expiresAt = buildExpiresAt(),
}) => {
  if (!userSessionId) {
    throw createHttpError("User session id is required", 400);
  }

  return updateUserSessionById(userSessionId, {
    currentAuthSessionId: authSessionId,
    lastSeenAt: new Date(),
    expiresAt,
  });
};

const rotateAuthSession = async ({
  oldSessionId,
  newSessionId,
  userId,
  userSessionId,
  refreshToken,
  expiresAt = buildExpiresAt(),
}) => {
  if (
    !oldSessionId ||
    !newSessionId ||
    !userId ||
    !userSessionId ||
    !refreshToken
  ) {
    throw createHttpError(
      "Old session id, new session id, user id, user session id, and refresh token are required",
      400,
    );
  }

  const newAuthSession = await createAuthSessionRecord({
    userId,
    userSessionId,
    sessionId: newSessionId,
    refreshTokenHash: hashToken(refreshToken),
    expiresAt,
  });

  await updateAuthSessionById(oldSessionId, {
    revokedAt: new Date(),
    replacedBySessionId: newSessionId,
    lastSeenAt: new Date(),
  });

  const userSession = await touchUserSession({
    userSessionId,
    authSessionId: newSessionId,
    expiresAt,
  });

  return { authSession: newAuthSession, userSession };
};

const revokeAuthSessionChain = async (sessionId) => {
  let currentSessionId = sessionId;

  while (currentSessionId) {
    const authSession = await findAuthSessionById(currentSessionId);

    if (!authSession) {
      break;
    }

    if (!authSession.revokedAt) {
      await updateAuthSessionById(currentSessionId, {
        revokedAt: new Date(),
      });
    }

    currentSessionId = authSession.replacedBySessionId;
  }
};

const revokeUserSession = async (userSessionId) => {
  if (!userSessionId) {
    throw createHttpError("User session id is required", 400);
  }

  const userSession = await updateUserSessionById(userSessionId, {
    revokedAt: new Date(),
    currentAuthSessionId: null,
  });

  await revokeAuthSessionsByUserSessionId(userSessionId);

  return userSession;
};

const revokeOtherUserSessions = async ({ userId, currentUserSessionId }) => {
  if (!userId || !currentUserSessionId) {
    throw createHttpError(
      "User id and current user session id are required",
      400,
    );
  }

  const sessions = await findUserSessionsByUserId(userId);
  const sessionsToRevoke = sessions.filter(
    (session) =>
      session.userSessionId !== currentUserSessionId && session.revokedAt === null,
  );

  await revokeUserSessionsByUserId(userId, currentUserSessionId);

  for (const session of sessionsToRevoke) {
    await revokeAuthSessionsByUserSessionId(session.userSessionId);
  }

  return {
    revokedCount: sessionsToRevoke.length,
  };
};

const validateAuthSession = async (refreshToken) => {
  if (!refreshToken) {
    throw createHttpError("Refresh token is required", 401);
  }

  const payload = verifyRefreshToken(refreshToken);
  const authSession = await findAuthSessionById(payload.sessionId);

  if (!authSession) {
    throw createHttpError("Session not found", 401);
  }

  const userSessionId = payload.userSessionId ?? authSession.userSessionId;
  const userSession = await findUserSessionById(userSessionId);

  if (!userSession) {
    throw createHttpError("User session not found", 401);
  }

  if (userSession.userId.toString() !== payload.userId) {
    throw createHttpError("Session user mismatch", 401);
  }

  if (authSession.userSessionId !== userSession.userSessionId) {
    throw createHttpError("Session chain mismatch", 401);
  }

  if (userSession.revokedAt || userSession.expiresAt <= new Date()) {
    throw createHttpError("User session not found or inactive", 401);
  }

  if (authSession.revokedAt && authSession.replacedBySessionId) {
    const revokedAgeMs = Date.now() - authSession.revokedAt.getTime();

    if (revokedAgeMs < ROTATED_TOKEN_GRACE_MS) {
      throw createHttpError("Refresh token recently rotated", 409);
    }

    await revokeAuthSessionChain(authSession.replacedBySessionId);
    await revokeUserSession(userSession.userSessionId);
    throw createHttpError("Refresh token reuse detected", 401);
  }

  if (authSession.revokedAt || authSession.expiresAt <= new Date()) {
    throw createHttpError("Session not found or inactive", 401);
  }

  if (authSession.refreshTokenHash !== hashToken(refreshToken)) {
    await revokeAuthSessionChain(payload.sessionId);
    await revokeUserSession(userSession.userSessionId);
    throw createHttpError("Refresh token mismatch", 401);
  }

  return { payload, authSession, userSession };
};

const getUserSessionIdFromAuthSessionId = async (sessionId) => {
  if (!sessionId) {
    throw createHttpError("Session id is required", 400);
  }

  const authSession = await findAuthSessionById(sessionId);

  if (!authSession) {
    throw createHttpError("Session not found", 404);
  }

  return authSession.userSessionId;
};

const getUserSessionById = async (userSessionId) => {
  if (!userSessionId) {
    throw createHttpError("User session id is required", 400);
  }

  return findUserSessionById(userSessionId);
};

const getActiveUserSessionById = async (userSessionId) => {
  if (!userSessionId) {
    throw createHttpError("User session id is required", 400);
  }

  return findActiveUserSessionById(userSessionId);
};

const getUserSessions = async (userId) => {
  if (!userId) {
    throw createHttpError("User id is required", 400);
  }

  return findUserSessionsByUserId(userId);
};

export {
  createAuthSession,
  createUserSession,
  getUserSessionIdFromAuthSessionId,
  getActiveUserSessionById,
  getUserSessionById,
  getUserSessions,
  revokeAuthSessionChain,
  revokeOtherUserSessions,
  revokeUserSession,
  rotateAuthSession,
  touchUserSession,
  validateAuthSession,
};
