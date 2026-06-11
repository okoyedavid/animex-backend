import crypto from "crypto";

import * as sessionService from "../services/session.service.js";
import * as tokenService from "../services/token.service.js";
import * as authProviderRepository from "../repositories/authProvider.repository.js";
import * as verificationTokenRepository from "../repositories/verificationToken.repository.js";
import * as userRepository from "../repositories/user.repository.js";
import { env } from "../config/env.js";
import * as hashService from "../utils/hash.js";
import { createAuthService } from "../services/auth.service.js";
import { emailService } from "../services/email.service.js";
import { createVerificationService } from "../services/verification.service.js";
import {
  clearAuthCookies,
  clearOAuthStateCookie,
  setAuthCookies,
  setOAuthStateCookie,
} from "../utils/cookie.js";
import { asyncHandler } from "../utils/async-handler.js";
import {
  uploadToCloudinary,
  validateImageBuffer,
} from "../utils/cloudinary.js";
import { getRequestMetadata } from "../utils/request-metadata.js";
import { recordSecurityEvent } from "../services/security-event.service.js";

const verificationService = createVerificationService({
  verificationTokenRepository,
  userRepository,
  tokenService,
  emailService,
});

const authService = createAuthService({
  authProviderRepository,
  userRepository,
  tokenService,
  sessionService,
  hashService,
  verificationService,
});

const getRequestContext = async (req) => {
  const requestMetadata = getRequestMetadata(req);
  const location = await authService.getLocationFromIp(
    requestMetadata.ipAddress,
  );

  return {
    requestMetadata,
    location,
  };
};

const recordEventSafely = async (payload) => {
  try {
    await recordSecurityEvent(payload);
  } catch (error) {
    console.error("Failed to write security audit event", error);
  }
};

const maskEmail = (email) => {
  if (!email || !email.includes("@")) {
    return null;
  }

  const [localPart, domain] = email.split("@");
  return `${localPart.slice(0, 1)}***@${domain}`;
};

const login = asyncHandler(async (req, res) => {
  const { requestMetadata, location } = await getRequestContext(req);
  const { email, password } = req.validatedBody;
  let result;

  try {
    result = await authService.loginUser({
      email,
      password,
      requestMetadata,
      location,
    });
  } catch (error) {
    const attemptedUser = await userRepository
      .findUserByEmail(email)
      .catch(() => null);

    await recordEventSafely({
      eventType: "auth.login.failed",
      category: "authentication",
      outcome: "failure",
      severity: "warning",
      userId: attemptedUser?.id ?? null,
      email,
      requestMetadata,
      location,
      reason: error.statusCode === 401 ? "invalid_credentials" : "login_failed",
    });
    throw error;
  }

  const { user, accessToken, refreshToken, userSession } = result;

  setAuthCookies(res, { accessToken, refreshToken });

  await recordEventSafely({
    eventType: "auth.login.succeeded",
    category: "authentication",
    outcome: "success",
    userId: user.id,
    email,
    userSessionId: userSession.userSessionId,
    authSessionId: userSession.currentAuthSessionId,
    requestMetadata,
    location,
    notification: {
      title: "New login detected",
      message: `A login was detected from ${requestMetadata.deviceName ?? "an unknown device"}.`,
    },
  });

  return res.status(200).json({
    message: "Login successful",
    user,
    userSession,
  });
});

const register = asyncHandler(async (req, res) => {
  const { requestMetadata, location } = await getRequestContext(req);
  const { name, email, password } = req.validatedBody;
  const { user } = await authService.registerUser({
    name,
    email,
    password,
    requestMetadata,
    location,
  });

  await recordEventSafely({
    eventType: "account.email_verification.requested",
    category: "account",
    outcome: "success",
    userId: user.id,
    email,
    requestMetadata,
    location,
  });

  return res.status(201).json({
    message: "User registered successfully. Check your email for the OTP.",
    user,
  });
});

const verifyEmailChange = asyncHandler(async (req, res) => {
  const { otp } = req.validatedBody;
  const previousUser = await userRepository.findUserById(req.user.id);
  let updatedUser;

  try {
    updatedUser = await authService.confirmEmailChange({
      userId: req.user.id,
      token: otp,
    });
  } catch (error) {
    await recordEventSafely({
      eventType: "account.email_change.failed",
      category: "account",
      outcome: "failure",
      severity: "warning",
      userId: req.user.id,
      userSessionId: req.user.userSessionId,
      authSessionId: req.user.sessionId,
      requestMetadata: getRequestMetadata(req),
      reason: "invalid_or_expired_verification_code",
    });
    throw error;
  }

  await recordEventSafely({
    eventType: "account.email_change.succeeded",
    category: "account",
    outcome: "success",
    userId: req.user.id,
    email: updatedUser.email,
    userSessionId: req.user.userSessionId,
    authSessionId: req.user.sessionId,
    requestMetadata: getRequestMetadata(req),
    changes: {
      fields: ["email"],
      before: { emailMasked: maskEmail(previousUser?.email) },
      after: { emailMasked: maskEmail(updatedUser.email) },
    },
    notification: {
      title: "Email address changed",
      message: "Your account email address was changed.",
      severity: "warning",
    },
  });

  return res.status(200).json({
    message: "Email verified and changed successfully",
    user: updatedUser,
  });
});

