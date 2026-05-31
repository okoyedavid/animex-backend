const VERIFICATION_TOKEN_TTL_MS = 15 * 60 * 1000;

const createHttpError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

const createVerificationService = ({
  verificationTokenRepository,
  userRepository,
  tokenService,
  emailService,
}) => {
  const issueVerificationToken = async ({
    userId,
    email,
    name,
    purpose = "verify_email",
    targetEmail = null,
  }) => {
    if (!userId || !email) {
      throw createHttpError("User and email are required", 500);
    }

    await verificationTokenRepository.deleteVerificationTokensForUser(
      userId,
      purpose,
    );

    const { token, tokenHash } = tokenService.createOtpToken();

    const expiresAt = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);

    await verificationTokenRepository.createVerificationToken({
      userId,
      purpose,
      tokenHash,
      expiresAt,
      targetEmail,
    });

    await emailService.sendVerificationOtpEmail({
      to: email,
      name,
      otp: token,
    });

    return {
      expiresAt,
    };
  };

  const verifyUserToken = async ({
    userId,
    token,
    purpose = "verify_email",
  }) => {
    if (!userId || !token) {
      throw createHttpError("User and verification code are required", 400);
    }

    const tokenHash = tokenService.hashToken(token);
    const verificationToken =
      await verificationTokenRepository.findActiveVerificationToken(
        tokenHash,
        purpose,
      );

    if (
      !verificationToken ||
      verificationToken.userId.toString() !== userId.toString()
    ) {
      throw createHttpError("Invalid or expired verification code", 400);
    }

    const user = await userRepository.findUserById(userId);
    if (!user) {
      throw createHttpError("User not found", 404);
    }

    await verificationTokenRepository.markVerificationTokenUsed(tokenHash);

    if (purpose === "verify_email" && !user.emailVerifiedAt) {
      return userRepository.updateUserById(userId, {
        emailVerifiedAt: new Date(),
      });
    }

    return user;
  };

  const verifyChangeEmailToken = async ({ userId, token }) => {
    const user = await verifyUserToken({
      userId,
      token,
      purpose: "change_email",
    });

    const tokenHash = tokenService.hashToken(token);
    const verificationToken =
      await verificationTokenRepository.findVerificationTokenByHash(tokenHash);

    if (!verificationToken?.targetEmail) {
      throw createHttpError("Pending email change was not found", 400);
    }

    return {
      targetEmail: verificationToken.targetEmail,
      user,
    };
  };

  return {
    issueVerificationToken,
    verifyChangeEmailToken,
    verifyUserToken,
  };
};

export { createVerificationService };
