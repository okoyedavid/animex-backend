import crypto from "crypto";

const createHttpError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

const createAuthService = ({
  authProviderRepository,
  userRepository,
  tokenService,
  sessionService,
  hashService,
  verificationService,
}) => {
  const updateUser = async () => {};

  const finalizeOAuthLogin = async ({
    provider,
    providerUserId,
    providerEmail,
    emailVerified,
    fallbackName,
    picture,
  }) => {
    if (!providerEmail || !providerUserId) {
      throw createHttpError(`${provider} account profile is incomplete`, 401);
    }

    if (!emailVerified) {
      throw createHttpError(`${provider} email is not verified`, 401);
    }

    const normalizedProvider = provider.toLowerCase();
    const providerAccount =
      await authProviderRepository.findAuthProviderByProviderIdentity(
        normalizedProvider,
        providerUserId,
      );

    let user = providerAccount
      ? await userRepository.findUserById(providerAccount.userId)
      : await userRepository.findUserByEmail(providerEmail);

    if (!user && providerAccount) {
      throw createHttpError(
        `Linked ${provider} account user was not found`,
        401,
      );
    }

    if (!providerAccount) {
      if (!user) {
        user = await userRepository.createUser({
          name: fallbackName || providerEmail.split("@")[0],
          email: providerEmail,
          emailVerifiedAt: new Date(),
          avatar: picture,
          password: null,
        });
      } else if (!user.emailVerifiedAt) {
        user = await userRepository.updateUserById(user.id, {
          emailVerifiedAt: new Date(),
        });
      }

      const existingProviderAccount =
        await authProviderRepository.findAuthProviderByUserAndProvider(
          user.id,
          normalizedProvider,
        );

      if (existingProviderAccount) {
        throw createHttpError(
          `This ${provider} account is already linked`,
          409,
        );
      }

      await authProviderRepository.createAuthProvider({
        userId: user.id,
        provider: normalizedProvider,
        providerUserId,
        providerEmail,
      });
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

  const sendNewEmailCode = async ({ userId, newEmail }) => {
    const user = await userRepository.findUserById(userId);

    if (!user) {
      throw createHttpError("User not found", 404);
    }

    if (user.email === newEmail) {
      throw createHttpError("New email must be different", 400);
    }

    const existingUser = await userRepository.findUserByEmail(newEmail);
    if (existingUser) {
      throw createHttpError("Email already in use", 409);
    }

    await verificationService.issueVerificationToken({
      userId: user.id,
      email: newEmail,
      name: user.name,
      purpose: "change_email",
      targetEmail: newEmail,
    });
  };

  const deleteProvider = async ({ userId, provider }) => {
    const result =
      await authProviderRepository.deleteAuthProviderByUserAndProvider(
        userId,
        provider,
      );

    if (result.deletedCount === 0) {
      throw createHttpError("Provider not linked");
    }
  };
  const confirmEmailChange = async ({ userId, token }) => {
    const { targetEmail } = await verificationService.verifyChangeEmailToken({
      userId,
      token,
    });

    const existingUser = await userRepository.findUserByEmail(targetEmail);
    if (existingUser && existingUser.id !== userId) {
      throw createHttpError("Email already in use", 409);
    }

    return userRepository.updateUserById(userId, {
      email: targetEmail,
      emailVerifiedAt: new Date(),
    });
  };

  const resendEmail = async ({ email }) => {
    const user = await userRepository.findUserByEmail(email);

    if (!user) {
      return;
    }

    await verificationService.issueVerificationToken({
      userId: user.id,
      email: user.email,
      name: user.name,
    });
  };

  const registerUser = async ({ name, email, password }) => {
    const existingUser = await userRepository.findUserByEmail(email);
    if (existingUser) {
      throw createHttpError("Email already in use", 409);
    }

    const hashedPassword = await hashService.hashValue(password);

    const user = await userRepository.createUser({
      name,
      email,
      password: hashedPassword,
    });

    try {
      await verificationService.issueVerificationToken({
        userId: user.id,
        email: user.email,
        name: user.name,
      });
    } catch (error) {
      await userRepository.deleteUserById(user.id);
      throw error;
    }

    return {
      user,
    };
  };

  const resetPassword = async ({
    password,
    newPassword,
    userId,
    sessionId,
  }) => {
    // Verify user exists
    const user = await userRepository.findUserByIdWithPassword(userId);

    if (!user) {
      throw createHttpError("User not found", 404);
    }

    // Verify current password
    const isPasswordValid = await hashService.compareHash(
      password,
      user.password,
    );

    if (!isPasswordValid) {
      throw createHttpError("Invalid password", 401);
    }

    // Prevent password reuse
    const isSamePassword = await hashService.compareHash(
      newPassword,
      user.password,
    );

    if (isSamePassword) {
      throw createHttpError(
        "New password must be different from current password",
        400,
      );
    }

    // Revoke current session chain
    await sessionService.revokeSessionChain(sessionId);

    // Update password
    const hashedPassword = await hashService.hashValue(newPassword);

    await userRepository.updateUserById(userId, {
      password: hashedPassword,
    });

    // Create fresh session
    const newSessionId = crypto.randomUUID();

    const accessToken = tokenService.signAccessToken({
      userId: user.id,
      sessionId: newSessionId,
    });

    const refreshToken = tokenService.signRefreshToken({
      userId: user.id,
      sessionId: newSessionId,
    });

    await sessionService.createUserSession({
      userId: user.id,
      sessionId: newSessionId,
      refreshToken,
    });

    return {
      accessToken,
      refreshToken,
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

  const logoutUser = async ({ refreshToken }) => {
    if (!refreshToken) {
      throw createHttpError("Refresh token is required", 401);
    }

    const payload = tokenService.verifyRefreshToken(refreshToken);

    await sessionService.revokeUserSession(payload.sessionId);
  };

  const loginWithGoogleCode = async ({ code }) => {
    const tokenPayload = await tokenService.exchangeGoogleCode(code);
    const googleUser = await tokenService.verifyGoogleIdToken(
      tokenPayload.id_token,
    );

    return finalizeOAuthLogin({
      provider: "Google",
      providerUserId: googleUser.providerUserId,
      providerEmail: googleUser.email,
      emailVerified: googleUser.emailVerified,
      fallbackName: googleUser.name,
      picture: googleUser.picture,
    });
  };

  const loginWithGitHub = async ({ code }) => {
    const accessToken = await tokenService.exchangeGitHubCode(code);
    const githubUser = await tokenService.fetchGitHubUser(accessToken);

    return finalizeOAuthLogin({
      provider: "GitHub",
      providerUserId: githubUser.providerUserId,
      providerEmail: githubUser.email,
      emailVerified: githubUser.emailVerified,
      fallbackName: githubUser.name,
      picture: githubUser.picture,
    });
  };

  return {
    loginUser,
    confirmEmailChange,
    resendEmail,
    sendNewEmailCode,
    loginWithGoogleCode,
    loginWithGitHub,
    resetPassword,
    registerUser,
    deleteProvider,
    refreshUserSession,
    logoutUser,
  };
};

export { createAuthService };