const verifyEmail = asyncHandler(async (req, res) => {
  const { email, otp } = req.validatedBody;
  const user = await userRepository.findUserByEmail(email);

  if (!user) {
    await recordEventSafely({
      eventType: "account.email_verification.failed",
      category: "account",
      outcome: "failure",
      severity: "warning",
      email,
      requestMetadata: getRequestMetadata(req),
      reason: "invalid_or_expired_verification_code",
    });
    const error = new Error("User not found");
    error.statusCode = 404;
    throw error;
  }

  let verifiedUser;

  try {
    verifiedUser = await verificationService.verifyUserToken({
      userId: user.id,
      token: otp,
    });
  } catch (error) {
    await recordEventSafely({
      eventType: "account.email_verification.failed",
      category: "account",
      outcome: "failure",
      severity: "warning",
      userId: user.id,
      email,
      requestMetadata: getRequestMetadata(req),
      reason: "invalid_or_expired_verification_code",
    });
    throw error;
  }

  await recordEventSafely({
    eventType: "account.email_verification.succeeded",
    category: "account",
    outcome: "success",
    userId: user.id,
    email,
    requestMetadata: getRequestMetadata(req),
  });

  return res.status(200).json({
    message: "Email verified successfully",
    user: verifiedUser,
  });
});

const changeEmail = asyncHandler(async (req, res) => {
  const { newEmail } = req.validatedBody;
  await authService.sendNewEmailCode({
    userId: req.user.id,
    newEmail,
  });

  await recordEventSafely({
    eventType: "account.email_change.requested",
    category: "account",
    outcome: "success",
    userId: req.user.id,
    email: newEmail,
    userSessionId: req.user.userSessionId,
    authSessionId: req.user.sessionId,
    requestMetadata: getRequestMetadata(req),
  });

  return res.status(201).json({
    message: "OTP sent successfully. Check your new email for the OTP.",
  });
});

const resendEmail = asyncHandler(async (req, res) => {
  const { email } = req.validatedBody;
  await authService.resendEmail({ email });

  const user = await userRepository.findUserByEmail(email);
  await recordEventSafely({
    eventType: "account.email_verification.requested",
    category: "account",
    outcome: "success",
    userId: user?.id ?? null,
    email,
    requestMetadata: getRequestMetadata(req),
  });

  return res
    .status(201)
    .json({ message: "Email sent successfully!", user: [] });
});

const refresh = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;
  const { requestMetadata, location } = await getRequestContext(req);

  const {
    accessToken,
    refreshToken: newRefreshToken,
    userSession,
  } = await authService.refreshUserSession({
    refreshToken,
    requestMetadata,
    location,
  });

  setAuthCookies(res, {
    accessToken,
    refreshToken: newRefreshToken,
  });

  return res.status(200).json({
    message: "Session refreshed successfully",
    userSession,
  });
});

const logout = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;
  let payload = null;

  if (refreshToken) {
    try {
      payload = tokenService.verifyRefreshToken(refreshToken);
    } catch (_error) {
      payload = null;
    }
    await authService.logoutUser({ refreshToken });
  }

  clearAuthCookies(res);

  if (payload?.userId) {
    await recordEventSafely({
      eventType: "auth.logout",
      category: "authentication",
      outcome: "success",
      userId: payload.userId,
      userSessionId: payload.userSessionId,
      authSessionId: payload.sessionId,
      requestMetadata: getRequestMetadata(req),
    });
  }

  return res.status(200).json({
    message: "Logout successful",
  });
});

const getMe = asyncHandler(async (req, res) => {
  const user = await userRepository.findUserById(req.user.id);

  return res.status(200).json({
    user,
  });
});

const getMySessions = asyncHandler(async (req, res) => {
  const requestMetadata = getRequestMetadata(req);
  const sessions = await sessionService.getUserSessions(req.user.id);
  const currentSessionId = req.user.userSessionId ?? null;
  const currentIpAddress = requestMetadata.ipAddress;

  const formattedSessions = sessions.map((session) => {
    const sessionData = session.toJSON();

    return {
      ...sessionData,
      isCurrentSession: sessionData.userSessionId === currentSessionId,
      isCurrentIpMatch: currentIpAddress
        ? sessionData.ipAddress === currentIpAddress
        : false,
    };
  });

  return res.status(200).json({
    currentIpAddress,
    message: "session retrieved successfully",
    data: formattedSessions,
    sessions: formattedSessions,
  });
});

