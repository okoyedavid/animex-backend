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
  const finalizeOAuthLogin = async ({
    provider,
    providerUserId,
    providerEmail,
    emailVerified,
    fallbackName,
    picture,
    requestMetadata = {},
    location = {},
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
          signupUserAgent: requestMetadata.userAgent ?? null,
          signupDeviceName: requestMetadata.deviceName ?? null,
          signupIpAddress: requestMetadata.ipAddress ?? null,
          signupCity: location.city ?? null,
          signupRegion: location.region ?? null,
          signupCountry: location.country ?? null,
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

    const sanitizedUser = user.toObject();
    delete sanitizedUser.password;

    const { accessToken, refreshToken, userSession } =
      await createLoginSession({
        user,
        requestMetadata,
        location,
      });

    return { accessToken, refreshToken, user: sanitizedUser, userSession };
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

  const mintSessionTokens = ({ userId, userSessionId, authSessionId }) => {
    const accessToken = tokenService.signAccessToken({
      userId,
      userSessionId,
      sessionId: authSessionId,
    });
    const refreshToken = tokenService.signRefreshToken({
      userId,
      userSessionId,
      sessionId: authSessionId,
    });

    return { accessToken, refreshToken };
  };

  const createLoginSession = async ({
    user,
    requestMetadata = {},
    location = {},
  }) => {
    const userSessionId = crypto.randomUUID();
    const authSessionId = crypto.randomUUID();
    const { accessToken, refreshToken } = mintSessionTokens({
      userId: user.id,
      userSessionId,
      authSessionId,
    });

    const { userSession } = await sessionService.createLoginSessionAtomically({
      userId: user.id,
      userSessionId,
      authSessionId,
      refreshToken,
      userAgent: requestMetadata.userAgent,
      deviceName: requestMetadata.deviceName,
      ipAddress: requestMetadata.ipAddress,
      location,
    });

    return { accessToken, refreshToken, userSession };
  };

  const rotateLoginSession = async ({
    user,
    userSession,
    oldAuthSessionId,
    oldRefreshToken,
  }) => {
    const newAuthSessionId = crypto.randomUUID();
    const { accessToken, refreshToken: newRefreshToken } = mintSessionTokens({
      userId: user.id,
      userSessionId: userSession.userSessionId,
      authSessionId: newAuthSessionId,
    });

    const rotatedSession = await sessionService.rotateAuthSessionAtomically({
      refreshToken: oldRefreshToken,
      newRefreshToken,
      oldSessionId: oldAuthSessionId,
      newSessionId: newAuthSessionId,
      userId: user.id,
      userSessionId: userSession.userSessionId,
    });

    return {
      accessToken,
      refreshToken: newRefreshToken,
      userSession: rotatedSession.userSession,
    };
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

  const registerUser = async ({
    name,
    email,
    password,
    requestMetadata = {},
    location = {},
  }) => {
    const existingUser = await userRepository.findUserByEmail(email);
    if (existingUser) {
      throw createHttpError("Email already in use", 409);
    }

    const hashedPassword = await hashService.hashValue(password);

    const user = await userRepository.createUser({
      name,
      email,
      password: hashedPassword,
      signupUserAgent: requestMetadata.userAgent ?? null,
      signupDeviceName: requestMetadata.deviceName ?? null,
      signupIpAddress: requestMetadata.ipAddress ?? null,
      signupCity: location.city ?? null,
      signupRegion: location.region ?? null,
      signupCountry: location.country ?? null,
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
    userSessionId,
    requestMetadata = {},
    location = {},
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

    const resolvedUserSessionId =
      userSessionId ??
      (sessionId
        ? await sessionService.getUserSessionIdFromAuthSessionId(sessionId)
        : null);

    await sessionService.revokeUserSession(resolvedUserSessionId);

    // Update password
    const hashedPassword = await hashService.hashValue(newPassword);

    await userRepository.updateUserById(userId, {
      password: hashedPassword,
    });

    const rotatedSession = await createLoginSession({
      user,
      requestMetadata,
      location,
    });

    return {
      accessToken: rotatedSession.accessToken,
      refreshToken: rotatedSession.refreshToken,
      userSession: rotatedSession.userSession,
    };
  };

  const loginUser = async ({
    email,
    password,
    requestMetadata = {},
    location = {},
  }) => {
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

    const sanitizedUser = user.toObject();
    delete sanitizedUser.password;

    const { accessToken, refreshToken, userSession } =
      await createLoginSession({
        user,
        requestMetadata,
        location,
      });

    return { accessToken, refreshToken, user: sanitizedUser, userSession };
  };

  const refreshUserSession = async ({ refreshToken }) => {
    if (!refreshToken) {
      throw createHttpError("Refresh token is required", 401);
    }

    const { payload, userSession } = await sessionService.validateAuthSession(
      refreshToken,
    );
    const user = await userRepository.findUserById(payload.userId);

    if (!user) {
      await sessionService.revokeUserSession(userSession.userSessionId);
      throw createHttpError("User not found", 404);
    }

    const rotatedSession = await rotateLoginSession({
      user,
      userSession,
      oldAuthSessionId: payload.sessionId,
      oldRefreshToken: refreshToken,
    });

    return rotatedSession;
  };

  const logoutUser = async ({ refreshToken }) => {
    if (!refreshToken) {
      throw createHttpError("Refresh token is required", 401);
    }

    const payload = tokenService.verifyRefreshToken(refreshToken);
    const userSessionId =
      payload.userSessionId ??
      (payload.sessionId
        ? await sessionService.getUserSessionIdFromAuthSessionId(
            payload.sessionId,
          )
        : null);

    await sessionService.revokeUserSession(userSessionId);
  };

  const loginWithGoogleCode = async ({
    code,
    requestMetadata = {},
    location = {},
  }) => {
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
      requestMetadata,
      location,
    });
  };

  const loginWithGitHub = async ({
    code,
    requestMetadata = {},
    location = {},
  }) => {
    const accessToken = await tokenService.exchangeGitHubCode(code);
    const githubUser = await tokenService.fetchGitHubUser(accessToken);

    return finalizeOAuthLogin({
      provider: "GitHub",
      providerUserId: githubUser.providerUserId,
      providerEmail: githubUser.email,
      emailVerified: githubUser.emailVerified,
      fallbackName: githubUser.name,
      picture: githubUser.picture,
      requestMetadata,
      location,
    });
  };

  const getLocationFromIp = async (ipAddress) => {
    if (
      !ipAddress ||
      ipAddress === "127.0.0.1" ||
      ipAddress === "::1" ||
      ipAddress === "localhost"
    ) {
      return {
        city: null,
        region: null,
        country: null,
      };
    }

    const providers = [
      {
        url: `https://ipapi.co/${encodeURIComponent(ipAddress)}/json/`,
        parse: (data) => ({
          city: data.city ?? null,
          region: data.region ?? null,
          country: data.country_name ?? null,
          failed: Boolean(data.error),
        }),
      },
      {
        url: `https://ipwho.is/${encodeURIComponent(ipAddress)}`,
        parse: (data) => ({
          city: data.city ?? null,
          region: data.region ?? null,
          country: data.country ?? null,
          failed: data.success === false,
        }),
      },
    ];

    for (const provider of providers) {
      try {
        const response = await fetch(provider.url, {
          signal: AbortSignal.timeout(3000),
        });

        if (!response.ok) {
          throw new Error(`Location provider returned ${response.status}`);
        }

        const { failed, ...location } = provider.parse(await response.json());

        if (!failed && Object.values(location).some(Boolean)) {
          return location;
        }
      } catch (error) {
        console.warn("IP location lookup failed", {
          provider: new URL(provider.url).hostname,
          message: error.message,
        });
      }
    }

    return {
      city: null,
      region: null,
      country: null,
    };
  };

  return {
    loginUser,
    confirmEmailChange,
    getLocationFromIp,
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
