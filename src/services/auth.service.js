import crypto from "crypto";

const createHttpError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

const createAuthService = ({
  userRepository,
  sessionRepository,
  verificationTokenRepository,
  tokenService,
  sessionService,
  hashService,
}) => {
  const registerUser = async ({ name, email, password }) => {
    const existingUser = await userRepository.findUserByEmail(email);
    if (existingUser) {
      throw createHttpError("Email already in use", 409);
    }

    const hashedPassword = await hashService.hashValue(password);
    const { token: verificationOtp, tokenHash } = tokenService.createOtpToken();

    const user = await userRepository.createUser({
      name,
      email,
      password: hashedPassword,
    });

    await verificationTokenRepository.createVerificationToken({
      userId: user.id,
      purpose: "verify_email",
      tokenHash,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    });

    return {
      user,
      verificationOtp,
    };
  };

  const loginUser = async ({ email, password }) => {
    const user = await userRepository.findUserByEmailWithPassword(email);
    if (!user) {
      throw createHttpError("Invalid credentials", 401);
    }

    const isPasswordValid = await hashService.compareHash(
      password,
      user.password,
    );
    if (!isPasswordValid) {
      throw createHttpError("Invalid credentials", 401);
    }

    const sessionId = crypto.randomUUID();

    const accessToken = tokenService.signAccessToken({
      userId: user.id,
      sessionId,
    });
    const refreshToken = tokenService.signRefreshToken({
      userId: user.id,
      sessionId,
    });

    await sessionService.createUserSession({
      userId: user.id,
      sessionId,
      refreshToken,
    });

    const sanitizedUser = user.toObject();
    delete sanitizedUser.password;

    return { accessToken, refreshToken, user: sanitizedUser };
  };

  const refreshUserSession = async ({ refreshToken }) => {
    if (!refreshToken) {
      throw createHttpError("Refresh token is required", 401);
    }

    const payload = tokenService.verifyRefreshToken(refreshToken);
    await sessionService.validateSession(refreshToken);
    const user = await userRepository.findUserById(payload.userId);

    if (!user) {
      await sessionService.revokeUserSession(payload.sessionId);
      throw createHttpError("User not found", 404);
    }

    const newSessionId = crypto.randomUUID();
    const newAccessToken = tokenService.signAccessToken({
      userId: user.id,
      sessionId: newSessionId,
    });
    const newRefreshToken = tokenService.signRefreshToken({
      userId: user.id,
      sessionId: newSessionId,
    });

    await sessionService.rotateUserSession({
      oldSessionId: payload.sessionId,
      newSessionId,
      userId: user.id,
      refreshToken: newRefreshToken,
    });

    return { accessToken: newAccessToken, refreshToken: newRefreshToken };
  };

  const logoutUser = async ({ accessToken, refreshToken }) => {
    if (!refreshToken) {
      throw createHttpError("Refresh token is required", 401);
    }

    const payload = tokenService.verifyRefreshToken(refreshToken);

    await sessionService.revokeUserSession(payload.sessionId);
  };

  return {
    loginUser,
    registerUser,
    refreshUserSession,
    logoutUser,
  };
};

export { createAuthService };