const revokeSession = asyncHandler(async (req, res) => {
  const { userSessionId } = req.validatedParams;
  const session = await sessionService.getUserSessionById(userSessionId);

  if (!session || session.userId.toString() !== req.user.id) {
    return res.status(404).json({
      message: "Session not found",
    });
  }

  const revokedSession = await sessionService.revokeUserSession(userSessionId);

  await recordEventSafely({
    eventType: "auth.session.revoked",
    category: "session",
    outcome: "success",
    severity: "warning",
    userId: req.user.id,
    userSessionId,
    authSessionId: req.user.sessionId,
    requestMetadata: getRequestMetadata(req),
    notification: {
      title: "Session revoked",
      message: "A login session was revoked from your account.",
      severity: "warning",
    },
  });

  return res.status(200).json({
    message: "Session revoked successfully",
    userSession: revokedSession,
  });
});

const revokeOtherSessions = asyncHandler(async (req, res) => {
  const result = await sessionService.revokeOtherUserSessions({
    userId: req.user.id,
    currentUserSessionId: req.user.userSessionId,
  });

  await recordEventSafely({
    eventType: "auth.sessions.revoked_all_others",
    category: "session",
    outcome: "success",
    severity: "warning",
    userId: req.user.id,
    userSessionId: req.user.userSessionId,
    authSessionId: req.user.sessionId,
    requestMetadata: getRequestMetadata(req),
    metadata: { revokedCount: result.revokedCount },
    notification: {
      title: "Other sessions revoked",
      message: `${result.revokedCount} other login sessions were revoked.`,
      severity: "warning",
    },
  });

  return res.status(200).json({
    message: "Other sessions revoked successfully",
    ...result,
  });
});

const getProviders = asyncHandler(async (req, res) => {
  const user = await userRepository.findUserByIdWithPassword(req.user.id);

  const providers = await authProviderRepository.findAuthProvidersByUserId(
    req.user.id,
  );

  const googleProvider = providers.find(
    (provider) => provider.provider === "google",
  );
  const githubProvider = providers.find(
    (provider) => provider.provider === "github",
  );

  const connectedProviders = [
    { name: "password", connected: user.password ? true : false },
    { name: "google", connected: googleProvider ? true : false },
    { name: "github", connected: githubProvider ? true : false },
  ];

  return res.status(200).json({
    data: connectedProviders,
  });
});

const disconnectProvider = asyncHandler(async (req, res) => {
  const { provider } = req.validatedParams;
  const userId = req.user.id;

  await authService.deleteProvider({ userId, provider });

  return res.status(200).json({
    message: `${provider} Disconnected Succesfully`,
  });
});

const buildClientRedirectUrl = (params = {}) => {
  const redirectUrl = new URL(env.clientUrl);

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      redirectUrl.searchParams.set(key, value);
    }
  }

  return redirectUrl.toString();
};

const redirectToGoogle = asyncHandler(async (_req, res) => {
  if (!env.googleClientId || !env.googleCallbackUrl) {
    const error = new Error("Google OAuth is not configured");
    error.statusCode = 500;
    throw error;
  }

  const state = crypto.randomBytes(24).toString("hex");
  const authorizeUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");

  authorizeUrl.searchParams.set("client_id", env.googleClientId);
  authorizeUrl.searchParams.set("redirect_uri", env.googleCallbackUrl);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("scope", "openid email profile");
  authorizeUrl.searchParams.set("state", state);

  setOAuthStateCookie(res, "google", state);

  return res.redirect(authorizeUrl.toString());
});

const loginWithGoogleCallback = asyncHandler(async (req, res) => {
  const { code, state } = req.query;
  const storedState = req.cookies?.googleOAuthState;

  clearOAuthStateCookie(res, "google");

  if (!code || typeof code !== "string") {
    return res.redirect(
      buildClientRedirectUrl({ authError: "google_code_missing" }),
    );
  }

  if (
    !state ||
    typeof state !== "string" ||
    !storedState ||
    state !== storedState
  ) {
    return res.redirect(
      buildClientRedirectUrl({ authError: "google_state_invalid" }),
    );
  }

  try {
    const { requestMetadata, location } = await getRequestContext(req);
    const { accessToken, refreshToken } = await authService.loginWithGoogleCode(
      {
        code,
        requestMetadata,
        location,
      },
    );

    setAuthCookies(res, { accessToken, refreshToken });

    return res.redirect(buildClientRedirectUrl({ authProvider: "google" }));
  } catch (_error) {
    console.log(_error);
    return res.redirect(
      buildClientRedirectUrl({ authError: "google_auth_failed" }),
    );
  }
});

const redirectToGitHub = asyncHandler(async (_req, res) => {
  if (!env.githubClientId || !env.githubCallbackUrl) {
    const error = new Error("GitHub OAuth is not configured");
    error.statusCode = 500;
    throw error;
  }

  const state = crypto.randomBytes(24).toString("hex");
  const authorizeUrl = new URL("https://github.com/login/oauth/authorize");

  authorizeUrl.searchParams.set("client_id", env.githubClientId);
  authorizeUrl.searchParams.set("redirect_uri", env.githubCallbackUrl);
  authorizeUrl.searchParams.set("scope", "read:user user:email");
  authorizeUrl.searchParams.set("state", state);

  setOAuthStateCookie(res, "github", state);

  return res.redirect(authorizeUrl.toString());
});

const loginWithGitHub = asyncHandler(async (req, res) => {
  const { code, state } = req.query;
  const storedState = req.cookies?.githubOAuthState;

  clearOAuthStateCookie(res, "github");

  if (!code || typeof code !== "string") {
    return res.redirect(
      buildClientRedirectUrl({ authError: "github_code_missing" }),
    );
  }

  if (
    !state ||
    typeof state !== "string" ||
    !storedState ||
    state !== storedState
  ) {
    return res.redirect(
      buildClientRedirectUrl({ authError: "github_state_invalid" }),
    );
  }

  try {
    const { requestMetadata, location } = await getRequestContext(req);
    const { accessToken, refreshToken } = await authService.loginWithGitHub({
      code,
      requestMetadata,
      location,
    });

    setAuthCookies(res, { accessToken, refreshToken });

    return res.redirect(buildClientRedirectUrl({ authProvider: "github" }));
  } catch (_error) {
    return res.redirect(
      buildClientRedirectUrl({ authError: "github_auth_failed" }),
    );
  }
});

const updateUser = asyncHandler(async (req, res) => {
  try {
    const userId = req.user.id;
    const updateData = {};
    const allowedFields = ["name", "bio", "username"];

    allowedFields.forEach((field) => {
      if (req.validatedBody[field] !== undefined) {
        updateData[field] = req.validatedBody[field];
      }
    });

    if (req.file) {
      await validateImageBuffer(req.file.buffer);

      const result = await uploadToCloudinary(req.file.buffer);
      updateData.avatar = result.secure_url;
    }

    const updatedUser = await userRepository.updateUserById(userId, updateData);

    res.json(updatedUser);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const resetPassword = asyncHandler(async (req, res) => {
  const sessionId = req.user?.sessionId;
  const userSessionId = req.user?.userSessionId;

  const { password, newPassword } = req.validatedBody;
  const { requestMetadata, location } = await getRequestContext(req);

  let result;

  try {
    result = await authService.resetPassword({
      password,
      newPassword,
      sessionId,
      userSessionId,
      userId: req.user.id,
      requestMetadata,
      location,
    });
  } catch (error) {
    await recordEventSafely({
      eventType: "account.password_change.failed",
      category: "account",
      outcome: "failure",
      severity: "warning",
      userId: req.user.id,
      userSessionId,
      authSessionId: sessionId,
      requestMetadata,
      location,
      reason: error.statusCode === 401 ? "invalid_current_password" : "password_change_failed",
    });
    throw error;
  }

  const { accessToken, refreshToken, userSession } = result;

  setAuthCookies(res, {
    accessToken,
    refreshToken,
  });

  await recordEventSafely({
    eventType: "account.password_change.succeeded",
    category: "account",
    outcome: "success",
    severity: "warning",
    userId: req.user.id,
    userSessionId: userSession.userSessionId,
    authSessionId: userSession.currentAuthSessionId,
    requestMetadata,
    location,
    notification: {
      title: "Password changed",
      message: "Your account password was changed successfully.",
      severity: "warning",
    },
  });

  res.status(200).json({
    message: "Password updated succesfully!",
    userSession,
  });
});

export {
  getMe,
  login,
  updateUser,
  resetPassword,
  logout,
  refresh,
  register,
  redirectToGoogle,
  redirectToGitHub,
  verifyEmail,
  loginWithGoogleCallback,
  resendEmail,
  getProviders,
  getMySessions,
  revokeSession,
  revokeOtherSessions,
  changeEmail,
  verifyEmailChange,
  loginWithGitHub,
  disconnectProvider,
};
